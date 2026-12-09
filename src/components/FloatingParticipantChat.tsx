import { useState, type FormEvent } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { ParticipantReports } from "@/components/ParticipantReports";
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
import { isValidToken, normalizeToken } from "@/lib/token";

type VerifiedParticipant = { token: string; reports: ParticipantReport[] };

export function FloatingParticipantChat() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+1rem))] right-4 z-40 rounded-full shadow-lg sm:bottom-6 sm:right-6">
          <MessageCircle aria-hidden="true" />
          Chat Bantuan
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] overflow-y-auto rounded-2xl p-4 sm:inset-auto sm:bottom-6 sm:right-6 sm:max-w-md sm:translate-x-0 sm:translate-y-0 sm:p-5">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Chat Bantuan Peserta</DialogTitle>
          <DialogDescription>
            Laporan dan balasan juga tersedia di Dashboard Peserta.
          </DialogDescription>
        </DialogHeader>
        {open && <ParticipantChatSession />}
      </DialogContent>
    </Dialog>
  );
}

function ParticipantChatSession() {
  const [code, setCode] = useState("");
  const [participant, setParticipant] = useState<VerifiedParticipant | null>(null);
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
      setParticipant({ token, reports: result.reports ?? [] });
      setCode("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kode belum dapat diverifikasi.");
    } finally {
      setBusy(false);
    }
  }

  if (participant) {
    return (
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span role="status" className="text-sm text-muted-foreground">Kode terverifikasi</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setParticipant(null)}>
            Ganti kode
          </Button>
        </div>
        <ParticipantReports token={participant.token} initialReports={participant.reports} compact />
      </div>
    );
  }

  return (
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
  );
}
