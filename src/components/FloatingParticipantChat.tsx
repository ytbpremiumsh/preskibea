import { FastTrackCheckoutButton } from "@/components/FastTrackCheckoutButton";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bell, Headset, Loader2, ShieldCheck } from "lucide-react";
import { ParticipantReports } from "@/components/ParticipantReports";
import { RegistrationCodeRecovery } from "@/components/RegistrationCodeRecovery";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportRequest, type ParticipantReport } from "@/lib/reports";
import { supabase } from "@/integrations/supabase/client";
import { isValidToken, normalizeToken } from "@/lib/token";

type VerifiedParticipant = { token: string; reports: ParticipantReport[] };

function adminReplyIds(reports: ParticipantReport[]) {
  return reports.flatMap((report) =>
    (report.messages ?? []).filter((entry) => entry.sender === "admin")
      .map((entry) => `${report.id}:${entry.id}`),
  );
}

export function FloatingParticipantChat() {
  const [open, setOpen] = useState(false);
  const [participant, setParticipant] = useState<VerifiedParticipant | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const token = participant?.token;
  const replies = participant ? adminReplyIds(participant.reports) : [];
  const unread = replies.filter((id) => !seen.has(id)).length;

  useEffect(() => {
    if (!token || open) return;
    let active = true;
    let checking = false;
    const refresh = async () => {
      if (!active || checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const result = await reportRequest({ action: "list", token });
        if (active) {
          setParticipant((current) => current?.token === token
            ? { token, reports: result.reports ?? [] }
            : current);
        }
      } catch {
        // The badge keeps the last successful count until the next refresh.
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(() => void refresh(), 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [open, token]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label={unread ? `Chat Bantuan, ${unread} balasan baru` : undefined}
          className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+1rem))] right-4 z-40 h-12 gap-2 rounded-full border border-[#cda55e]/60 bg-[#172748] px-4 text-white shadow-[0_8px_28px_#17274855] hover:bg-[#243961] sm:bottom-6 sm:right-6"
        >
          <Headset className="text-[#f2cf8c]" aria-hidden="true" />
          Chat Bantuan
          {unread > 0 && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#f2cf8c] px-1 text-center text-xs font-bold leading-5 text-[#172748]">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100%_-_2rem)] flex-col gap-0 overflow-hidden rounded-3xl border-[#cda55e]/40 bg-background p-0 shadow-2xl sm:inset-auto sm:bottom-6 sm:right-6 sm:max-w-md sm:translate-x-0 sm:translate-y-0 [&>button]:text-white [&>button]:ring-offset-[#172748]">
        <DialogHeader className="shrink-0 border-b border-[#cda55e]/40 bg-gradient-to-br from-[#14203a] to-[#263d68] px-5 py-5 pr-11 text-left">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#f2cf8c]/40 bg-white/10 text-[#f2cf8c]">
              <Headset className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <DialogTitle className="text-base text-white">Chat Bantuan Peserta</DialogTitle>
              <DialogDescription className="text-xs text-white/80">
                Terhubung dengan tiket di Dashboard Peserta.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {open && (participant ? (
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/35 px-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
                  Kode terverifikasi
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => {
                  setParticipant(null);
                  setSeen(new Set());
                }}>
                  Ganti kode
                </Button>
              </div>
              <FastTrackPaymentStatus key={participant.token} token={participant.token} />
              {unread > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#cda55e]/50 bg-[#fff5e0] px-3 py-2 text-[#493315]">
                  <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    <Bell className="size-4" aria-hidden="true" /> {unread} balasan baru
                  </span>
                  <button type="button" className="text-xs font-semibold underline" onClick={() => setSeen(new Set(replies))}>
                    Tandai dibaca
                  </button>
                </div>
              )}
              <ParticipantReports
                token={participant.token}
                initialReports={participant.reports}
                onReportsLoaded={(reports) => setParticipant((current) =>
                  current?.token === participant.token ? { ...current, reports } : current,
                )}
                compact
              />
            </div>
          ) : (
            <ParticipantCodeForm onVerified={(verified) => {
              setSeen(new Set());
              setParticipant(verified);
            }} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type FastTrackStatus = {
  fast_track?: boolean;
  payment_status?: string | null;
  extra?: { fast_track_type?: string } | null;
};

function FastTrackPaymentStatus({ token }: { token: string }) {
  const [status, setStatus] = useState<FastTrackStatus | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let checking = false;
    const refresh = async () => {
      if (checking) return;
      checking = true;
      try {
        const { data, error } = await supabase.functions.invoke("cek-status-pendaftar", {
          body: { token },
        });
        if (error || !data?.ok || !data.data) throw new Error("Status tidak tersedia");
        if (active) {
          setStatus((current) => current?.payment_status === "paid" ? current : data.data);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        checking = false;
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [token]);

  const markPaid = useCallback(() => {
    setStatus((current) => current ? { ...current, payment_status: "paid" } : current);
    setFailed(false);
  }, []);

  if (failed) {
    return <p role="status" className="text-xs text-muted-foreground">Status pembayaran belum dapat dimuat. Buka ulang chat untuk mencoba lagi.</p>;
  }
  if (!status?.fast_track) return null;

  const paid = status.payment_status === "paid";
  const tier = status.extra?.fast_track_type === "premium" ? "Premium" : "Standar";

  return (
    <section aria-label="Status pembayaran Fast Track" className="space-y-2 rounded-xl border bg-card px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">Fast Track {tier}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paid ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
          {paid ? "Sudah Valid" : "Belum Valid"}
        </span>
      </div>
      {!paid && (
        <FastTrackCheckoutButton
          token={token}
          onPaid={markPaid}
          className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
        />
      )}
    </section>
  );
}

function ParticipantCodeForm({ onVerified }: { onVerified: (participant: VerifiedParticipant) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const token = normalizeToken(code);
    if (!isValidToken(token)) {
      setError("Format kode pendaftaran tidak valid. Contoh: PK-PRE-7F3K9D.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await reportRequest({ action: "list", token });
      onVerified({ token, reports: result.reports ?? [] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kode belum dapat diverifikasi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border bg-card p-4">
      <form onSubmit={verify} className="grid gap-3">
        <label className="grid gap-2 text-sm font-medium">
          Kode Pendaftaran
          <Input
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setError("");
            }}
            placeholder="PK-PRE-7F3K9D"
            maxLength={128}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={busy}
            required
          />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy || !code.trim()}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
          {busy ? "Memverifikasi…" : "Verifikasi kode"}
        </Button>
      </form>
      {!busy && (
        <RegistrationCodeRecovery onSelect={(token) => {
          setCode(token);
          setError("");
        }} />
      )}
    </div>
  );
}
