import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, Loader2, MessageSquare, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reportRequest, reportStage, type ParticipantReport } from "@/lib/reports";
import { ReportThread } from "@/components/ReportThread";
import { TicketParticipantIdentity } from "@/components/admin/TicketParticipantIdentity";
import { toast } from "sonner";
export const Route = createFileRoute("/admin/laporan-kendala")({ component: AdminReports });
function AdminReports() {
  const [reports, setReports] = useState<ParticipantReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"new" | "progress" | "resolved">("new");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await reportRequest({ action: "admin-list" });
      const nextReports = data.reports || [];
      setReports(nextReports);
      window.dispatchEvent(new CustomEvent("reports-updated", { detail: { newCount: nextReports.filter((r) => reportStage(r) === "new").length } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const visible = reports.filter(
    (r) =>
      reportStage(r) === filter &&
      `${r.subject} ${r.registrations?.full_name} ${r.registrations?.token}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selected = reports.find((report) => report.id === selectedId);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Laporan Kendala</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {reports.filter((r) => reportStage(r) === "new").length} baru ·{" "}
            {reports.filter((r) => reportStage(r) === "progress").length} sedang berjalan ·{" "}
            {reports.filter((r) => reportStage(r) === "resolved").length} selesai
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => void load()}>
          <RefreshCw />
          Muat ulang
        </Button>
      </div>
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Cari laporan"
          placeholder="Cari judul, nama, atau kode peserta…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setSelectedId(null); }}
          className="max-w-md"
        />

      </div>
      <div role="group" aria-label="Kategori laporan" className="flex flex-wrap gap-2 border-b pb-3">
        {([
          ["new", "Baru"],
          ["progress", "Dalam Proses"],
          ["resolved", "Selesai"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => { setFilter(value); setSelectedId(null); }}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${filter === value ? "bg-primary text-primary-foreground" : "border bg-background text-muted-foreground hover:text-foreground"}`}
          >
            {label} <span className="ml-1 opacity-75">({reports.filter((r) => reportStage(r) === value).length})</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
        <section
          aria-label="Daftar tiket"
          className={`${selected ? "hidden lg:block" : ""} min-w-0 overflow-hidden rounded-xl border bg-card`}
        >
          <h2 className="border-b px-4 py-3 text-sm font-semibold">Tiket ({visible.length})</h2>
          {loading && !reports.length ? (
            <p role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat tiket…
            </p>
          ) : visible.length ? (
            <ul className="max-h-[65vh] divide-y overflow-y-auto">
              {visible.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    aria-pressed={selectedId === report.id}
                    onClick={() => setSelectedId(report.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selectedId === report.id ? "bg-primary/10" : ""}`}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{report.subject}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {report.registrations?.full_name || "Peserta"} · #{report.id.slice(0, 8).toUpperCase()}
                      </span>
                      <time dateTime={report.created_at} className="mt-1 block text-xs text-muted-foreground">
                        {new Date(report.created_at).toLocaleString("id-ID")}
                      </time>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Tidak ada tiket pada kategori ini.</p>
          )}
        </section>
        {selected ? (
          <section aria-label="Detail tiket" className="min-w-0 space-y-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setSelectedId(null)}
            >
              <ArrowLeft /> Kembali ke daftar tiket
            </Button>
            <ReportEditor key={selected.id} report={selected} onSaved={load} />
          </section>
        ) : (
          <div className="hidden min-h-64 place-items-center rounded-xl border border-dashed bg-muted/20 p-6 text-center lg:grid">
            <p className="text-sm text-muted-foreground">Pilih tiket untuk membuka percakapan.</p>
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Menampilkan maksimal 200 laporan terbaru.</p>
    </div>
  );
}
function ReportEditor({
  report,
  onSaved,
}: {
  report: ParticipantReport;
  onSaved: () => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState(report.status);
  const [saving, setSaving] = useState(false);
  const [showImage, setShowImage] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const message = reply.trim();
      const result = await reportRequest({ action: "admin-update", id: report.id, status, admin_reply: message });
      setReply("");
      if (message && result.email_notification === "failed") {
        toast.warning("Tanggapan tersimpan, tetapi email pemberitahuan belum terkirim.");
      } else if (message && result.email_notification !== "sent") {
        toast.warning("Tanggapan tersimpan, tetapi status email belum dapat dipastikan. Periksa pembaruan fungsi dan Log Email.");
      } else if (message) {
        toast.success("Tanggapan tersimpan dan email diterima layanan pengiriman.");
      } else {
        toast.success("Status laporan tersimpan.");
      }
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <article className="flex min-w-0 flex-col gap-4 overflow-hidden rounded-xl border bg-card p-5">
      <div>
        <span
          className={`mb-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${reportStage(report) === "resolved" ? "bg-emerald-100 text-emerald-800" : reportStage(report) === "progress" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"}`}
        >
          {reportStage(report) === "resolved"
            ? "Selesai"
            : reportStage(report) === "progress"
              ? "Dalam Proses"
              : "Baru"}
        </span>
        <div className="flex items-start gap-2">
          <MessageSquare className="mt-1 h-4 w-4 shrink-0 text-primary" />
          <h2 className="break-words text-lg font-bold">{report.subject}</h2>
        </div>
        <p className="mt-2 break-words text-sm">
          {report.registrations?.full_name} ·{" "}
          <span className="font-mono">{report.registrations?.token}</span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          #{report.id.slice(0, 8).toUpperCase()} ·{" "}
          {new Date(report.created_at).toLocaleString("id-ID")}
        </p>
        <TicketParticipantIdentity report={report} />
      </div>
      <div className="max-w-[90%] rounded-xl border bg-muted/40 p-3">
        <p className="text-xs font-bold text-muted-foreground">Peserta</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{report.message}</p>
      </div>
      {report.image_url && (
        <div className="min-w-0 space-y-3">
          <Button type="button" variant="outline" size="sm" aria-expanded={showImage} onClick={() => setShowImage((visible) => !visible)}>
            {showImage ? "Sembunyikan gambar" : "Tampilkan gambar"}
          </Button>
          {showImage && (
            <a href={report.image_url} target="_blank" rel="noopener noreferrer">
              <img
                src={report.image_url}
                alt={`Screenshot ${report.subject}`}
                className="block max-h-64 w-full rounded-md border bg-muted/30 object-contain"
              />
            </a>
          )}
        </div>
      )}
      <ReportThread messages={report.messages} />
      <label className="block space-y-2 text-sm font-medium">
        Balas peserta
        <textarea
          value={reply}
          maxLength={4000}
          onChange={(e) => setReply(e.target.value)}
          className="min-h-24 w-full rounded-md border bg-background p-3 font-normal"
        />
      </label>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
        <label className="space-y-2 text-sm font-medium">
          Status
          <select
            aria-label="Status"
            className="block rounded-md border bg-background px-3 py-2"
            value={status}
            onChange={(e) => setStatus(e.target.value === "resolved" ? "resolved" : "open")}
          >
            <option value="open">Menunggu tindak lanjut</option>
            <option value="resolved">Selesai</option>
          </select>
        </label>
        <Button disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}Kirim balasan & simpan
        </Button>
      </div>
    </article>
  );
}
