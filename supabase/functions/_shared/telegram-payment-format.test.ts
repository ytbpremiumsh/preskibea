import test from "node:test";
import assert from "node:assert/strict";
import { formatTelegramPaymentMessage } from "./telegram-payment-format.ts";

const values = { nominal: "Rp100.000", total_pendapatan_harian: "Rp1.500.000", nama: "Ana" };

test("saved HTML daily total supports surrounding emoji without duplicate", () => {
  for (const template of [
    "💰 <b>Total Pendapatan Hari Ini: {total_pendapatan_harian}</b> 🎉",
    "<b>💰 Total Pendapatan Hari Ini: {total_pendapatan_harian} 🎉</b>",
  ]) {
    const result = formatTelegramPaymentMessage(template, values);
    assert.equal(result.text, template.replace("{total_pendapatan_harian}", "Rp1.500.000"));
    assert.equal(result.parse_mode, "HTML");
    assert.equal(result.text.split("Total Pendapatan Hari Ini:").length - 1, 1);
  }
});

test("existing plain daily total becomes bold without duplicate", () => {
  assert.equal(formatTelegramPaymentMessage("💰 Total Pendapatan Hari Ini: {total_pendapatan_harian}", values).text,
    "💰 <b>Total Pendapatan Hari Ini: Rp1.500.000</b>");
});

test("missing daily total is appended once in bold", () => {
  assert.equal(formatTelegramPaymentMessage("Pembayaran {nama}", values).text,
    "Pembayaran Ana\n\n<b>Total Pendapatan Hari Ini: Rp1.500.000</b>");
});

test("existing nominal asterisks render trusted bold", () => {
  assert.equal(formatTelegramPaymentMessage("*{nominal}*\nTotal Pendapatan Hari Ini: {total_pendapatan_harian}", values).text,
    "<b>Rp100.000</b>\n<b>Total Pendapatan Hari Ini: Rp1.500.000</b>");
});

test("plain template HTML and substituted values cannot inject markup", () => {
  const result = formatTelegramPaymentMessage(
    '<i>A&B</i> {nama}\n*{nominal}*\n<b>Total Pendapatan Hari Ini: {total_pendapatan_harian}</b>',
    { nama: '<b>X&Y</b>{nominal}$&', nominal: '<u>10</u>', total_pendapatan_harian: '1 < 2 & 3 > 0' },
  );
  assert.equal(result.text,
    '&lt;i&gt;A&amp;B&lt;/i&gt; &lt;b&gt;X&amp;Y&lt;/b&gt;{nominal}$&amp;\n<b>&lt;u&gt;10&lt;/u&gt;</b>\n<b>Total Pendapatan Hari Ini: 1 &lt; 2 &amp; 3 &gt; 0</b>');
});