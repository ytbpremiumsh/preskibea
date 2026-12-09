import { useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Clock, Copy, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { kindFromToken, kindLabel, type RegKind } from "@/lib/token";
import { supabase } from "@/integrations/supabase/client";

const tierBadges = {
  regular: { label: "Reguler", style: "bg-slate-100 text-slate-800" },
  standard: { label: "Fast Track Standar", style: "bg-blue-100 text-blue-900" },
  premium: { label: "Fast Track Premium", style: "bg-amber-100 text-amber-950" },
};

type Match = {
  name: string;
  token: string;
  valid: boolean;
  created_at?: string | null;
  tier?: keyof typeof tierBadges;
  kind?: RegKind;
};

const registrationTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jakarta",
});

async function copyCode(token: string) {
  try {
    await navigator.clipboard.writeText(token);
    toast.success("Kode pendaftaran disalin.");
  } catch {
    toast.error("Kode belum tersalin. Pilih teks kode untuk menyalinnya.");
  }
}

type Step = "email" | "whatsapp" | null;

export function RegistrationCodeRecovery({ onSelect, triggerLabel = "Lupa Kode Pendaftaran?", preferredKind }: {
  onSelect: (token: string) => void;
  triggerLabel?: string;
  preferredKind?: RegKind;
}) {
  const [step, setStep] = useState<Step>(null);
  const [email, setEmail] = useState("");
  const currentStep = useRef<Step>(null);

  function show(next: Step) {
    currentStep.current = next;
    setStep(next);
    if (!next) setEmail("");
  }

  function restoreFocus(event: Event) {
    if (currentStep.current) event.preventDefault();
  }

  return (
    <Dialog open={step !== null} onOpenChange={(open) => show(open ? "email" : null)}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="mt-3 h-11 w-full border-amber-200 bg-amber-50 font-semibold text-amber-950 hover:border-amber-300 hover:bg-amber-100 hover:text-amber-950"
        >
          <KeyRound aria-hidden="true" /> {triggerLabel}
        </Button>
      </DialogTrigger>
      {step === "email" && (
        <DialogContent key="email" onCloseAutoFocus={restoreFocus} className="w-[calc(100%_-_2rem)] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Lupa Kode Pendaftaran</DialogTitle>
            <DialogDescription>Masukkan email yang digunakan saat mendaftar.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-3" onSubmit={(event) => {
            event.preventDefault();
            if (!email.trim()) return;
            setEmail(email.trim());
            show("whatsapp");
          }}>
            <label className="grid gap-2 text-sm font-semibold">
              Email pendaftar
              <Input type="email" autoComplete="email" maxLength={254} required value={email}
                onChange={(event) => setEmail(event.target.value)} />
            </label>
            <Button type="submit" disabled={!email.trim()}>
              <KeyRound aria-hidden="true" /> Cari kode pendaftaran
            </Button>
          </form>
        </DialogContent>
      )}
      {step === "whatsapp" && (
        <DialogContent key="whatsapp" onCloseAutoFocus={restoreFocus}
          className="max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl gap-0 overflow-y-auto rounded-3xl border-[#cda55e]/40 p-0 [&>button]:text-white [&>button]:ring-offset-[#172748]">
          <DialogHeader className="items-center border-b border-[#cda55e]/40 bg-gradient-to-br from-[#14203a] to-[#263d68] px-5 py-6 text-center sm:text-center">
            <div className="mb-2 grid size-12 place-items-center rounded-2xl border border-[#f2cf8c]/40 bg-white/10 text-[#f2cf8c]">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </div>
            <DialogTitle className="text-white">Verifikasi WhatsApp</DialogTitle>
            <DialogDescription className="text-white/80">
              Masukkan 4 digit terakhir nomor WhatsApp yang Anda gunakan saat mendaftar.
            </DialogDescription>
          </DialogHeader>
          <RecoveryForm email={email} preferredKind={preferredKind} onBack={() => show("email")} onSelect={(token) => {
            onSelect(token);
            show(null);
          }} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function RecoveryForm({ email, preferredKind, onBack, onSelect }: {
  email: string;
  preferredKind?: RegKind;
  onBack: () => void;
  onSelect: (token: string) => void;
}) {
  const [lastFour, setLastFour] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}$/.test(lastFour)) return;
    setMatches(null);
    setProblem("");
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("cek-status-pendaftar", {
        body: { action: "recover", email: email.trim(), whatsapp_last_four: lastFour },
      });
      if (error) {
        const response = (error as { context?: Response }).context;
        if (response?.status === 429) {
          setProblem("Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.");
          return;
        }
        const detail = await response?.clone().json().catch(() => null);
        if (detail?.error === "invalid_recovery_input") {
          setProblem("Periksa kembali format email dan 4 digit terakhir nomor WhatsApp.");
          return;
        }
      }
      if (error || !data?.ok || !Array.isArray(data.matches)) throw new Error();
      setMatches(data.matches);
    } catch {
      setProblem("Pencarian belum berhasil. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  function clearResults() {
    setMatches(null);
    setProblem("");
  }

  const paid = (item: Match) => (item.tier === "standard" || item.tier === "premium") && item.valid;
  const belongsToCategory = (item: Match) =>
    preferredKind && (item.kind ?? kindFromToken(item.token)) === preferredKind;
  const ordered = matches?.slice().sort((first, second) =>
    Number(Boolean(belongsToCategory(second))) - Number(Boolean(belongsToCategory(first))) ||
    Number(paid(second)) - Number(paid(first)),
  );

  return (
    <div className="grid gap-4 p-5">
      <form className="grid gap-4" onSubmit={search}>
        <InputOTP
          aria-label="4 digit terakhir nomor WhatsApp"
          autoComplete="off"
          inputMode="numeric"
          maxLength={4}
          pattern="^[0-9]*$"
          pasteTransformer={(text) => text.replace(/\D/g, "")}
          value={lastFour}
          onChange={(value) => { setLastFour(value); clearResults(); }}
          disabled={busy}
          containerClassName="justify-center"
        >
          <InputOTPGroup className="gap-2 sm:gap-3">
            {[0, 1, 2, 3].map((index) => (
              <InputOTPSlot key={index} index={index} className="h-14 w-12 rounded-xl border bg-muted/30 text-xl font-bold tabular-nums shadow-none sm:w-14" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <Button type="submit" className="bg-[#172748] text-white hover:bg-[#263d68]" disabled={busy || lastFour.length !== 4}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
          {busy ? "Memverifikasi…" : "Verifikasi WhatsApp"}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Ubah email
        </Button>
      </form>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {matches?.length === 0 && <p role="status" className="text-sm text-muted-foreground">Tidak ada pendaftaran yang cocok. Periksa kembali email dan digit WhatsApp Anda.</p>}
      {matches && matches.length > 0 && (
        <ul aria-label="Pendaftaran yang ditemukan" className="space-y-2">
          {ordered?.map((item) => {
            const tier = item.tier && tierBadges[item.tier];
            const registeredAt = item.created_at ? new Date(item.created_at) : null;
            return (
              <li key={item.token} className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-semibold">{item.name}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {item.kind && (
                      <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                        Beasiswa {kindLabel(item.kind)}
                      </span>
                    )}
                    {tier && (
                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${tier.style}`}>
                        {tier.label}
                      </span>
                    )}
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.valid ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
                      {paid(item) ? "Pembayaran terkonfirmasi"
                        : item.tier === "standard" || item.tier === "premium" ? "Belum dibayar"
                          : item.valid ? "Sudah Valid" : "Belum Valid"}
                    </span>
                  </div>
                </div>
                {registeredAt && !Number.isNaN(registeredAt.getTime()) && (
                  <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                    Terdaftar
                    <time dateTime={registeredAt.toISOString()}>{registrationTime.format(registeredAt)} WIB</time>
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="select-all break-all font-mono text-sm">{item.token}</code>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="ghost" onClick={() => void copyCode(item.token)}>
                      <Copy aria-hidden="true" /> Salin kode
                    </Button>
                    <Button type="button" size="sm" variant={paid(item) ? "default" : "outline"} onClick={() => onSelect(item.token)}>
                      Gunakan kode
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
