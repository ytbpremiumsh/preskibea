import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ClipboardList,
  Crown,
  FileCheck2,
  FilePenLine,
  GraduationCap,
  ListChecks,
  MessageSquare,
  Route as RouteIcon,
  Share2,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/alur-pendaftaran")({
  head: () => ({
    meta: [
      { title: "Alur Pendaftaran Beasiswa — Prestasi Kita" },
      {
        name: "description",
        content:
          "Panduan tahapan Beasiswa Prestasi Kita jalur Reguler, Fast Track Standar, dan Fast Track Premium.",
      },
    ],
  }),
  component: RegistrationGuide,
});

const registration = {
  title: "Daftar dan simpan kode",
  detail:
    "Pilih kategori beasiswa, isi formulir, lalu simpan kode pendaftaran untuk membuka Dashboard Peserta.",
  icon: ClipboardList,
  action: { to: "/daftar", label: "Daftar Sekarang" } as const,
};
const activation = {
  title: "Aktifkan jalur Fast Track",
  detail:
    "Ikuti petunjuk aktivasi. Jika pop-up tertutup, buka Dashboard Peserta dengan kode pendaftaran yang sama untuk melanjutkan.",
  icon: ShieldCheck,
  action: { to: "/peserta", label: "Lanjutkan Aktivasi" } as const,
};
const automaticPoster = {
  title: "Bagikan poster beasiswa",
  detail: "Tahap bagikan poster otomatis lolos setelah Fast Track aktif.",
  icon: Share2,
  automatic: true,
  action: { to: "/bagikan-poster", label: "Lihat Poster" } as const,
};
const automaticEssay = {
  title: "Tahap esai",
  detail: "Kamu otomatis lolos tahap esai setelah Fast Track aktif.",
  icon: FilePenLine,
  automatic: true,
  action: { to: "/peserta", label: "Cek Status Esai" } as const,
};
const documentReview = {
  title: "Seleksi administrasi",
  detail:
    "Unggah berkas sesuai kategori beasiswamu, lalu pantau hasil seleksi administrasi di Dashboard Peserta.",
  icon: FileCheck2,
  action: { to: "/berkas", label: "Kirim Berkas" } as const,
};
const finalStages = [
  {
    title: "Tes Potensi Akademik (TPA)",
    detail:
      "Jika lolos seleksi administrasi, ikuti tes sesuai jadwal dan pantau hasilnya di Dashboard Peserta.",
    icon: ListChecks,
    action: { to: "/peserta", label: "Cek Tahapan TPA" } as const,
  },
  {
    title: "Wawancara",
    detail:
      "Jika lolos TPA, ikuti arahan wawancara dan cek hasil tahap akhir di Dashboard Peserta.",
    icon: MessageSquare,
    action: { to: "/peserta", label: "Cek Tahapan Wawancara" } as const,
  },
];

const paths = [
  {
    id: "reguler",
    name: "Reguler",
    summary:
      "Pendaftaran gratis. Bagikan poster, kirim esai, dan lengkapi berkas sesuai kategori beasiswamu.",
    icon: GraduationCap,
    steps: [
      registration,
      {
        title: "Bagikan poster beasiswa",
        detail:
          "Tahap ini wajib untuk jalur Reguler. Bagikan poster sesuai ketentuan dan kirim bukti melalui WhatsApp sebelum melanjutkan ke esai.",
        icon: Share2,
        action: { to: "/bagikan-poster", label: "Bagikan Poster" } as const,
      },
      {
        title: "Lengkapi dan kirim esai",
        detail:
          "Ikuti instruksi dan persyaratan pada halaman esai, lalu pantau hasil tahap ini di Dashboard Peserta.",
        icon: FilePenLine,
        action: { to: "/esai", search: { token: "" }, label: "Kirim Esai" } as const,
      },
      documentReview,
      ...finalStages,
    ],
  },
  {
    id: "standar",
    name: "Fast Track Standar",
    summary: "Esai otomatis lolos setelah Fast Track aktif. Berkas tetap diseleksi.",
    icon: Zap,
    steps: [
      registration,
      activation,
      automaticPoster,
      automaticEssay,
      documentReview,
      ...finalStages,
    ],
  },
  {
    id: "premium",
    name: "Fast Track Premium",
    summary: "Esai dan seleksi administrasi otomatis lolos setelah Fast Track aktif.",
    icon: Crown,
    steps: [
      registration,
      activation,
      automaticPoster,
      automaticEssay,
      {
        title: "Seleksi administrasi",
        detail:
          "Sistem menandai tahap administrasi lolos setelah Fast Track aktif. Pantau jadwal TPA di Dashboard Peserta.",
        icon: FileCheck2,
        automatic: true,
        action: { to: "/peserta", label: "Cek Status Administrasi" } as const,
      },
      ...finalStages,
    ],
  },
];

