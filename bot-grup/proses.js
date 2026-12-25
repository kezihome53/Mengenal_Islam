// Penyaring & penyimpan materi dari grup WhatsApp.
// Terpisah dari koneksi WhatsApp (index.js) supaya bisa dites tanpa WhatsApp sungguhan.
// Aturan pengelompokan dan penyimpanan memakai ulang bot/worker.js.

import { entriDariTeks, entriEbook, ubahKonten, idEntri, pdfKah, MAKS_EBOOK_MB } from "../bot/worker.js";

const RE_URL = /https?:\/\/\S+/i;

function angka(x) {
  if (x == null) return 0;
  if (typeof x === "object") return typeof x.toNumber === "function" ? x.toNumber() : Number(x.low || 0);
  return Number(x);
}

// Buka pembungkus pesan (pesan sementara, sekali lihat, dokumen berketerangan).
export function bukaPesan(message) {
  let m = message || {};
  for (let i = 0; i < 5; i++) {
    const dalam = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message ||
      m.viewOnceMessageV2Extension?.message || m.documentWithCaptionMessage?.message;
    if (!dalam) break;
    m = dalam;
  }
  return m;
}

/**
 * @param {object} opsi
 * @param {object} opsi.env            GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH, MIN_KARAKTER
 * @param {() => string|null} opsi.idGrup                 JID grup yang dipantau
 * @param {() => Promise<object[]>} opsi.pesertaGrup      daftar peserta grup (dengan field admin)
 * @param {(msg: object) => Promise<Uint8Array>} opsi.unduhMedia
 * @param {(...a: any[]) => void} [opsi.log]
 */
export function buatPemroses({ env, idGrup, pesertaGrup, unduhMedia, log = console.log }) {
  const minKarakter = Number(env.MIN_KARAKTER || 150);
  const nomorAdmin = String(env.ADMIN_NUMBERS || "").split(",").map(s => s.replace(/\D/g, "")).filter(Boolean);

  async function dariAdmin(key) {
    const pengirim = [key.participant, key.participantAlt].filter(Boolean);
    const digit = j => String(j).split("@")[0].split(":")[0];
    if (nomorAdmin.length && pengirim.some(j => j.endsWith("@s.whatsapp.net") && nomorAdmin.includes(digit(j)))) return true;
    const peserta = await pesertaGrup();
    return peserta.some(p => p.admin && pengirim.some(j => [p.id, p.lid, p.phoneNumber].includes(j)));
  }

  async function simpan(entri) {
    const hasil = await ubahKonten(env, list => {
      if (list.some(k => k.id === entri.id)) return { list, info: "sudah-ada" };
      return { list: [entri, ...list], info: entri, pesan: `Tambah ${entri.jenis}: ${entri.judul}` };
    });
    if (hasil.info === "sudah-ada") return { status: "sudah-ada", entri };
    log(`✅ Tersimpan [${entri.jenis}] ${entri.judul}`);
    return { status: "tersimpan", entri };
  }

  // Kembalikan { status, ... } untuk keperluan log dan tes. Tidak pernah mengirim pesan ke WhatsApp.
  return async function proses(msg) {
    const key = msg.key || {};
    if (!key.remoteJid || key.remoteJid !== idGrup()) return { status: "bukan-grup" };

    const m = bukaPesan(msg.message);
    const meta = { id: key.id, timestamp: angka(msg.messageTimestamp) || Math.floor(Date.now() / 1000) };

    // Pesan dihapus untuk semua → hapus juga dari website.
    if (m.protocolMessage && (m.protocolMessage.type === 0 || m.protocolMessage.type === "REVOKE")) {
      if (!(await dariAdmin(key))) return { status: "bukan-admin" };
      const idHapus = idEntri({ id: m.protocolMessage.key?.id });
      const hasil = await ubahKonten(env, list => {
        const sisa = list.filter(k => k.id !== idHapus);
        return sisa.length === list.length ? { list } : { list: sisa, pesan: `Hapus materi (dihapus di grup): ${idHapus}` };
      });
      if (hasil.pesan) log(`🗑️ Dihapus dari website: ${idHapus}`);
      return { status: hasil.pesan ? "dihapus" : "tidak-ada" };
    }

    if (!(await dariAdmin(key))) return { status: "bukan-admin" };

    // Ebook (PDF)
    if (m.documentMessage) {
      const d = m.documentMessage;
      if (!pdfKah(d.mimetype, d.fileName)) return { status: "dilewati", alasan: "bukan PDF" };
      if (angka(d.fileLength) > MAKS_EBOOK_MB * 1024 * 1024) {
        log(`⚠️ PDF terlalu besar, dilewati: ${d.fileName}`);
        return { status: "dilewati", alasan: "terlalu besar" };
      }
      const bytes = await unduhMedia(msg);
      return simpan(await entriEbook(env, meta, bytes, d.fileName, d.caption));
    }

    const teks = (m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || "").trim();
    if (!teks) return { status: "dilewati", alasan: "bukan teks/PDF" };

    // Salam / pengumuman pendek tanpa tautan bukan materi.
    if (!RE_URL.test(teks) && teks.length < minKarakter) return { status: "dilewati", alasan: "teks pendek" };

    const entri = entriDariTeks(teks, meta);
    if (!entri) return { status: "dilewati", alasan: "kosong" };
    return simpan(entri);
  };
}
