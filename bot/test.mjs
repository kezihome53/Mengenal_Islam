// Tes bot tanpa jaringan: WhatsApp dan GitHub disimulasikan.
// Jalankan: node bot/test.mjs
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import worker, { entriDariTeks, idYoutube, ambilLabel } from "./worker.js";

const env = {
  VERIFY_TOKEN: "rahasia", APP_SECRET: "appsecret", WA_TOKEN: "wa", PHONE_NUMBER_ID: "111",
  ADMIN_NUMBERS: "6281234567890", GITHUB_TOKEN: "gh", GITHUB_REPO: "u/r", SITE_URL: "https://u.github.io/r",
};

// --- Simulasi GitHub + WhatsApp ---
const repo = new Map([["data/konten.json", { content: "[]\n", sha: "s0" }]]);
const balasan = [];
let shaN = 1;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.github.com") {
    const path = decodeURIComponent(u.pathname.replace("/repos/u/r/contents/", ""));
    if (!init.method) {
      const f = repo.get(path);
      if (!f) return new Response("", { status: 404 });
      return Response.json({ sha: f.sha, content: Buffer.from(f.content).toString("base64") });
    }
    const b = JSON.parse(init.body);
    const f = repo.get(path);
    if (f && b.sha !== f.sha) return new Response("conflict", { status: 409 });
    repo.set(path, { content: Buffer.from(b.content, "base64").toString(), sha: "s" + shaN++ });
    return Response.json({});
  }
  if (u.pathname === "/v21.0/111/messages") { balasan.push(JSON.parse(init.body).text.body); return Response.json({}); }
  if (u.pathname === "/v21.0/MEDIA1") return Response.json({ url: "https://lookaside.example/file", file_size: 5 });
  if (u.hostname === "lookaside.example") return new Response(new Uint8Array([37, 80, 68, 70, 45]));
  throw new Error("fetch tak terduga: " + url);
};

const konten = () => JSON.parse(repo.get("data/konten.json").content);

async function kirim(messages) {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { messages } }] }] });
  const sig = "sha256=" + createHmac("sha256", env.APP_SECRET).update(body).digest("hex");
  const tugas = [];
  const res = await worker.fetch(new Request("https://bot.example/", { method: "POST", body, headers: { "x-hub-signature-256": sig } }),
    env, { waitUntil: p => tugas.push(p) });
  await Promise.all(tugas);
  return res;
}
const pesan = (id, extra) => ({ id, from: "6281234567890", timestamp: "1766400000", ...extra });

// --- Fungsi bantu ---
assert.equal(idYoutube("https://youtu.be/dQw4w9WgXcQ?si=x"), "dQw4w9WgXcQ");
assert.equal(idYoutube("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1"), "dQw4w9WgXcQ");
assert.equal(idYoutube("https://youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
assert.equal(idYoutube("https://example.com/watch?v=dQw4w9WgXcQ"), "");
assert.deepEqual(ambilLabel("*Tema:* Fiqih\nJudul").label, { tema: "Fiqih" });

// --- Verifikasi webhook ---
let r = await worker.fetch(new Request("https://bot.example/?hub.mode=subscribe&hub.verify_token=rahasia&hub.challenge=123"), env, {});
assert.equal(await r.text(), "123");
r = await worker.fetch(new Request("https://bot.example/?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=123"), env, {});
assert.equal(r.status, 403);

// --- Tanda tangan salah ditolak ---
r = await worker.fetch(new Request("https://bot.example/", { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=00" } }), env, {});
assert.equal(r.status, 401);

// --- Video YouTube ---
await kirim([pesan("wamid.V1", { type: "text", text: { body: "🎥 *Kajian Tauhid: Makna Laa Ilaaha Illallah*\nUstadz: Fulan\nhttps://youtu.be/dQw4w9WgXcQ\nKajian rutin malam Jumat" } })]);
let k = konten()[0];
assert.equal(k.jenis, "video");
assert.equal(k.judul, "Kajian Tauhid: Makna Laa Ilaaha Illallah");
assert.equal(k.oleh, "Ustadz Fulan");
assert.equal(k.youtube, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
assert.equal(k.tanggal, "2025-12-22");
assert.match(balasan.at(-1), /Tersimpan sebagai \*video\*/);

// --- Webhook dikirim ulang oleh Meta: tidak dobel ---
const n = balasan.length;
await kirim([pesan("wamid.V1", { type: "text", text: { body: "🎥 *Kajian Tauhid: Makna Laa Ilaaha Illallah*\nhttps://youtu.be/dQw4w9WgXcQ" } })]);
assert.equal(konten().length, 1);
assert.equal(balasan.length, n);

// --- Artikel panjang ---
const isi = "Paragraf pertama artikel.\n\nParagraf kedua yang lebih panjang. ".repeat(20);
await kirim([pesan("wamid.A1", { type: "text", text: { body: `*Keutamaan Menuntut Ilmu*\nTema: Ilmu\n\n${isi}` } })]);
k = konten()[0];
assert.equal(k.jenis, "artikel");
assert.equal(k.judul, "Keutamaan Menuntut Ilmu");
assert.equal(k.tema, "Ilmu");
assert.ok(k.isi.startsWith("Paragraf pertama"));

// --- Link artikel pendek ---
await kirim([pesan("wamid.L1", { type: "text", text: { body: "Hukum Shalat Berjamaah\nhttps://muslim.or.id/123-hukum.html" } })]);
k = konten()[0];
assert.equal(k.jenis, "artikel");
assert.equal(k.sumber, "https://muslim.or.id/123-hukum.html");
assert.equal(k.judul, "Hukum Shalat Berjamaah");

// --- Ebook PDF ---
await kirim([pesan("wamid.E1", { type: "document", document: { id: "MEDIA1", filename: "Kitab_Tauhid.pdf", mime_type: "application/pdf", caption: "Kitab Tauhid Terjemah\nTema: Aqidah" } })]);
k = konten()[0];
assert.equal(k.jenis, "ebook");
assert.equal(k.judul, "Kitab Tauhid Terjemah");
assert.ok(repo.has(k.file), "file PDF tersimpan di repo");
assert.match(k.file, /^ebook\/2025-12-22-kitab-tauhid-terjemah-.*\.pdf$/);

// --- Bukan PDF ditolak ---
await kirim([pesan("wamid.E2", { type: "document", document: { id: "MEDIA1", filename: "a.docx", mime_type: "application/msword" } })]);
assert.match(balasan.at(-1), /hanya menyimpan file \*PDF\*/);

// --- Pengirim bukan admin diabaikan ---
const n2 = balasan.length, n3 = konten().length;
await kirim([{ id: "wamid.X", from: "6289999999999", type: "text", text: { body: "spam https://youtu.be/dQw4w9WgXcQ" } }]);
assert.equal(balasan.length, n2);
assert.equal(konten().length, n3);

// --- Gambar: belum didukung ---
await kirim([pesan("wamid.I1", { type: "image", image: { id: "x" } })]);
assert.match(balasan.at(-1), /belum bisa disimpan/);

// --- Bantuan & hapus terakhir ---
await kirim([pesan("wamid.H1", { type: "text", text: { body: "bantuan" } })]);
assert.match(balasan.at(-1), /Bot Mengenal Islam/);
const sebelum = konten().length;
await kirim([pesan("wamid.D1", { type: "text", text: { body: "Hapus terakhir" } })]);
assert.equal(konten().length, sebelum - 1);
assert.match(balasan.at(-1), /Dihapus/);

console.log("Semua tes lulus ✔", konten().map(k => `${k.jenis}: ${k.judul}`));
