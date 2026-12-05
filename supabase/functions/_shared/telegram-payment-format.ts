function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Only these template constructs can produce markup; all other text stays plain.
export function formatTelegramPaymentMessage(template: string, variables: Record<string, string>) {
  let source = template || "Pembayaran Masuk: {nama} - {nominal}";
  if (!source.includes("{total_pendapatan_harian}")) {
    source += "\n\nTotal Pendapatan Hari Ini: {total_pendapatan_harian}";
  }
  const interpolate = (text: string) => text.split(/(\{\w+\})/g).map((part) => {
    const key = part.startsWith("{") ? part.slice(1, -1) : "";
    return escapeHtml(Object.prototype.hasOwnProperty.call(variables, key) ? variables[key] : part);
  }).join("");
  const bold = /<b>([^<>\r\n]*Total Pendapatan Hari Ini: \{total_pendapatan_harian\}[^<>\r\n]*)<\/b>|Total Pendapatan Hari Ini: \{total_pendapatan_harian\}|<b>(\{\w+\})<\/b>|\*\{nominal\}\*/g;
  let text = "";
  let offset = 0;
  for (const match of source.matchAll(bold)) {
    const index = match.index ?? offset;
    text += interpolate(source.slice(offset, index));
    const content = match[1] ?? match[2] ?? (match[0] === "*{nominal}*" ? "{nominal}" : match[0]);
    text += `<b>${interpolate(content)}</b>`;
    offset = index + match[0].length;
  }
  text += interpolate(source.slice(offset));
  return { text, parse_mode: "HTML" as const };
}