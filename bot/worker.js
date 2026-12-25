// Bot "Mengenal Islam": menerima materi yang di-forward ke nomor bot WhatsApp,
// lalu menyimpannya ke website (data/konten.json di repository GitHub).
//
// Berjalan di Cloudflare Workers. Satu file, tanpa dependensi.
// Pengaturan (Settings → Variables and Secrets di Cloudflare):
//   VERIFY_TOKEN     kata sandi bebas, sama dengan yang diisi di Meta saat pasang webhook
//   APP_SECRET       App Secret aplikasi Meta (untuk memastikan pesan benar dari WhatsApp)
//   WA_TOKEN         access token WhatsApp Cloud API
//   PHONE_NUMBER_ID  ID nomor bot di WhatsApp Cloud API
//   ADMIN_NUMBERS    nomor yang boleh mengirim materi, pisahkan koma, format 628xxxxxxxxxx
//   GITHUB_TOKEN     token GitHub (fine-grained) dengan izin Contents: Read and write
//   GITHUB_REPO      contoh: kezihome53/Mengenal_Islam
//   GITHUB_BRANCH    opsional, bawaan: main
//   SITE_URL         opsional, alamat website untuk dicantumkan di balasan bot

const GRAPH = "https://graph.facebook.com/v21.0";
const KONTEN_PATH = "data/konten.json";
export const MAKS_EBOOK_MB = 25;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Verifikasi webhook oleh Meta (sekali saat pemasangan).
    if (request.method === "GET") {
      if (!url.searchParams.has("hub.mode")) return new Response("Bot Mengenal Islam aktif.");
      const ok = url.searchParams.get("hub.mode") === "subscribe" && !!env.VERIFY_TOKEN &&
        url.searchParams.get("hub.verify_token") === env.VERIFY_TOKEN;
      return ok ? new Response(url.searchParams.get("hub.challenge")) : new Response("Forbidden", { status: 403 });
    }
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    const body = await request.text();
    if (!(await tandaTanganValid(body, request.headers.get("x-hub-signature-256"), env.APP_SECRET))) {
      return new Response("Invalid signature", { status: 401 });
    }

    let data;
    try { data = JSON.parse(body); } catch { return new Response("Bad JSON", { status: 400 }); }

    const pesan = [];
    for (const entry of data.entry || [])
      for (const change of entry.changes || [])
        for (const m of change.value?.messages || []) pesan.push(m);

    // Balas 200 secepatnya; pemrosesan lanjut di belakang.
    ctx.waitUntil((async () => { for (const m of pesan) await prosesPesan(m, env); })());
    return new Response("OK");
  },
};

// ---------- Pemrosesan pesan ----------

export async function prosesPesan(m, env) {
  const admin = String(env.ADMIN_NUMBERS || "").split(",").map(s => s.replace(/\D/g, "")).filter(Boolean);
  if (!admin.includes(String(m.from))) return; // abaikan pengirim selain admin

  try {
    const teks = (m.text?.body ?? m.document?.caption ?? "").trim();
    const perintah = teks.toLowerCase();

    if (m.type === "text" && (perintah === "bantuan" || perintah === "help")) {
      return balas(env, m.from, PESAN_BANTUAN);
    }
    if (m.type === "text" && perintah === "hapus terakhir") {
      const hasil = await ubahKonten(env, list => {
        if (!list.length) return { list, info: null };
        const [hapus, ...sisa] = urutTerbaru(list);
        return { list: sisa, info: hapus, pesan: `Hapus materi: ${hapus.judul}` };
      });
      return balas(env, m.from, hasil.info ? `🗑️ Dihapus: ${hasil.info.judul}` : "Belum ada materi untuk dihapus.");
    }

    let entri;
    if (m.type === "text") {
      entri = entriDariTeks(teks, m);
    } else if (m.type === "document") {
      entri = await entriDariDokumen(m, env);
      if (typeof entri === "string") return balas(env, m.from, entri);
    } else {
      return balas(env, m.from,
        "Maaf, jenis pesan ini belum bisa disimpan. Kirim teks artikel, link YouTube, link artikel, atau file PDF. Ketik *bantuan* untuk petunjuk.");
    }
    if (!entri) return balas(env, m.from, "Pesannya kosong, tidak ada yang disimpan.");

    const hasil = await ubahKonten(env, list => {
      if (list.some(k => k.id === entri.id)) return { list, info: "sudah-ada" };
      return { list: [entri, ...list], info: entri, pesan: `Tambah ${entri.jenis}: ${entri.judul}` };
    });

    if (hasil.info === "sudah-ada") return;
    const situs = env.SITE_URL ? `\n\nAkan tampil di ${env.SITE_URL} dalam 1–2 menit.` : "";
    return balas(env, m.from, `✅ Tersimpan sebagai *${entri.jenis}*\n${entri.judul}${entri.tema ? `\nTema: ${entri.tema}` : ""}${situs}`);
  } catch (err) {
    console.error(err);
    return balas(env, m.from, "⚠️ Gagal menyimpan materi. Coba kirim ulang beberapa saat lagi.").catch(() => {});
  }
}

