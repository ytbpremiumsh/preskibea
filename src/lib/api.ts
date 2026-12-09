// Client-side API wrappers — sebelumnya pakai TanStack server functions.
// Sekarang panggil Supabase Edge Functions yang dideploy terpisah.
import { supabase } from "@/integrations/supabase/client";

type InvokeResult<T> = { data: T };

async function invoke<T>(fn: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body: body as Record<string, unknown> });
  if (error) {
    // Coba ambil pesan dari response body kalau ada
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.text === "function") {
      let txt = "";
      try {
        txt = await ctx.text();
      } catch {
        /* ignore */
      }
      if (txt) {
        let msg = txt;
        try {
          const j = JSON.parse(txt) as { error?: string; message?: string };
          msg = j.error || j.message || txt;
        } catch {
          /* body bukan JSON */
        }
        throw new Error(msg);
      }
    }
    throw new Error(error.message);
  }
  return data as T;
}

// ─── Registration ───────────────────────────────────────────────────────────

export type SubmitRegistrationInput = {
  kind: "prestasi" | "ekonomi" | "umum" | "yatim";
  full_name: string;
  birth_place: string;
  birth_date: string;
  gender: string;
  address: string;
  whatsapp: string;
  email: string;
  education_level: string;
  school_name: string;
  grade: string;
  main_achievement?: string | null;
  parent_income?: string | null;
  dependents?: number | null;
  photo_url?: string | null;
  student_card_url?: string | null;
  fast_track?: boolean;
  payment_url?: string;
  extra?: Record<string, unknown>;
};

type SubmitRegistrationResult = { token: string; provider?: string };

export async function submitRegistration(input: SubmitRegistrationInput): Promise<SubmitRegistrationResult> {
  return invoke<SubmitRegistrationResult>("submit-registration", input);
}

// Backwards-compat dengan signature lama (useServerFn-style `{ data }`)
export async function submitRegistrationFn(args: { data: SubmitRegistrationInput }) {
  return submitRegistration(args.data);
}

// ─── Berkas ────────────────────────────────────────────────────────────────

export type SubmitBerkasInput = {
  token: string;
  kind: "prestasi" | "ekonomi" | "umum" | "yatim";
  documents: { key: string; label: string; url: string }[];
  essays?: { question: string; answer: string }[];
  registration_updates?: Record<string, any>;
};

export async function submitBerkasDocuments(
  input: SubmitBerkasInput,
): Promise<{ count: number }> {
  return invoke<{ count: number }>("submit-berkas", input);
}

// ─── Esai ──────────────────────────────────────────────────────────────────

export type SubmitEsaiInput = {
  token: string;
  kind: "prestasi" | "ekonomi" | "umum" | "yatim";
  essays: { question: string; answer: string }[];
};

export async function submitEsai(input: SubmitEsaiInput): Promise<{ ok: boolean }> {
  return invoke<{ ok: boolean }>("submit-esai", input);
}


// ─── Email ─────────────────────────────────────────────────────────────────

export type SendAppEmailInput = {
  templateName: string;
  recipientEmail: string;
  idempotencyKey: string;
  templateData?: Record<string, unknown>;
};

export async function sendAppEmail(args: { data: SendAppEmailInput }) {
  return invoke<{ ok: boolean; messageId?: string; skipped?: string }>(
    "send-app-email",
    args.data,
  );
}

export type SendTestEmailInput = {
  templateName: "registration-confirmation" | "berkas-confirmation" | "esai-confirmation" | "ticket-reply";
  recipientEmail: string;
  subject: string;
  html: string;
};

export async function sendTestEmail(args: { data: SendTestEmailInput }) {
  const result = await invoke<{
    ok: boolean;
    sent?: boolean;
    skipped?: string;
    pending?: string;
    messageId?: string;
  }>("send-app-email", {
    ...args.data,
    idempotencyKey: `test-${args.data.templateName}-${Date.now()}`,
    _isTest: true,
  });
  if (result.pending === "domain_verification") {
    throw new Error("Email belum terkirim: domain pengirim belum terverifikasi.");
  }
  if (result.skipped === "recipient_suppressed") {
    throw new Error("Email tidak dikirim karena alamat penerima diblokir oleh layanan email.");
  }
  if (!result.sent) {
    throw new Error("Email belum dapat dipastikan terkirim. Periksa Log Email untuk detailnya.");
  }
  return result;
}

// ─── AI Content ─────────────────────────────────────────────────────────────

export type GenerateAiArticleInput = {
  topic: string;
  category?: string;
  tone?: "informal" | "professional" | "persuasive";
  language?: "id" | "en";
};

export async function generateAiArticle(input: GenerateAiArticleInput): Promise<{
  title: string;
  excerpt: string;
  content: string;
  category: string;
}> {
  return invoke<{
    title: string;
    excerpt: string;
    content: string;
    category: string;
  }>("ai-article-generator", input);
}

export type _InvokeResult<T> = InvokeResult<T>;
