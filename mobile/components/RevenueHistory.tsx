import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { ActivityIndicator, Button, Pressable, StyleSheet, Text, View } from "react-native";
import { PAID_STATUSES, revenueChanges, revenuePeriods, type RevenueUnit } from "../lib/finance";
import { TrendChart } from "./MobileUI";

const options = [["day", "Harian"], ["week", "Mingguan"], ["month", "Bulanan"]] as const;
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export function RevenueHistory({ client, refreshedAt }: { client: SupabaseClient; refreshedAt: Date | null }) {
  const [unit, setUnit] = useState<RevenueUnit>("day");
  const [rows, setRows] = useState<ReturnType<typeof revenueChanges>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const now = new Date();
    const periods = revenuePeriods(unit, now);
    setLoading(true);
    setError(false);
    void (async () => {
      try {
        const records: { amount: number; created_at: string }[] = [];
        const pageSize = 500;
        for (let offset = 0; !abort.signal.aborted; offset += pageSize) {
          const { data, error: failure } = await client.from("payments")
            .select("amount,created_at")
            .in("status", PAID_STATUSES)
            .gte("created_at", periods[0].start.toISOString())
            .lte("created_at", now.toISOString())
            .order("created_at").order("id")
            .range(offset, offset + pageSize - 1)
            .abortSignal(abort.signal);
          if (failure) throw failure;
          records.push(...(data ?? []));
          if (!data || data.length < pageSize) break;
        }
        if (!abort.signal.aborted) setRows(revenueChanges(periods, records));
      } catch {
        if (!abort.signal.aborted) setError(true);
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    })();
    return () => abort.abort();
  }, [client, unit, refreshedAt, retry]);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Tren Pendapatan</Text>
      <View style={styles.options}>
        {options.map(([value, label]) => (
          <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: unit === value }} onPress={() => setUnit(value)}
            style={[styles.tab, unit === value && styles.active]}>
            <Text style={{ color: unit === value ? "#FFF" : "#273657", fontWeight: "700" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {loading ? <ActivityIndicator /> : error ? (
        <View>
          <Text accessibilityRole="alert">Tren pendapatan gagal dimuat.</Text>
          <Button title="Coba lagi" onPress={() => setRetry((value) => value + 1)} />
        </View>
      ) : (
        <>
          <TrendChart points={rows} />
          <Text style={styles.note}>Dibanding periode sebelumnya · WIB. Periode berjalan masih dapat berubah.</Text>
          {[...rows].reverse().map((row, index) => (
            <View key={row.start.toISOString()} style={styles.row}>
              <Text>{row.label}{index === 0 ? " · Berjalan" : ""}</Text>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontWeight: "700" }}>{rupiah.format(row.total)}</Text>
                <Text style={{ color: row.change > 0 ? "#127251" : row.change < 0 ? "#A22020" : "#536077", fontSize: 12 }}>
                  {row.change === 0 ? "Tetap" : `${row.change > 0 ? "Naik" : "Turun"} ${rupiah.format(Math.abs(row.change))}`}
                </Text>
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#FFF", borderRadius: 18, padding: 16, marginTop: 14, gap: 10 },
  title: { color: "#14203A", fontSize: 17, fontWeight: "800" },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tab: { borderRadius: 16, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: "#F0EEFB" },
  active: { backgroundColor: "#5344B6" },
  note: { color: "#536077", fontSize: 12 },
  row: { flexDirection: "row", gap: 8, justifyContent: "space-between", borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#DCE0E9", paddingTop: 8 },
});
