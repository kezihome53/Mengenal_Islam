// Tes penyaring bot grup tanpa WhatsApp/GitHub sungguhan. Jalankan: node bot-grup/test.mjs
import assert from "node:assert/strict";
import { buatPemroses, bukaPesan } from "./proses.js";

const repo = new Map([["data/konten.json", { content: "[]\n", sha: "s0" }]]);
let shaN = 1;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.hostname !== "api.github.com") throw new Error("fetch tak terduga: " + url);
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
};
const konten = () => JSON.parse(repo.get("data/konten.json").content);

const GRUP = "120363000000000000@g.us";
const ADMIN_LID = "11111111111111@lid";
const proses = buatPemroses({
  env: { GITHUB_TOKEN: "x", GITHUB_REPO: "u/r" },
  idGrup: () => GRUP,
  pesertaGrup: async () => [
    { id: ADMIN_LID, phoneNumber: "6281234567890@s.whatsapp.net", admin: "superadmin" },
    { id: "22222222222222@lid", admin: null },
  ],
  unduhMedia: async () => new Uint8Array([37, 80, 68, 70]),
  log: () => {},
});
const pesan = (id, message, extra = {}) =>
  ({ key: { remoteJid: GRUP, id, participant: ADMIN_LID, ...extra }, messageTimestamp: 1766400000, message });

// Video YouTube dari admin
let h = await proses(pesan("3EB0V1", { extendedTextMessage: { text: "*Kajian: Adab Menuntut Ilmu*\nhttps://youtu.be/dQw4w9WgXcQ" } }));
assert.equal(h.status, "tersimpan");
assert.equal(konten()[0].jenis, "video");
assert.equal(konten()[0].judul, "Kajian: Adab Menuntut Ilmu");

// Pesan sama datang lagi → tidak dobel
h = await proses(pesan("3EB0V1", { extendedTextMessage: { text: "*Kajian: Adab Menuntut Ilmu*\nhttps://youtu.be/dQw4w9WgXcQ" } }));
assert.equal(h.status, "sudah-ada");
assert.equal(konten().length, 1);

// Salam pendek tanpa link → dilewati
h = await proses(pesan("3EB0S1", { conversation: "Assalamu'alaikum, selamat pagi semuanya 🙏" }));
assert.equal(h.status, "dilewati");

// Artikel panjang (pesan sementara/ephemeral)
const panjang = "Judul Artikel Panjang\n\n" + "Isi artikel yang cukup panjang untuk dianggap materi. ".repeat(10);
h = await proses(pesan("3EB0A1", { ephemeralMessage: { message: { conversation: panjang } } }));
assert.equal(h.status, "tersimpan");
assert.equal(konten()[0].jenis, "artikel");
assert.equal(konten()[0].judul, "Judul Artikel Panjang");

// PDF berketerangan → ebook, file tersimpan
h = await proses(pesan("3EB0E1", { documentWithCaptionMessage: { message: { documentMessage: {
  mimetype: "application/pdf", fileName: "Ushul_Tsalatsah.pdf", fileLength: { low: 1000, high: 0, toNumber: () => 1000 },
  caption: "Syarah Ushul Tsalatsah\nTema: Aqidah" } } } }));
assert.equal(h.status, "tersimpan");
assert.equal(konten()[0].jenis, "ebook");
assert.equal(konten()[0].tema, "Aqidah");
assert.ok(repo.has(konten()[0].file));

// Dokumen bukan PDF → dilewati
h = await proses(pesan("3EB0E2", { documentMessage: { mimetype: "application/msword", fileName: "a.doc" } }));
assert.equal(h.status, "dilewati");

// Stiker → dilewati
h = await proses(pesan("3EB0K1", { stickerMessage: {} }));
assert.equal(h.status, "dilewati");

// Bukan admin → diabaikan
h = await proses(pesan("3EB0X1", { conversation: "https://youtu.be/dQw4w9WgXcQ" }, { participant: "22222222222222@lid" }));
assert.equal(h.status, "bukan-admin");

// Grup lain → diabaikan
h = await proses({ key: { remoteJid: "999@g.us", id: "Z", participant: ADMIN_LID }, message: { conversation: "https://youtu.be/dQw4w9WgXcQ" } });
assert.equal(h.status, "bukan-grup");

// Admin dikenali lewat nomor telepon (participantAlt)
h = await proses(pesan("3EB0L1", { conversation: "Hukum Puasa Sunnah\nhttps://muslim.or.id/1-puasa.html" },
  { participant: "33333333333333@lid", participantAlt: "6281234567890@s.whatsapp.net" }));
assert.equal(h.status, "tersimpan"); // cocok dengan phoneNumber peserta admin
const prosesDenganNomor = buatPemroses({
  env: { GITHUB_TOKEN: "x", GITHUB_REPO: "u/r", ADMIN_NUMBERS: "6281234567890" },
  idGrup: () => GRUP, pesertaGrup: async () => [], unduhMedia: async () => new Uint8Array(), log: () => {},
});
h = await prosesDenganNomor(pesan("3EB0L2", { conversation: "Tata Cara Wudhu\nhttps://muslim.or.id/2-wudhu.html" },
  { participant: "33333333333333@lid", participantAlt: "6281234567890@s.whatsapp.net" }));
assert.equal(h.status, "tersimpan");

// Admin menghapus pesan di grup → hilang dari website
const sebelum = konten().length;
h = await proses(pesan("3EB0R1", { protocolMessage: { type: 0, key: { id: "3EB0V1" } } }));
assert.equal(h.status, "dihapus");
assert.equal(konten().length, sebelum - 1);
assert.ok(!konten().some(k => k.jenis === "video"));

assert.deepEqual(bukaPesan({ viewOnceMessageV2: { message: { conversation: "x" } } }), { conversation: "x" });

console.log("Semua tes bot grup lulus ✔", konten().map(k => `${k.jenis}: ${k.judul}`));
