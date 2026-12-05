import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export async function formatTelegramDailyRevenue(client: SupabaseClient, now = new Date()) {
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const start = new Date(`${day}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 86_400_000);
  const pageSize = 500;
  let afterId: string | undefined;
  let total = 0;

  while (true) {
    const query = client.from("payments").select("id,amount").eq("status", "paid")
      .gte("created_at", start.toISOString()).lt("created_at", end.toISOString())
      .order("id").limit(pageSize);
    const { data, error } = await (afterId ? query.gt("id", afterId) : query);
    if (error) {
      console.error("Failed to load Telegram daily revenue:", error.code);
      return "Belum tersedia";
    }
    for (const payment of data) total += Number(payment.amount);
    if (data.length < pageSize) return rupiah.format(total);
    afterId = data[data.length - 1].id;
  }
}