const PESAN_BANTUAN = `*Bot Mengenal Islam*
Forward materi ke sini, otomatis tersimpan ke website:

• *Link YouTube* → Video kajian
• *File PDF* → Ebook (keterangan file jadi judul)
• *Teks panjang* → Artikel (baris pertama jadi judul)
• *Link artikel* → Artikel dengan tautan sumber

Opsional, tambahkan baris:
Tema: Aqidah
Oleh: Ustadz Fulan

Perintah:
• *hapus terakhir* — hapus materi terakhir
• *bantuan* — tampilkan pesan ini`;

// ---------- Membentuk entri ----------

const RE_URL = /https?:\/\/[^\s<>"']+/gi;

export function idYoutube(url) {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : "";
}

function bersihkanFormat(s) {
  // Hilangkan tanda format WhatsApp (*tebal*, _miring_, ~coret~) dan emoji pembuka umum.
  return s.replace(/[*_~`]+/g, "").replace(/^[\s\p{Extended_Pictographic}\uFE0F•\-–—:|]+/u, "").trim();
}

function potong(s, n) {
  s = s.replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;
}

// Ambil baris "Tema: ..." dan "Oleh: ..." (atau "Ustadz: ...", "Penulis: ...") lalu buang dari teks.
export function ambilLabel(teks) {
  const label = {};
  const sisa = [];
  for (const baris of teks.split("\n")) {
    const b = bersihkanFormat(baris);
    const m = b.match(/^(tema|kategori|oleh|ustadz|ustadzah|penulis|pemateri)\s*:\s*(.+)$/i);
    if (m) {
      const k = m[1].toLowerCase();
      if (k === "tema" || k === "kategori") label.tema = m[2].trim();
      else label.oleh = (k === "ustadz" || k === "ustadzah" ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ` : "") + m[2].trim();
    } else sisa.push(baris);
  }
  return { label, teks: sisa.join("\n").trim() };
}

function tanggal(m) {
  const t = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
  // Tanggal menurut WIB (UTC+7).
  return new Date(t.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
}

export function idEntri(m) {
  return "wa-" + String(m.id || Date.now()).replace(/[^\w-]/g, "").slice(-24);
}

export function entriDariTeks(teksAsli, m) {
  const { label, teks } = ambilLabel(teksAsli);
  if (!teks) return null;
  const dasar = { id: idEntri(m), tanggal: tanggal(m), ...label };
  const urls = teks.match(RE_URL) || [];
  const yt = urls.map(idYoutube).find(Boolean);
  const tanpaUrl = teks.replace(RE_URL, "").trim();
  const barisPertama = bersihkanFormat(tanpaUrl.split("\n").find(b => bersihkanFormat(b)) || "");

  if (yt) {
    const ringkasan = tanpaUrl.split("\n").slice(1).join(" ");
    return { ...dasar, jenis: "video", judul: potong(barisPertama || "Video kajian", 140),
             ringkasan: potong(bersihkanFormat(ringkasan), 300), youtube: `https://www.youtube.com/watch?v=${yt}` };
  }

  // Teks pendek berisi tautan → artikel dengan tautan sumber.
  if (urls.length && tanpaUrl.length < 400) {
    let judul = barisPertama;
    if (!judul) { try { judul = new URL(urls[0]).hostname.replace(/^www\./, ""); } catch { judul = "Artikel"; } }
    const ringkasan = tanpaUrl.split("\n").slice(1).join(" ");
    return { ...dasar, jenis: "artikel", judul: potong(judul, 140), ringkasan: potong(bersihkanFormat(ringkasan), 300), sumber: urls[0] };
  }

  // Teks panjang → artikel lengkap. Baris pertama jadi judul.
  const baris = teks.split("\n");
  const iJudul = baris.findIndex(b => bersihkanFormat(b));
  const judul = potong(bersihkanFormat(baris[iJudul]), 140);
  const isi = baris.slice(iJudul + 1).join("\n").trim() || teks;
  return { ...dasar, jenis: "artikel", judul, ringkasan: potong(bersihkanFormat(isi), 220), isi,
           ...(urls.length ? { sumber: urls[urls.length - 1] } : {}) };
}

async function entriDariDokumen(m, env) {
  const d = m.document;
  if (!pdfKah(d.mime_type, d.filename)) return "Saat ini bot hanya menyimpan file *PDF* sebagai ebook.";

  // Unduh file dari WhatsApp.
  const info = await fetchJson(`${GRAPH}/${d.id}`, { headers: { Authorization: `Bearer ${env.WA_TOKEN}` } });
  if (info.file_size && info.file_size > MAKS_EBOOK_MB * 1024 * 1024) return PESAN_TERLALU_BESAR;
  const r = await fetch(info.url, { headers: { Authorization: `Bearer ${env.WA_TOKEN}` } });
  if (!r.ok) throw new Error(`Unduh media gagal: ${r.status}`);
  return entriEbook(env, m, new Uint8Array(await r.arrayBuffer()), d.filename, d.caption);
}

export const PESAN_TERLALU_BESAR =
  `File terlalu besar (maks ${MAKS_EBOOK_MB} MB). Unggah ke Google Drive lalu kirim link-nya beserta judul.`;

export function pdfKah(mime, nama) {
  return /pdf/i.test(mime || "") || /\.pdf$/i.test(nama || "");
}

// Simpan file PDF ke repo (folder ebook/) dan kembalikan entri ebook-nya.
// `m` cukup berisi { id, timestamp }.
export async function entriEbook(env, m, bytes, namaFile, caption) {
  const nama = namaFile || "ebook.pdf";
  const { label, teks } = ambilLabel(caption || "");
  const judul = potong(bersihkanFormat(teks.split("\n")[0] || "") || nama.replace(/\.pdf$/i, "").replace(/[_-]+/g, " "), 140);
  const slug = judul.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 60) || "ebook";
  const path = `ebook/${tanggal(m)}-${slug}-${String(m.id || "").slice(-6).replace(/\W/g, "")}.pdf`;
  await simpanFile(env, path, keBase64(bytes), `Tambah file ebook: ${judul}`);

  const ringkasan = teks.split("\n").slice(1).join(" ");
  return { id: idEntri(m), tanggal: tanggal(m), ...label, jenis: "ebook", judul,
           ringkasan: potong(bersihkanFormat(ringkasan), 300), file: path };
}

