# CLAUDE.md

## Proyek
Website statis "Mengenal Islam" (artikel, ebook, video kajian manhaj salaf) + bot WhatsApp yang menyimpan materi otomatis.
Pemilik berkomunikasi dalam Bahasa Indonesia dan bukan programmer: jelaskan dengan bahasa sederhana, tunjukkan pratinjau sebelum menyimpan ke GitHub.

## Struktur
- `index.html` — seluruh website (HTML/CSS/JS dalam satu file, tanpa build). Membaca `data/konten.json` via fetch.
- `data/konten.json` — daftar materi. Field: `id`, `jenis` (artikel|ebook|video), `judul`, `oleh`, `tema`, `tanggal` (YYYY-MM-DD),
  `ringkasan`, lalu `isi`/`sumber` (artikel), `file` (ebook, path `ebook/…pdf` atau URL), `youtube` (video).
  File ini juga ditulis oleh bot lewat GitHub API — jaga formatnya (array JSON, indentasi 2 spasi).
- `bot/worker.js` — Cloudflare Worker satu file tanpa dependensi (ditempel manual di dashboard Cloudflare, jadi jangan tambah import/npm).
- `bot/PANDUAN.md` — panduan penyiapan untuk pemilik; perbarui bila perilaku bot berubah.
- `bot-grup/` — bot grup otomatis (cara yang dipilih pemilik): Node + Baileys (tidak resmi), ikut jadi anggota grup
  WhatsApp satu arah, hanya membaca. `proses.js` = penyaring (tanpa Baileys, bisa dites), `index.js` = koneksi WhatsApp.
  Memakai ulang fungsi pengelompokan/penyimpanan dari `bot/worker.js`. Panduan: `bot-grup/PANDUAN.md`.
- `kebijakan-privasi.html` — dibutuhkan Meta untuk app WhatsApp.

## Perintah
- Tes bot: `node bot/test.mjs` (WhatsApp & GitHub disimulasikan, tanpa jaringan).
- Tes bot grup: `cd bot-grup && npm install && node test.mjs`.
- Pratinjau website: `python3 -m http.server` lalu buka http://localhost:8000 (fetch tidak jalan dari file://).

## Gaya
- Teks antarmuka, pesan bot, dan nama variabel/fungsi dalam Bahasa Indonesia.
- Jangan mengarang isi materi agama (artikel, hadits, fatwa); pakai entri contoh yang jelas ditandai.
- Hosting: GitHub Pages dari branch `main`, root.
