import { useEffect, useRef, useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Match = { name: string; token: string; valid: boolean };

export function RegistrationCodeRecovery({ onSelect }: { onSelect: (token: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="link" className="mt-2 h-auto px-0 py-2">
          Lupa Kode Pendaftaran?
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Lupa Kode Pendaftaran</DialogTitle>
          <DialogDescription>Gunakan email dan nomor WhatsApp yang terdaftar untuk menemukan kode Anda.</DialogDescription>
        </DialogHeader>
        {open && <RecoveryForm onSelect={(token) => {
          onSelect(token);
          setOpen(false);
        }} />}
      </DialogContent>
    </Dialog>
  );
}

function RecoveryForm({ onSelect }: { onSelect: (token: string) => void }) {
  const [email, setEmail] = useState("");
  const [lastFour, setLastFour] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const [step, setStep] = useState<"email" | "whatsapp">("email");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, [step]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (step === "email") {
      setEmail(email.trim());
      setStep("whatsapp");
      return;
    }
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

  return (
    <>
      <form className="grid gap-3" onSubmit={search}>
        {step === "email" ? (
          <label className="grid gap-2 text-sm font-semibold">
            Email pendaftar
            <Input key="email" ref={input} type="email" autoComplete="email" maxLength={254} required value={email}
              onChange={(event) => setEmail(event.target.value)} />
          </label>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2">
              <span className="min-w-0 break-all text-sm">{email}</span>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => {
                setLastFour("");
                clearResults();
                setStep("email");
              }}>Ubah email</Button>
            </div>
            <label className="grid gap-2 text-sm font-semibold">
              4 digit terakhir nomor WhatsApp terdaftar
              <Input key="whatsapp" ref={input} inputMode="numeric" autoComplete="off" maxLength={4}
                pattern="[0-9]{4}" required disabled={busy} value={lastFour}
                onChange={(event) => { setLastFour(event.target.value.replace(/\D/g, "")); clearResults(); }} />
            </label>
          </>
        )}
        <Button type="submit" disabled={busy || (step === "email" ? !email.trim() : lastFour.length !== 4)}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
          {step === "email" ? "Cari kode pendaftaran" : busy ? "Memverifikasi…" : "Verifikasi WhatsApp"}
        </Button>
      </form>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      {matches?.length === 0 && <p role="status" className="text-sm text-muted-foreground">Tidak ada pendaftaran yang cocok. Periksa kembali email dan digit WhatsApp Anda.</p>}
      {matches && matches.length > 0 && (
        <ul aria-label="Pendaftaran yang ditemukan" className="space-y-2">
          {matches.map((item) => (
            <li key={item.token} className="space-y-2 rounded-xl border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-words font-semibold">{item.name}</span>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.valid ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
                  {item.valid ? "Sudah Valid" : "Belum Valid"}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm">{item.token}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => onSelect(item.token)}>Gunakan kode</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
