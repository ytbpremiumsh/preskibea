import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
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

function SalinKontak() {
  const [today] = useState(() => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [category, setCategory] = useState("");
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
            .select("id,token,full_name,email,whatsapp,kind,created_at,fast_track,payment_status")
            .order("id")
            .range(offset, offset + pageSize - 1)
            .abortSignal(request.signal);
          if (unpaid) query.eq("fast_track", true);
          if (queryFrom) query.gte("created_at", new Date(`${queryFrom}T00:00:00+07:00`).toISOString());
          if (queryTo) query.lt("created_at", new Date(new Date(`${queryTo}T00:00:00+07:00`).getTime() + dayMs).toISOString());
          const { data, error } = await query;
          if (error) throw error;
          rows.push(...data.map((row) => ({ ...row, extra: null })));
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
  const matching = (invalid ? [] : current?.rows ?? [])
    .filter((row) => (!category || row.kind === category) && matchesRegistrationDate(row.created_at, from, to))
    .sort((first, second) => Date.parse(second.created_at) - Date.parse(first.created_at));
  const seen = new Set<string>();
  const lines = matching.flatMap((row) => {
    const email = normalizedEmail(row.email);
    if (!row.token?.trim() || !row.full_name?.trim() || !row.whatsapp?.trim()
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) return [];
    seen.add(email);
    return [[row.token, row.full_name, email, row.whatsapp].map(csvCell).join(",")];
  });
  const output = lines.join("\n");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Salin Kontak Pendaftar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Siapkan daftar kontak untuk Input Kontak Massal di Mailketing.</p>
      </div>
      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-2 text-sm font-medium">
          Tanggal mulai (WIB)
          <Input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Tanggal akhir (WIB)
          <Input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} />
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Kategori beasiswa
          <select className="h-10 w-full rounded-md border bg-background px-3" value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-medium">
          Jenis daftar
          <select className="h-10 w-full rounded-md border bg-background px-3" value={unpaid ? "unpaid" : "all"} onChange={(event) => setUnpaid(event.target.value === "unpaid")}>
            <option value="all">Semua pendaftar</option>
            <option value="unpaid">Fast Track belum bayar</option>
          </select>
        </label>
      </Card>
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Format Mailketing</h2>
            <p className="mt-1 text-xs text-muted-foreground">Kode,Nama,Email,WhatsApp · satu kontak per baris tanpa header.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={invalid || !current} onClick={() => setRevision((value) => value + 1)}>
              <RefreshCw aria-hidden="true" /> Muat ulang
            </Button>
            <Button type="button" disabled={!output} onClick={async () => {
              try {
                await navigator.clipboard.writeText(output);
                toast.success(`${lines.length} kontak disalin.`);
              } catch {
                toast.error("Clipboard tidak tersedia. Pilih semua teks di kotak hasil lalu salin.");
              }
            }}>
              <Copy aria-hidden="true" /> Salin semua
            </Button>
          </div>
        </div>
        {invalid ? <p role="alert" className="text-sm text-destructive">Tanggal mulai harus sebelum atau sama dengan tanggal akhir.</p>
          : !current ? <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Memuat kontak…</p>
          : current.failed ? <p role="alert" className="text-sm text-destructive">Kontak gagal dimuat. Klik Muat ulang untuk mencoba lagi.</p>
          : <p role="status" className="text-sm text-muted-foreground">
              {lines.length} kontak siap disalin.
              {matching.length > lines.length && ` ${matching.length - lines.length} pendaftaran dengan data tidak lengkap atau email ganda dilewati.`}
            </p>}
        <textarea aria-label="Hasil kontak siap salin" value={output} readOnly spellCheck={false}
          placeholder="Hasil filter akan tampil di sini."
          className="min-h-56 w-full rounded-xl border bg-muted/20 p-3 font-mono text-xs sm:min-h-72 sm:text-sm" />
      </Card>
    </div>
  );
}
