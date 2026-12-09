import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export async function recoverRegistration(
  client: SupabaseClient,
  request: Request,
  body: { email?: unknown; whatsapp_last_four?: unknown },
  headers: HeadersInit,
) {
  const respond = (payload: object, status = 200) => {
    const responseHeaders = new Headers(headers);
    responseHeaders.set("Content-Type", "application/json");
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(JSON.stringify(payload), { status, headers: responseHeaders });
  };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const lastFour = typeof body.whatsapp_last_four === "string" ? body.whatsapp_last_four : "";
  if (email.length > 254 || !/^[^@\s*]+@[^@\s*]+\.[^@\s*]+$/.test(email) || !/^\d{4}$/.test(lastFour)) {
    return respond({ ok: false, error: "invalid_recovery_input" }, 400);
  }

  const hash = async (value: string) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipKey = await hash(`registration-recovery-ip:${ip}`);
    const ipLimit = await client.rpc("peserta_rate_limit", { p_key: ipKey });
    if (ipLimit.error) throw ipLimit.error;
    if (!ipLimit.data) return respond({ ok: false, error: "rate_limited" }, 429);

    const emailKey = await hash(`registration-recovery-email:${email}`);
    const emailLimit = await client.rpc("peserta_rate_limit", { p_key: emailKey });
    if (emailLimit.error) throw emailLimit.error;
    if (!emailLimit.data) return respond({ ok: false, error: "rate_limited" }, 429);
    const { data: attempt, error: attemptError } = await client
      .from("peserta_rate_limits").select("attempts").eq("key", emailKey).single();
    if (attemptError) throw attemptError;
    if (attempt.attempts > 5) return respond({ ok: false, error: "rate_limited" }, 429);

    const matches: {
      name: string;
      token: string;
      valid: boolean;
      created_at: string | null;
      kind: string;
      tier: "regular" | "standard" | "premium";
    }[] = [];
    const emailPattern = email.replace(/[\\%_]/g, "\\$&");
    const pageSize = 250;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client
        .from("registrations")
        .select("id,email,full_name,token,whatsapp,fast_track,payment_status,status,created_at,kind,fast_track_type:extra->>fast_track_type")
        .ilike("email", emailPattern)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      for (const row of data) {
        if (row.email?.trim().toLowerCase() !== email || !row.token) continue;
        const digits = (row.whatsapp ?? "").replace(/\D/g, "");
        if (digits.length < 4 || digits.slice(-4) !== lastFour) continue;
        matches.push({
          name: row.full_name,
          token: row.token,
          valid: row.fast_track ? row.payment_status === "paid" : row.status === "approved",
          created_at: row.created_at,
          kind: row.kind,
          tier: !row.fast_track ? "regular" : row.fast_track_type === "premium" ? "premium" : "standard",
        });
      }
      if (data.length < pageSize) break;
    }
    return respond({ ok: true, matches });
  } catch {
    return respond({ ok: false, error: "recovery_unavailable" }, 503);
  }
}
