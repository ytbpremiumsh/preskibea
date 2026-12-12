import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Copy, ListFilter, Loader2, RefreshCw, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  fastTrackTier,
  matchesRegistrationDate,
  normalizedEmail,
  unpaidFastTrack,
  type FastTrackRegistration,
} from "@/lib/unpaid-fast-track";

export const Route = createFileRoute("/admin/salin-kontak")({ component: SalinKontak });

const categories = [
  ["", "Semua kategori"],
  ["prestasi", "Prestasi"],
  ["ekonomi", "Ekonomi"],
  ["umum", "Umum"],
  ["yatim", "Yatim"],
];
const dayMs = 86_400_000;
const pageSize = 1000;

function csvCell(input: string | null) {
  const value = (input ?? "").replace(/\s+/g, " ").trim();
  return /[",;\t]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const periods = [
  ["today", "Hari ini"], ["week", "Minggu ini"], ["month", "Bulan ini"], ["all", "Semua"],
] as const;
type Period = (typeof periods)[number][0];

function periodDates(period: Period, today: string) {
  if (period === "all") return ["", ""] as const;
  if (period === "month") return [`${today.slice(0, 7)}-01`, today] as const;
  if (period === "week") {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return [date.toISOString().slice(0, 10), today] as const;
  }
  return [today, today] as const;
}

function readCopied(key: string, fallback: ReadonlySet<string> = new Set()) {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set(fallback);
  }
}

