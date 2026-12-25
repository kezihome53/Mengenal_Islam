// Bot grup "Mengenal Islam": ikut menjadi anggota grup WhatsApp dan menyimpan setiap materi
// yang dibagikan admin ke website. Hanya membaca — tidak pernah mengirim pesan.
//
// Jalankan: npm install, isi file .env (lihat .env.contoh), lalu npm start.
// Panduan lengkap: PANDUAN.md

import { readFileSync, existsSync } from "node:fs";
import makeWASocket, {
  useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, downloadMediaMessage, Browsers,
} from "baileys";
import pino from "pino";
import { buatPemroses } from "./proses.js";

// ---------- Pengaturan dari file .env ----------
const folder = new URL(".", import.meta.url).pathname;
if (existsSync(folder + ".env")) {
  for (const baris of readFileSync(folder + ".env", "utf8").split("\n")) {
    const m = baris.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const env = process.env;
for (const wajib of ["GITHUB_TOKEN", "GITHUB_REPO", "BOT_NUMBER", "GROUP_NAME"]) {
  if (!env[wajib]) { console.error(`❌ ${wajib} belum diisi di file .env`); process.exit(1); }
}

const logger = pino({ level: "warn" });
let grup = { id: null, peserta: [] };
let antrean = Promise.resolve();

async function mulai() {
  const { state, saveCreds } = await useMultiFileAuthState(folder + "auth");
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version, auth: state, logger,
    browser: Browsers.ubuntu("Chrome"),
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });
  sock.ev.on("creds.update", saveCreds);

  const proses = buatPemroses({
    env,
    idGrup: () => grup.id,
    pesertaGrup: async () => grup.peserta,
    unduhMedia: msg => downloadMediaMessage(msg, "buffer", {}, { logger, reuploadRequest: sock.updateMediaMessage }),
  });

  let kodeDiminta = false;
  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    // Pertama kali: tautkan bot ke nomor WhatsApp-nya dengan kode pairing.
    if (qr && !state.creds.registered && !kodeDiminta) {
      kodeDiminta = true;
      const kode = await sock.requestPairingCode(env.BOT_NUMBER.replace(/\D/g, ""));
      console.log(`\n🔑 Kode tautan: ${kode}\n` +
        `Di HP nomor bot: WhatsApp → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon, lalu masukkan kode ini.\n`);
    }
    if (connection === "open") {
      console.log("✅ Tersambung ke WhatsApp.");
      await muatGrup(sock);
    }
    if (connection === "close") {
      const kode = lastDisconnect?.error?.output?.statusCode;
      if (kode === DisconnectReason.loggedOut) {
        console.error("❌ Bot dikeluarkan dari perangkat tertaut. Hapus folder auth lalu jalankan ulang untuk menautkan lagi.");
        process.exit(1);
      }
      console.log(`Koneksi terputus (${kode ?? "?"}), menyambung ulang dalam 5 detik…`);
      setTimeout(mulai, 5000);
    }
  });

  sock.ev.on("groups.update", ups => { if (ups.some(u => u.id === grup.id)) muatGrup(sock); });
  sock.ev.on("group-participants.update", u => { if (u.id === grup.id) muatGrup(sock); });

  sock.ev.on("messages.upsert", ({ messages, type }) => {
    if (type !== "notify") return; // abaikan riwayat lama
    for (const msg of messages) {
      antrean = antrean.then(() => proses(msg)).then(h => {
        if (h.status === "dilewati" && env.LOG_DETAIL) console.log(`· dilewati (${h.alasan})`);
      }).catch(err => console.error("⚠️ Gagal memproses pesan:", err.message));
    }
  });
}

async function muatGrup(sock) {
  try {
    const semua = Object.values(await sock.groupFetchAllParticipating());
    const nama = env.GROUP_NAME.trim().toLowerCase();
    const g = semua.find(x => x.id === env.GROUP_ID) || semua.find(x => (x.subject || "").trim().toLowerCase() === nama);
    if (!g) {
      console.error(`❌ Grup "${env.GROUP_NAME}" tidak ditemukan. Grup yang diikuti nomor bot:\n` +
        semua.map(x => `   • ${x.subject}`).join("\n"));
      return;
    }
    const pertama = grup.id !== g.id;
    grup = { id: g.id, peserta: g.participants || [] };
    if (pertama) console.log(`👀 Memantau grup "${g.subject}" (${grup.peserta.filter(p => p.admin).length} admin).`);
  } catch (err) {
    console.error("⚠️ Gagal memuat data grup:", err.message);
  }
}

mulai();
