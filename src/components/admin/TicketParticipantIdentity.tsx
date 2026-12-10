import { useEffect, useState } from "react";
import { ContactRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { ParticipantReport } from "@/lib/reports";
import { kindLabel } from "@/lib/token";

type Registration = Pick<
  Database["public"]["Tables"]["registrations"]["Row"],
  "full_name" | "token" | "email" | "whatsapp" | "kind" | "fast_track" |
  "payment_status" | "education_level" | "school_name" | "grade" |
  "birth_place" | "birth_date" | "gender" | "address" | "created_at"
> & { tier: string | null };

const registrationTime = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeStyle: "medium",
  timeZone: "Asia/Jakarta",
});

export function TicketParticipantIdentity({ report }: { report: ParticipantReport }) {
  const token = report.registrations?.token;
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [failure, setFailure] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setFailure(false);
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("registrations")
          .select("full_name,token,email,whatsapp,kind,fast_track,payment_status,education_level,school_name,grade,birth_place,birth_date,gender,address,created_at,tier:extra->>fast_track_type")
          .eq("token", token)
          .maybeSingle();
        if (error || !data) throw new Error("Pendaftaran tidak tersedia");
        if (active) setRegistration(data);
      } catch {
        if (active) {
          setRegistration(null);
          setFailure(true);
        }
      }
    })();
    return () => { active = false; };
  }, [report, token]);

  if (!token) return null;
  if (failure) return <p className="mt-3 text-xs text-muted-foreground">Identitas pendaftaran belum dapat dimuat. Gunakan Muat ulang untuk mencoba lagi.</p>;
  if (!registration || registration.token !== token) {
    return <p role="status" className="mt-3 text-xs text-muted-foreground">Memuat identitas pendaftaran…</p>;
  }

  const premium = registration.fast_track && registration.tier === "premium";
  const path = registration.fast_track ? (premium ? "Fast Track Premium" : "Fast Track Standar") : "Reguler";
  const valid = registration.payment_status === "paid";
  const fields = [
    ["Nama lengkap", registration.full_name],
    ["Kode pendaftaran", registration.token],
    ["Email", registration.email],
    ["WhatsApp", registration.whatsapp],
    ["Tempat dan tanggal lahir", [registration.birth_place, registration.birth_date].filter(Boolean).join(", ")],
    ["Jenis kelamin", registration.gender],
    ["Alamat", registration.address],
    ["Sekolah / kampus", registration.school_name],
    ["Jenjang", registration.education_level],
    ["Kelas / semester", registration.grade],
    ["Kategori beasiswa", kindLabel(registration.kind)],
    ["Waktu pendaftaran", registration.created_at ? `${registrationTime.format(new Date(registration.created_at))} WIB` : null],
  ];

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Badge variant="outline" className={premium ? "border-amber-300 bg-amber-50 text-amber-900" : registration.fast_track ? "border-blue-200 bg-blue-50 text-blue-900" : ""}>
        {path}
      </Badge>
      {registration.fast_track && (
        <Badge variant="outline" className={valid ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}>
          {valid ? "Sudah Valid" : "Belum Valid"}
        </Badge>
      )}
      <Dialog>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            <ContactRound aria-hidden="true" /> Identitas Pendaftaran
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-xl">
          <DialogHeader>
            <DialogTitle>Identitas Pendaftaran</DialogTitle>
            <DialogDescription>Data peserta yang terhubung dengan tiket ini.</DialogDescription>
          </DialogHeader>
          <dl className="grid gap-3 sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label} className={label === "Alamat" ? "min-w-0 rounded-lg border p-3 sm:col-span-2" : "min-w-0 rounded-lg border p-3"}>
                <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words text-sm">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}
