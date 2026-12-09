import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle2, ArrowRight, Heart, FileUp, KeyRound, Copy, Check, Share2, CreditCard } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { FastTrackCheckoutButton } from "@/components/FastTrackCheckoutButton";
import { supabase } from "@/integrations/supabase/client";
import { PARTICIPANT_SESSION_KEY } from "@/lib/token";


type Search = {
  name?: string;
  email?: string;
  whatsapp?: string;
  kind?: "prestasi" | "ekonomi" | "umum" | "yatim";
  token?: string;
  checkout?: boolean;
};

export const Route = createFileRoute("/pendaftaran/sukses")({
  head: () => ({
    meta: [
      { title: "Pendaftaran Berhasil — Beasiswa Prestasi Emas" },
      { name: "description", content: "Pendaftaran beasiswa berhasil dikirim. Simpan kode pendaftar Anda dan lanjutkan dengan mengirim berkas pendukung." },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Search => ({
    name: typeof s.name === "string" ? s.name : undefined,
    email: typeof s.email === "string" ? s.email : undefined,
    whatsapp: typeof s.whatsapp === "string" ? s.whatsapp : undefined,
    kind: s.kind === "prestasi" || s.kind === "ekonomi" || s.kind === "umum" || s.kind === "yatim" ? s.kind : undefined,
    token: typeof s.token === "string" ? s.token : undefined,
    checkout: s.checkout === true || s.checkout === "1" ? true : undefined,
  }),
  component: SuksesPage,
});

function SuksesPage() {
  const { name, kind, token, checkout } = useSearch({ from: "/pendaftaran/sukses" });
  const navigate = useNavigate({ from: "/pendaftaran/sukses" });
  const [autoCheckoutToken, setAutoCheckoutToken] = useState<string>();

  useEffect(() => {
    if (!checkout || !token) return;
    setAutoCheckoutToken(token);
    void navigate({ search: (previous) => ({ ...previous, checkout: undefined }), replace: true });
  }, [checkout, token, navigate]);
  const [registration, setRegistration] = useState<{
    token: string;
    fastTrack: boolean;
    paid: boolean;
    tier: "standard" | "premium";
  } | null>(null);
  const [failedToken, setFailedToken] = useState<string>();
  const current = registration?.token === token ? registration : null;
  const isFastTrack = current?.fastTrack ?? false;
  const ftType = current?.tier;
  const fastTrackPaid = isFastTrack && current?.paid;
  const markPaid = useCallback(() => {
    setRegistration((previous) => previous?.token === token && previous ? { ...previous, paid: true } : previous);
    toast.success("Pembayaran Fast Track berhasil diverifikasi!");
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("cek-status-pendaftar", { body: { token } });
        if (error || !data?.ok || !data.data) throw new Error();
        if (!active) return;
        setRegistration({
          token,
          fastTrack: data.data.fast_track === true,
          paid: data.data.payment_status === "paid",
          tier: data.data.extra?.fast_track_type === "premium" ? "premium" : "standard",
        });
        setFailedToken(undefined);
      } catch {
        if (active) setFailedToken(token);
      }
    })();
    return () => { active = false; };
  }, [token]);
  const berkasTo = kind === "ekonomi" ? "/berkas/ekonomi/upload" : kind === "umum" ? "/berkas/umum/upload" : kind === "yatim" ? "/berkas/yatim/upload" : "/berkas/prestasi/upload";
  const jenis = kind === "ekonomi" ? "Beasiswa Ekonomi" : kind === "prestasi" ? "Beasiswa Prestasi" : kind === "umum" ? "Beasiswa Umum" : kind === "yatim" ? "Beasiswa Yatim" : "Beasiswa";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      toast.success("Kode disalin");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Gagal menyalin");
    }
  };

  return (
    <main className="container-page py-12 md:py-16">
      <div className="mx-auto max-w-2xl">
        {/* HERO sukses */}
        <div className="text-center">
          <div className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-full bg-primary-soft text-primary shadow-soft">
            <CheckCircle2 size={44} />
          </div>
          <h1 className="mt-6 text-3xl md:text-4xl font-extrabold text-foreground">
            Pendaftaran Berhasil!
          </h1>
          <p className="mt-3 text-muted-foreground">
            {name ? `Halo ${name}, p` : "P"}endaftaran {jenis} kamu sudah kami terima.
          </p>
        </div>

        {/* KODE PENDAFTAR */}
        {token && (
          <div className="mt-8 rounded-3xl border-2 border-primary/40 bg-gradient-to-br from-primary-soft/60 to-primary-soft/20 p-6 md:p-7 shadow-card">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <KeyRound size={14} /> Kode Pendaftar Anda
            </div>
            <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1 min-w-0 rounded-xl bg-card border-2 border-dashed border-primary/40 px-3 py-3 sm:px-4 sm:py-4 font-mono text-lg sm:text-2xl md:text-3xl font-extrabold tracking-[0.1em] sm:tracking-[0.2em] text-foreground text-center select-all break-all leading-tight">
                {token}
              </div>
              <button
                type="button"
                onClick={copy}
                className="inline-flex h-11 sm:h-12 w-full sm:w-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition text-sm font-semibold"
                aria-label="Salin kode"
              >
                {copied ? <Check size={18} /> : <Copy size={18} />}
                <span className="sm:hidden">{copied ? "Tersalin" : "Salin Kode"}</span>
              </button>
            </div>
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:border-amber-900/40 dark:text-amber-200">
              ⚠️ <span className="font-semibold">Simpan kode ini baik-baik.</span> Kode wajib dimasukkan saat <strong>kirim berkas</strong> dan <strong>cek status</strong> pendaftaran. Simpan atau salin sekarang agar Anda bisa melanjutkan dengan kode yang sama.
            </div>
          </div>
        )}

        <Link to="/peserta" onClick={() => {
          if (!token) return;
          try { localStorage.setItem(PARTICIPANT_SESSION_KEY, token); } catch { /* Kode dapat disalin manual. */ }
        }} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full border border-primary/30 px-5 py-3 text-sm font-semibold text-primary hover:bg-primary/5">
          Buka Dashboard Peserta <ArrowRight size={16} />
        </Link>
        {!token && (
          <p className="mt-3 text-sm text-muted-foreground">
            Gunakan Lupa Kode Pendaftaran di Dashboard Peserta jika kode Anda belum tampil.
          </p>
        )}
        {token && !current && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            {failedToken === token ? "Status belum dapat dimuat. Simpan kode di atas dan cek kembali di Dashboard Peserta." : "Memuat status pendaftaran…"}
          </p>
        )}

        {/* Status Fast Track — hanya tampil untuk pendaftar Fast Track */}
        {!isFastTrack ? null : !fastTrackPaid ? (
          <div className="mt-6 rounded-3xl border-2 border-primary bg-primary-soft/30 p-6 md:p-7 shadow-card animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <CreditCard size={20} />
              </div>
              <div className="flex-1">
                <div className="text-xs font-bold uppercase tracking-wide text-primary">
                  Pembayaran {ftType === "premium" ? "Fast Track Premium" : "Fast Track"}
                </div>
                <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Selesaikan Pembayaran</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Kamu memilih jalur <strong>{ftType === "premium" ? "Fast Track Premium" : "Fast Track"}</strong>. Pendaftaran sudah tersimpan. Gunakan kode di atas untuk melanjutkan pembayaran. Status akan otomatis diperbarui setelah pembayaran terkonfirmasi.
                </p>
              </div>
            </div>
            {token && (
              <FastTrackCheckoutButton
                key={token}
                token={token}
                autoOpen={token === autoCheckoutToken}
                onPaid={markPaid}
                label="Lakukan Pembayaran"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-95 disabled:opacity-60"
              />
            )}
          </div>
        ) : (
          <div className="mt-6 rounded-3xl border-2 border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 md:p-7 shadow-card animate-in fade-in slide-in-from-bottom-2">
            {ftType === "premium" && (
              <span className="mb-4 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                ⚡ FAST TRACK PREMIUM
              </span>
            )}
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckCircle2 size={20} />
              </div>
              <div className="flex-1">
                <div className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                  Jalur {ftType === "premium" ? "Fast Track Premium" : "Fast Track"} Aktif
                </div>
                <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Otomatis Lolos Tahapan</h2>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  Selamat! Karena kamu menggunakan jalur <strong>{ftType === "premium" ? "Fast Track Premium" : "Fast Track"}</strong>, kamu <strong>otomatis lolos</strong> tanpa perlu membagikan poster, follow sosial media, atau mengirim esai.
                  {ftType === "premium" && (
                    <span className="block mt-2 font-medium text-emerald-700 dark:text-emerald-400">
                      Khusus <strong>Fast Track Premium</strong>, kamu juga <strong>otomatis Lolos Seleksi Administrasi</strong> berkas.&nbsp;
                    </span>
                  )}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Check size={10} /> BEBAS POSTER
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Check size={10} /> BEBAS FOLLOW
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Check size={10} /> BEBAS ESAI
                  </span>
                  {ftType === "premium" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      <Check size={10} /> LOLOS SELEKSI ADMINISTRASI
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Langkah Lanjutan */}
        {/* Fast Track (sudah bayar): poster otomatis Lolos (hijau), lanjut langsung ke kirim berkas */}
        {fastTrackPaid ? (
          <>
            {/* Langkah 2: Bagikan Poster — LOLOS untuk Fast Track */}
            <div className="mt-6 rounded-3xl border-2 border-emerald-500/40 bg-emerald-50/60 dark:bg-emerald-950/20 p-6 md:p-7 shadow-card animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <CheckCircle2 size={20} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Langkah 2 dari {ftType === "premium" ? "2" : "3"}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                      <Check size={10} /> LOLOS OTOMATIS
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Bagikan Poster Beasiswa</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Karena jalur <strong>{ftType === "premium" ? "Fast Track Premium" : "Fast Track"}</strong>, kamu <strong>bebas</strong> dari tahapan bagikan poster. {ftType === "premium" ? "Status pendaftaran dan administrasi berkas kamu sudah otomatis valid." : "Langsung lanjut ke pengiriman berkas."}
                  </p>
                </div>
              </div>
            </div>

            {/* Langkah 3: Kirim Berkas — disembunyikan untuk Fast Track Premium (auto lolos administrasi) */}
            {ftType !== "premium" && (
              <div className="mt-6 rounded-3xl border-2 border-primary/30 bg-card p-6 md:p-7 shadow-card">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <FileUp size={20} />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold uppercase tracking-wide text-primary">Langkah 3 dari 3</div>
                    <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Kirim Berkas Pendukung</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Siapkan dokumen sesuai persyaratan, lalu masukkan kode pendaftar untuk melengkapi pendaftaran.
                    </p>
                  </div>
                </div>
                <Link
                  to={berkasTo as any}
                  search={{ token } as any}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-95 transition"
                >
                  Kirim Berkas <ArrowRight size={16} />
                </Link>
              </div>
            )}
          </>
        ) : current && !isFastTrack ? (
          <>
            {/* Langkah 2: Bagikan Poster — Reguler */}
            <div className="mt-6 rounded-3xl border-2 border-primary/30 bg-card p-6 md:p-7 shadow-card">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Share2 size={20} />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-primary">Langkah 2 dari 3</div>
                  <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Bagikan Poster Beasiswa</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Sebelum kirim berkas, bantu sebarkan informasi beasiswa ini dengan membagikan poster ke media sosial atau grup WhatsApp.
                  </p>
                </div>
              </div>
              <Link
                to="/bagikan-poster"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-95 transition"
              >
                Bagikan Poster Sekarang <ArrowRight size={16} />
              </Link>
            </div>

            {/* Langkah 3: Kirim Berkas */}
            <div className="card-block mt-6 p-6 md:p-7">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                  <FileUp size={20} />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Langkah 3 dari 3</div>
                  <h2 className="mt-0.5 text-lg font-extrabold text-foreground">Kirim Berkas Pendukung</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Siapkan dokumen sesuai persyaratan, lalu masukkan kode pendaftar untuk melengkapi pendaftaran.
                  </p>
                </div>
              </div>
              <Link
                to={berkasTo as any}
                search={{ token } as any}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground hover:bg-muted transition"
              >
                Kirim Berkas <ArrowRight size={16} />
              </Link>
            </div>
          </>
        ) : null}

        <div className="mt-6 flex flex-col gap-2">
          <Link
            to="/cek-status"
            search={{ token } as any}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground hover:bg-muted transition"
          >
            Cek Status Pendaftaran
          </Link>
        </div>

      </div>
    </main>
  );
}
