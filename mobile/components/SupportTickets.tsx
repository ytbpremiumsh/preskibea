import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Button, FlatList, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: "open" | "resolved";
  image_url: string | null;
  admin_reply?: string | null;
  registrations?: { full_name: string; token: string } | null;
  messages?: { id: string; sender: "admin" | "participant"; message: string; image_url?: string | null }[];
};

async function request(client: SupabaseClient, body: Record<string, unknown>) {
  const { data, error } = await client.functions.invoke("participant-reports", { body });
  if (error || !data?.ok) throw new Error(error?.message ?? data?.error ?? "Permintaan gagal.");
  return data as { reports?: Ticket[]; email_notification?: "sent" | "failed" };
}

const label = (ticket: Ticket) => {
  if (ticket.status === "resolved") return "Selesai";
  const latest = ticket.messages?.at(-1);
  return (latest ? latest.sender === "admin" : Boolean(ticket.admin_reply?.trim()))
    ? "Menunggu peserta" : "Menunggu admin";
};

function Attachment({ url }: { url?: string | null }) {
  if (!url?.startsWith("https://")) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="Buka lampiran" onPress={() => {
      void Linking.openURL(url).catch(() => Alert.alert("Lampiran tidak dapat dibuka"));
    }}>
      <Image source={{ uri: url }} resizeMode="contain" style={styles.image} />
    </Pressable>
  );
}

export function SupportTickets({ client }: { client: SupabaseClient }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, select] = useState<string>();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setProblem("");
    try {
      const result = await request(client, { action: "admin-list" });
      if (id === requestId.current) setTickets(result.reports ?? []);
    } catch {
      if (id === requestId.current) setProblem("Tiket belum dapat dimuat. Coba muat ulang.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [client]);
  useEffect(() => {
    void load();
    return () => { requestId.current++; };
  }, [load]);

  const selected = tickets.find((ticket) => ticket.id === selectedId);
  const visible = tickets.filter((ticket) =>
    [ticket.subject, ticket.registrations?.full_name, ticket.registrations?.token]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Laporan Kendala</Text>
        <Button title={selected ? "Kembali" : "Muat ulang"} onPress={selected ? () => select(undefined) : () => void load()} />
      </View>
      {problem ? <Text accessibilityRole="alert" style={styles.error}>{problem}</Text> : null}
      {selected ? (
        <TicketDetail key={selected.id} ticket={selected} client={client} reload={load} />
      ) : (
        <>
          <TextInput accessibilityLabel="Cari tiket" placeholder="Cari judul, nama, atau kode" value={search} onChangeText={setSearch} style={styles.input} />
          <FlatList
            data={visible}
            keyExtractor={(ticket) => ticket.id}
            refreshing={loading}
            onRefresh={() => void load()}
            contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
            ListEmptyComponent={loading ? <ActivityIndicator /> : <Text style={styles.muted}>Tidak ada tiket.</Text>}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => select(item.id)} style={styles.card}>
                <Text style={styles.subject} numberOfLines={1}>{item.subject}</Text>
                <Text style={styles.muted} numberOfLines={1}>{item.registrations?.full_name || "Peserta"} · {item.registrations?.token || "-"}</Text>
                <Text style={styles.status}>{label(item)}</Text>
              </Pressable>
            )}
          />
        </>
      )}
    </View>
  );
}

function TicketDetail({ ticket, client, reload }: {
  ticket: Ticket;
  client: SupabaseClient;
  reload: () => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(status: Ticket["status"], message = "") {
    if (saving) return;
    setSaving(true);
    try {
      const result = await request(client, { action: "admin-update", id: ticket.id, status, admin_reply: message });
      if (message) setReply("");
      await reload();
      if (message && result.email_notification !== "sent") {
        Alert.alert("Balasan tersimpan", "Pengiriman email belum terkonfirmasi.");
      }
    } catch {
      Alert.alert("Perubahan gagal disimpan", "Periksa koneksi dan muat ulang tiket sebelum mencoba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
      <Text style={styles.title}>{ticket.subject}</Text>
      <Text style={styles.muted}>{ticket.registrations?.full_name || "Peserta"} · {ticket.registrations?.token || "-"}</Text>
      <Text style={styles.status}>{label(ticket)}</Text>
      <View style={styles.card}>
        <Text style={styles.subject}>Peserta</Text>
        <Text>{ticket.message}</Text>
        <Attachment url={ticket.image_url} />
      </View>
      {ticket.messages?.map((entry) => (
        <View key={entry.id} style={[styles.card, entry.sender === "admin" && styles.admin]}>
          <Text style={styles.subject}>{entry.sender === "admin" ? "Admin" : "Peserta"}</Text>
          <Text>{entry.message}</Text>
          <Attachment url={entry.image_url} />
        </View>
      ))}
      <TextInput accessibilityLabel="Balasan" placeholder="Tulis balasan…" multiline maxLength={4000} value={reply} onChangeText={setReply} editable={!saving} style={[styles.input, { minHeight: 82, textAlignVertical: "top" }]} />
      <Button title="Kirim balasan" disabled={!reply.trim() || saving} onPress={() => void save(ticket.status, reply.trim())} />
      <Button title={ticket.status === "open" ? "Tandai selesai" : "Buka kembali"} disabled={saving} onPress={() => void save(ticket.status === "open" ? "resolved" : "open")} />
      {saving && <ActivityIndicator />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 20, fontWeight: "800", color: "#14203A", flexShrink: 1 },
  subject: { fontWeight: "700", color: "#14203A" },
  status: { fontSize: 12, color: "#5344B6", fontWeight: "700" },
  muted: { color: "#536077", fontSize: 13 },
  error: { color: "#A22020" },
  card: { backgroundColor: "#FFF", padding: 13, borderRadius: 12, gap: 5 },
  admin: { backgroundColor: "#EEEAFE", marginLeft: 22 },
  input: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#DAE0EC", backgroundColor: "#FFF" },
  image: { height: 140, width: "100%", borderRadius: 8 },
});