function SalinKontak() {
  const [today] = useState(() => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [category, setCategory] = useState("");
  const [tier, setTier] = useState("");
  const [period, setPeriod] = useState<Period | "custom">("today");
  const [copyFilter, setCopyFilter] = useState<"all" | "new" | "copied">("all");
  const [storageKey, setStorageKey] = useState("");
  const [copied, setCopied] = useState<Set<string>>(() => new Set());
  const [preview, setPreview] = useState<"table" | "text">("table");
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || !data.session) return;
      const key = `prestasi-kita:salin-kontak:${data.session.user.id}`;
      setCopied(readCopied(key));
      setStorageKey(key);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setCopied(readCopied(storageKey));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);
  const [unpaid, setUnpaid] = useState(false);
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<{ key: string; rows: FastTrackRegistration[]; failed?: boolean }>();
  const invalid = Boolean(from && to && from > to);
  const queryFrom = unpaid ? "" : from;
  const queryTo = unpaid ? "" : to;
  const key = JSON.stringify([unpaid, queryFrom, queryTo, revision]);

  useEffect(() => {
    if (invalid) return;
    const request = new AbortController();
    const load = async () => {
      const registrations = async () => {
        const rows: FastTrackRegistration[] = [];
        for (let offset = 0; !request.signal.aborted; offset += pageSize) {
          const query = supabase.from("registrations")
            .select("id,token,full_name,email,whatsapp,kind,created_at,fast_track,payment_status,fast_track_type:extra->>fast_track_type")
            .order("id")
            .range(offset, offset + pageSize - 1)
            .abortSignal(request.signal);
          if (unpaid) query.eq("fast_track", true);
          if (queryFrom) query.gte("created_at", new Date(`${queryFrom}T00:00:00+07:00`).toISOString());
          if (queryTo) query.lt("created_at", new Date(new Date(`${queryTo}T00:00:00+07:00`).getTime() + dayMs).toISOString());
          const { data, error } = await query;
          if (error) throw error;
          rows.push(...data.map(({ fast_track_type, ...row }) => ({ ...row, extra: { fast_track_type } })));
          if (data.length < pageSize) break;
        }
        return rows;
      };
      const payments = async () => {
        const rows: { registration_id: string; status: string | null }[] = [];
        for (let offset = 0; unpaid && !request.signal.aborted; offset += pageSize) {
          const { data, error } = await supabase.from("payments").select("registration_id,status")
            .order("id").range(offset, offset + pageSize - 1).abortSignal(request.signal);
          if (error) throw error;
          rows.push(...data);
          if (data.length < pageSize) break;
        }
        return rows;
      };
      try {
        const [rows, ledger] = await Promise.all([registrations(), payments()]);
        if (!request.signal.aborted) setSnapshot({ key, rows: unpaid ? unpaidFastTrack(rows, ledger) : rows });
      } catch {
        if (!request.signal.aborted) {
          setSnapshot({ key, rows: [], failed: true });
          request.abort();
        }
      }
    };
    void load();
    return () => request.abort();
  }, [invalid, key, queryFrom, queryTo, unpaid]);

  const current = snapshot?.key === key ? snapshot : undefined;
  const terms = keyword.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matching = (invalid ? [] : current?.rows ?? [])
    .filter((row) =>
      (!category || row.kind === category) &&
      (!tier || (row.fast_track && fastTrackTier(row) === tier)) &&
      matchesRegistrationDate(row.created_at, from, to),
    )
    .filter((row) => {
      if (!terms.length) return true;
      const fields = [row.full_name, row.token, row.email, row.whatsapp].map((value) =>
        (value ?? "").toLowerCase(),
      );
      return terms.every((term) => fields.some((value) => value.includes(term)));
    })
    .sort((first, second) => Date.parse(second.created_at) - Date.parse(first.created_at));
  const seen = new Set<string>();
  const contacts = matching.flatMap((row) => {
    const email = normalizedEmail(row.email);
    if (!row.token?.trim() || !row.full_name?.trim() || !row.whatsapp?.trim()
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) return [];
    seen.add(email);
    return [{ ...row, email }];
  });
  const copiedCount = contacts.filter((row) => copied.has(row.id)).length;
  const visible = contacts.filter((row) =>
    copyFilter === "all" || (copyFilter === "copied" ? copied.has(row.id) : !copied.has(row.id)),
  );
  const copiedInFilter = visible.filter((row) => copied.has(row.id));
  const output = visible.map((row) => [row.token, row.full_name, row.email, row.whatsapp].map(csvCell).join(",")).join("\n");
  const totalPages = Math.max(1, Math.ceil(visible.length / 10));
  const currentPage = Math.min(page, totalPages);
  const previewRows = visible.slice((currentPage - 1) * 10, currentPage * 10);

  function markCopied(ids: string[], marked = true) {
    const next = storageKey ? readCopied(storageKey, copied) : new Set(copied);
    for (const id of ids) {
      if (marked) next.add(id);
      else next.delete(id);
    }
    setCopied(next);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify([...next]));
        return;
      } catch {
        // The current page still reflects the action if storage is blocked.
      }
    }
    toast.warning("Tanda disimpan sementara. Penyimpanan browser tidak tersedia.");
  }

  function choosePeriod(next: Period) {
    const [start, end] = periodDates(next, today);
    setPeriod(next);
    setFrom(start);
    setTo(end);
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <header className="rounded-3xl bg-gradient-to-br from-[#14203a] to-[#263d68] px-5 py-5 text-white shadow-lg sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Salin Kontak Pendaftar</h1>
            <p className="mt-1 text-sm text-white/80">Siapkan kontak untuk Input Kontak Massal di Mailketing.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-2"><strong>{contacts.length - copiedCount}</strong> belum disalin</span>
            <span className="rounded-full border border-[#f2cf8c]/40 bg-[#f2cf8c]/10 px-3 py-2 text-[#ffe3a9]"><strong>{copiedCount}</strong> sudah disalin</span>
          </div>
        </div>
      </header>

      <Card className="space-y-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-4 text-primary" /> Periode <span className="text-xs text-muted-foreground">WIB</span></h2>
          <div role="group" aria-label="Pilihan periode" className="flex flex-wrap gap-1.5 rounded-xl bg-muted/50 p-1">
            {periods.map(([value, label]) => (
              <Button key={value} type="button" size="sm" variant={period === value ? "default" : "ghost"}
                aria-pressed={period === value} onClick={() => choosePeriod(value)}>{label}</Button>
            ))}
          </div>
        </div>
        <label className="grid gap-1.5 text-sm font-medium">
          Cari kontak
          <span className="relative block">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              className="h-11 bg-muted/25 pl-9"
              placeholder="Nama, kode pendaftaran, email, atau WhatsApp"
              value={keyword}
              onChange={(event) => { setKeyword(event.target.value); setPage(1); }}
            />
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="grid gap-1.5 text-sm font-medium">
            Tanggal mulai
            <Input type="date" className="h-11 bg-muted/25" value={from} max={to || undefined}
              onChange={(event) => { setFrom(event.target.value); setPeriod("custom"); setPage(1); }} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Tanggal akhir
            <Input type="date" className="h-11 bg-muted/25" value={to} min={from || undefined}
              onChange={(event) => { setTo(event.target.value); setPeriod("custom"); setPage(1); }} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Kategori beasiswa
            <select className="h-11 w-full rounded-lg border bg-muted/25 px-3" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
              {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Jenis daftar
            <select className="h-11 w-full rounded-lg border bg-muted/25 px-3" value={unpaid ? "unpaid" : "all"}
              onChange={(event) => { setUnpaid(event.target.value === "unpaid"); setPage(1); }}>
              <option value="all">Semua pendaftar</option>
              <option value="unpaid">Fast Track belum bayar</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Jalur Fast Track
            <select className="h-11 w-full rounded-lg border bg-muted/25 px-3" value={tier}
              onChange={(event) => { setTier(event.target.value); setPage(1); }}>
              <option value="">Semua jalur</option>
              <option value="standard">Fast Track Standar</option>
              <option value="premium">Fast Track Premium</option>
            </select>
          </label>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-2xl">
        <div className="space-y-3 border-b bg-muted/20 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">Kontak hasil filter</h2>
              <p className="mt-1 text-xs text-muted-foreground">Kode,Nama,Email,WhatsApp · satu kontak per baris tanpa header.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={invalid || !current}
                onClick={() => { setRevision((value) => value + 1); setPage(1); }}>
                <RefreshCw aria-hidden="true" /> Muat ulang
              </Button>
              <Button type="button" size="sm" disabled={!output} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(output);
                  markCopied(visible.map((row) => row.id));
                  toast.success(`${visible.length} kontak disalin.`);
                } catch {
                  setPreview("text");
                  toast.error("Clipboard tidak tersedia. Pilih semua teks hasil lalu salin.");
                }
              }}>
                <Copy aria-hidden="true" /> Salin semua
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!visible.some((row) => !copied.has(row.id))}
                onClick={() => { markCopied(visible.map((row) => row.id)); toast.success("Kontak ditandai sudah disalin."); }}>
                <Check aria-hidden="true" /> Tandai disalin
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!copiedInFilter.length}
                onClick={() => {
                  markCopied(copiedInFilter.map((row) => row.id), false);
                  setPage(1);
                  toast.success(`${copiedInFilter.length} kontak dikembalikan ke Belum disalin.`);
                }}>
                <Undo2 aria-hidden="true" /> Batalkan salin massal
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Status salin" className="flex flex-wrap items-center gap-1">
              <ListFilter className="mr-1 size-4 text-muted-foreground" aria-hidden="true" />
              {([["all", "Semua"], ["new", "Belum disalin"], ["copied", "Sudah disalin"]] as const).map(([value, label]) => (
                <Button key={value} type="button" size="sm" variant={copyFilter === value ? "secondary" : "ghost"}
                  aria-pressed={copyFilter === value} onClick={() => { setCopyFilter(value); setPage(1); }}>{label}</Button>
              ))}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(preview === "table" ? "text" : "table")}>
              {preview === "table" ? "Lihat teks CSV" : "Lihat daftar"}
            </Button>
          </div>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {invalid ? <p role="alert" className="text-sm text-destructive">Tanggal mulai harus sebelum atau sama dengan tanggal akhir.</p>
            : !current ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Memuat kontak…</p>
            : current.failed ? <p role="alert" className="text-sm text-destructive">Kontak gagal dimuat. Klik Muat ulang untuk mencoba lagi.</p>
            : <p role="status" className="text-sm text-muted-foreground">
                {visible.length} kontak pada hasil filter.
                {matching.length > contacts.length && ` ${matching.length - contacts.length} pendaftaran dengan data tidak lengkap atau email ganda dilewati.`}
              </p>}
          {output && (preview === "text" ? (
            <textarea aria-label="Hasil kontak siap salin" value={output} readOnly spellCheck={false}
              className="min-h-56 w-full rounded-xl border bg-muted/20 p-3 font-mono text-xs sm:min-h-72 sm:text-sm" />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      {["Pendaftar", "Email", "WhatsApp", "Status salin"].map((title) => <th key={title} scope="col" className="px-3 py-3">{title}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {previewRows.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/20">
                        <td className="px-3 py-2.5"><div className="font-semibold">{row.full_name}</div><div className="font-mono text-xs text-muted-foreground">{row.token}</div></td>
                        <td className="px-3 py-2.5">{row.email}</td>
                        <td className="px-3 py-2.5">{row.whatsapp}</td>
                        <td className="px-3 py-2.5"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${copied.has(row.id) ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"}`}>
                          {copied.has(row.id) ? "Sudah disalin" : "Belum disalin"}
                        </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm">
                  <Button type="button" size="icon" variant="outline" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft /></Button>
                  <span>Halaman {currentPage} dari {totalPages}</span>
                  <Button type="button" size="icon" variant="outline" aria-label="Halaman berikutnya" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight /></Button>
                </div>
              )}
            </>
          ))}
          <p className="text-xs text-muted-foreground">Status salin tersimpan di browser ini. Impor tetap dilakukan di Mailketing.</p>
        </div>
      </Card>
    </div>
  );
}