// ---------- GitHub ----------

function gh(env, path, init = {}) {
  const branch = env.GITHUB_BRANCH || "main";
  const sep = path.includes("?") ? "&" : "?";
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}${init.method ? "" : `${sep}ref=${branch}`}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "mengenal-islam-bot",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

async function simpanFile(env, path, base64, pesan, sha) {
  const r = await gh(env, path, {
    method: "PUT",
    body: JSON.stringify({ message: pesan, content: base64, branch: env.GITHUB_BRANCH || "main", ...(sha ? { sha } : {}) }),
  });
  if (!r.ok) { const e = new Error(`GitHub PUT ${path}: ${r.status} ${await r.text()}`); e.status = r.status; throw e; }
  return r.json();
}

// Baca konten.json, ubah dengan fungsi `ubah`, tulis kembali. Diulang bila bentrok dengan perubahan lain.
export async function ubahKonten(env, ubah) {
  for (let percobaan = 0; percobaan < 3; percobaan++) {
    const r = await gh(env, KONTEN_PATH);
    let list = [], sha;
    if (r.ok) {
      const f = await r.json();
      sha = f.sha;
      list = JSON.parse(dariBase64(f.content));
    } else if (r.status !== 404) {
      throw new Error(`GitHub GET konten: ${r.status}`);
    }
    const hasil = ubah(list);
    if (!hasil.pesan) return hasil; // tidak ada perubahan
    try {
      await simpanFile(env, KONTEN_PATH, keBase64(new TextEncoder().encode(JSON.stringify(hasil.list, null, 2) + "\n")), hasil.pesan, sha);
      return hasil;
    } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e;
    }
  }
  throw new Error("Gagal menyimpan konten setelah 3 percobaan");
}

function urutTerbaru(list) {
  return [...list].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
}

// ---------- WhatsApp ----------

async function balas(env, ke, teks) {
  const r = await fetch(`${GRAPH}/${env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: ke, type: "text", text: { body: teks } }),
  });
  if (!r.ok) console.error("Balas WA gagal", r.status, await r.text());
}

// ---------- Utilitas ----------

async function fetchJson(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

export async function tandaTanganValid(body, header, secret) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  const hex = [...sig].map(b => b.toString(16).padStart(2, "0")).join("");
  const dapat = header.slice(7);
  if (dapat.length !== hex.length) return false;
  let beda = 0;
  for (let i = 0; i < hex.length; i++) beda |= hex.charCodeAt(i) ^ dapat.charCodeAt(i);
  return beda === 0;
}

function keBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function dariBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