function RegistrationGuide() {
  return (
    <div className="bg-muted/30 pb-20">
      <section className="bg-[radial-gradient(ellipse_at_top_right,_#2d4780,_#101a35_68%)] text-white">
        <div className="container-page py-12 sm:py-20 lg:py-24">
          <div className="flex items-center gap-3 text-sm font-semibold text-amber-200">
            <RouteIcon aria-hidden="true" className="h-5 w-5" />
            Panduan Peserta
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
            Alur Pendaftaran Beasiswa
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
            Pilih jalurmu untuk melihat apa yang perlu disiapkan dari pendaftaran sampai wawancara.
          </p>
        </div>
      </section>

      <div className="container-page relative -mt-5">
        <div className="mx-auto max-w-5xl">
          <Tabs defaultValue="reguler">
            <TabsList
              aria-label="Jalur pendaftaran"
              className="grid h-auto w-full grid-cols-3 gap-1.5 rounded-2xl border bg-card p-1.5 shadow-card sm:gap-2 sm:p-2"
            >
              {paths.map(({ id, name, icon: Icon }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="flex min-h-16 flex-col gap-1.5 whitespace-normal rounded-xl px-1 py-2 text-xs leading-tight data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:min-h-12 sm:flex-row sm:px-3 sm:text-sm"
                >
                  <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>

            {paths.map(({ id, name, summary, steps }) => (
              <TabsContent
                key={id}
                value={id}
                className="mt-6 rounded-3xl border bg-card p-4 shadow-card sm:p-8"
              >
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Tahapan {name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {summary}
                </p>

                <ol className="mt-7 space-y-3">
                  {steps.map(
                    ({ title, detail, icon: Icon, action: { label, ...link }, ...step }, index) => (
                      <li key={title} className="relative flex items-start gap-3 sm:gap-5">
                        {index < steps.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-3 left-[19px] top-12 w-px bg-border sm:left-[23px]"
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className="relative mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-background text-sm font-bold tabular-nums text-primary sm:h-12 sm:w-12"
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0 flex-1 rounded-2xl border bg-muted/30 p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <h3 className="flex items-center gap-2 text-base font-bold sm:text-lg">
                              <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                              {title}
                            </h3>
                            {"automatic" in step && step.automatic && (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                                Lolos otomatis
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                            {detail}
                          </p>
                          <Link
                            {...link}
                            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                          >
                            {label}
                            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                          </Link>
                        </div>
                      </li>
                    ),
                  )}
                </ol>
              </TabsContent>
            ))}
          </Tabs>

          <section className="mt-6 flex flex-col gap-4 rounded-3xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="text-xl font-bold">Sudah punya kode pendaftaran?</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Lihat status dan langkah berikutnya di Dashboard Peserta.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/daftar"
                className="inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold hover:bg-muted"
              >
                Daftar
              </Link>
              <Link
                to="/peserta"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Dashboard Peserta <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
