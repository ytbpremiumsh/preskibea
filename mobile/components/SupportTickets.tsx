import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "./MobileUI";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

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

function TicketStatus({ ticket }: { ticket: Ticket }) {
  const state = label(ticket);
  const tone = state === "Selesai"
    ? { backgroundColor: "#E5F8F0", color: "#166B51" }
    : state === "Menunggu admin"
      ? { backgroundColor: "#FFF1D6", color: "#7C5107" }
      : { backgroundColor: "#EFECFF", color: "#4635A4" };
  return <Text style={[styles.status, tone]}>{state}</Text>;
}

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

export function SupportTickets({ client, headerPadding }: { client: SupabaseClient; headerPadding: number }) {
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
    <View style={[styles.screen, { paddingTop: headerPadding }]}>
      <LinearGradient colors={["#253463", "#6554D8"]} style={styles.header}>
        <View style={styles.headerIcon}>
          <Ionicons name={selected ? "chatbubble-ellipses-outline" : "chatbubbles-outline"} size={23} color="#FFF" />
        </View>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={styles.headerTitle}>{selected ? "Percakapan Tiket" : "Laporan Kendala"}</Text>
          <Text style={styles.headerSub}>{selected ? `#${selected.id.slice(0, 8).toUpperCase()}` : `${tickets.length} tiket`}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={selected ? "Kembali ke daftar tiket" : "Muat ulang tiket"}
          disabled={!selected && loading}
          onPress={selected ? () => select(undefined) : () => void load()}
          style={({ pressed }) => [styles.headerIcon, pressed && styles.pressed]}
        >
          {!selected && loading ? <ActivityIndicator size="small" color="#FFF" /> : (
            <Ionicons name={selected ? "arrow-back" : "refresh"} size={21} color="#FFF" />
          )}
        </Pressable>
      </LinearGradient>
      {problem ? <Text accessibilityRole="alert" style={styles.error}>{problem}</Text> : null}
      {selected ? (
        <TicketDetail key={selected.id} ticket={selected} client={client} reload={load} />
      ) : (
        <>
          <View style={styles.search}>
            <Ionicons name="search-outline" size={20} color="#68748B" />
            <TextInput accessibilityLabel="Cari tiket" placeholder="Cari judul, nama, atau kode"
              placeholderTextColor="#68748B" value={search} onChangeText={setSearch} style={styles.searchInput} />
          </View>
          <FlatList
            data={visible}
            keyExtractor={(ticket) => ticket.id}
            refreshing={loading}
            onRefresh={() => void load()}
            contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
            ListEmptyComponent={loading ? <ActivityIndicator /> : <Text style={styles.muted}>Tidak ada tiket.</Text>}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => select(item.id)}
                style={({ pressed }) => [styles.card, styles.ticketRow, pressed && styles.pressed]}>
                <View style={styles.ticketIcon}>
                  <Ionicons name="chatbubble-outline" size={20} color={theme.primary} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.subject} numberOfLines={1}>{item.subject}</Text>
                  <Text style={styles.muted} numberOfLines={1}>{item.registrations?.full_name || "Peserta"} · {item.registrations?.token || "-"}</Text>
                  <TicketStatus ticket={item} />
                </View>
                <Ionicons name="chevron-forward" size={17} color="#68748B" />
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
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{ticket.subject}</Text>
        <Text style={styles.muted}>{ticket.registrations?.full_name || "Peserta"} · {ticket.registrations?.token || "-"}</Text>
        <TicketStatus ticket={ticket} />
      </View>
      <View style={[styles.card, styles.bubble]}>
        <Text style={styles.subject}>Peserta</Text>
        <Text>{ticket.message}</Text>
        <Attachment url={ticket.image_url} />
      </View>
      {ticket.messages?.map((entry) => (
        <View key={entry.id} style={[styles.card, styles.bubble, entry.sender === "admin" && styles.admin]}>
          <Text style={styles.subject}>{entry.sender === "admin" ? "Admin" : "Peserta"}</Text>
          <Text>{entry.message}</Text>
          <Attachment url={entry.image_url} />
        </View>
      ))}
      <View style={styles.card}>
        <Text style={styles.subject}>Balas peserta</Text>
        <TextInput accessibilityLabel="Balasan" placeholder="Tulis balasan…" placeholderTextColor="#68748B" multiline maxLength={4000}
          value={reply} onChangeText={setReply} editable={!saving} style={styles.composer} />
        <Pressable accessibilityRole="button" disabled={!reply.trim() || saving}
          onPress={() => void save(ticket.status, reply.trim())}
          style={({ pressed }) => [styles.send, (!reply.trim() || saving) && styles.disabled, pressed && styles.pressed]}>
          {saving ? <ActivityIndicator size="small" color="#FFF" /> : <Ionicons name="send-outline" size={17} color="#FFF" />}
          <Text style={styles.sendText}>Kirim balasan</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" disabled={saving}
        onPress={() => void save(ticket.status === "open" ? "resolved" : "open")}
        style={({ pressed }) => [styles.secondary, saving && styles.disabled, pressed && styles.pressed]}>
        <Ionicons name={ticket.status === "open" ? "checkmark-circle-outline" : "refresh"} size={18} color={theme.primary} />
        <Text style={styles.secondaryText}>{ticket.status === "open" ? "Tandai selesai" : "Buka kembali"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingBottom: 96, gap: 10 },
  flex: { flex: 1, minWidth: 0, gap: 3 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 22, padding: 15 },
  headerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF24" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#FFF" },
  headerSub: { color: "#E9E5FF", fontSize: 12 },
  title: { fontSize: 18, fontWeight: "800", color: theme.navy },
  subject: { fontWeight: "700", color: theme.navy },
  status: { alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, marginTop: 3, fontSize: 11, fontWeight: "700" },
  muted: { color: "#59677F", fontSize: 13 },
  error: { color: "#A22020" },
  card: { borderWidth: 1, borderColor: theme.border, backgroundColor: "#FFF", padding: 14, borderRadius: 18, gap: 6 },
  ticketRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  ticketIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: "#EFECFF", alignItems: "center", justifyContent: "center" },
  bubble: { alignSelf: "flex-start", maxWidth: "94%", minWidth: "38%" },
  admin: { alignSelf: "flex-end", backgroundColor: "#EFECFF" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.border, backgroundColor: "#FFF", borderRadius: 15 },
  searchInput: { flex: 1, minHeight: 46, color: theme.navy },
  composer: { minHeight: 82, textAlignVertical: "top", padding: 11, borderRadius: 12, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.page, color: theme.navy },
  send: { alignSelf: "flex-end", minHeight: 44, paddingHorizontal: 14, borderRadius: 12, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7, backgroundColor: theme.primary },
  sendText: { color: "#FFF", fontWeight: "700" },
  secondary: { minHeight: 44, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 },
  secondaryText: { color: theme.primary, fontWeight: "700" },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
  image: { height: 140, width: 210, maxWidth: "100%", borderRadius: 10 },
});
