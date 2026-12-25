# Panduan Bot Grup Otomatis "Mengenal Islam"

Bot ini **ikut menjadi anggota grup** WhatsApp Mengenal Islam. Setiap materi yang dibagikan admin di grup
otomatis tersimpan ke website. Anda cukup share sekali ke grup seperti biasa.

| Yang dibagikan di grup | Tersimpan sebagai |
|---|---|
| Link YouTube (boleh dengan teks) | **Video** (baris pertama teks menjadi judul) |
| File PDF | **Ebook** (keterangan file menjadi judul, file disimpan di website) |
| Teks panjang (150 huruf atau lebih) | **Artikel** (baris pertama menjadi judul) |
| Teks pendek + link artikel | **Artikel** dengan tombol "Baca di sumber" |
| Salam/pengumuman pendek tanpa link, stiker, gambar tanpa teks | Dilewati |

- Tambahkan baris `Tema: Aqidah` atau `Oleh: Ustadz Fulan` di pesan jika ingin (opsional).
- Jika Anda **menghapus pesan untuk semua** di grup, materi itu ikut terhapus dari website.
- Bot **hanya membaca**, tidak pernah mengirim pesan ke grup.

> ⚠️ **Penting:** cara ini memakai WhatsApp secara **tidak resmi** (bot menumpang sebagai "perangkat tertaut").
> Ini melanggar ketentuan WhatsApp, sehingga **nomor bot bisa diblokir** sewaktu-waktu. Grup dan nomor utama
> Anda tidak terpengaruh. Jika diblokir, ganti dengan nomor baru dan tautkan ulang (Langkah 4).
> Jangan pernah menautkan bot ke nomor utama Anda.

---

## Yang perlu disiapkan

1. **Nomor baru** khusus bot, **dipasang di aplikasi WhatsApp** di HP cadangan (atau sebagai WhatsApp kedua di HP Anda).
   Beri nama profil, misalnya "Arsip Mengenal Islam".
2. **Masukkan nomor bot ke grup** Mengenal Islam sebagai anggota biasa (tidak perlu jadi admin).
3. **Token GitHub**: buat seperti Langkah 2 di [`bot/PANDUAN.md`](../bot/PANDUAN.md)
   (izin *Contents: Read and write* untuk repo Mengenal_Islam).
4. **Server yang menyala 24 jam** untuk menjalankan program bot. Pilih salah satu:
   - **VPS murah** (sekitar Rp50–100 ribu per bulan), misalnya paket VPS Linux termurah di penyedia lokal. Pilih **Ubuntu**.
     Paling stabil, dan cara inilah yang dijelaskan di bawah.
   - **HP Android cadangan** yang selalu tersambung Wi-Fi dan dicas, dengan aplikasi **Termux**. Gratis, tapi kurang stabil.

---

## Langkah 1 — Masuk ke server

Penyedia VPS memberi alamat IP, username (biasanya `root`), dan kata sandi. Dari komputer, buka **Terminal**
(Windows: *PowerShell*) lalu ketik (ganti `IP_SERVER`):

```bash
ssh root@IP_SERVER
```

## Langkah 2 — Pasang program

Salin-tempel perintah berikut satu per satu:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs git
```

```bash
git clone https://github.com/kezihome53/Mengenal_Islam.git && cd Mengenal_Islam/bot-grup && npm install
```

## Langkah 3 — Isi pengaturan

```bash
cp .env.contoh .env && nano .env
```

Isi `BOT_NUMBER`, `GROUP_NAME` (nama grup persis seperti di WhatsApp), dan `GITHUB_TOKEN`.
Simpan dengan **Ctrl+O**, lalu **Enter**, lalu keluar dengan **Ctrl+X**.

## Langkah 4 — Tautkan bot ke nomor WhatsApp-nya (sekali saja)

```bash
npm start
```

Layar akan menampilkan **Kode tautan** (8 huruf/angka). Di HP **nomor bot**:
**WhatsApp → ⋮ / Pengaturan → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon saja**,
lalu masukkan kode tersebut.

Jika berhasil, layar menampilkan:

```
✅ Tersambung ke WhatsApp.
👀 Memantau grup "Mengenal Islam" (1 admin).
```

Coba bagikan satu materi di grup. Dalam beberapa detik muncul `✅ Tersimpan [video] …`, dan website
terupdate dalam 1–2 menit. Tekan **Ctrl+C** untuk berhenti, lalu lanjut ke Langkah 5.

## Langkah 5 — Jalankan terus-menerus (24 jam, termasuk setelah server restart)

```bash
npm install -g pm2 && pm2 start index.js --name bot-grup && pm2 save && pm2 startup
```

Perintah berguna:

- `pm2 logs bot-grup`: melihat apa yang sedang dikerjakan bot (keluar dengan Ctrl+C)
- `pm2 restart bot-grup`: menjalankan ulang bot
- Memperbarui program bot: `cd ~/Mengenal_Islam && git pull && cd bot-grup && npm install && pm2 restart bot-grup`

HP nomor bot **tidak perlu menyala terus**, tapi buka WhatsApp di HP itu **minimal sekali tiap 2 minggu**
supaya perangkat tertaut tidak terlepas.

---

## Jika ada masalah

- **"Grup tidak ditemukan"**: bot menampilkan daftar grup yang diikutinya. Salin nama yang benar ke `GROUP_NAME` di `.env`,
  lalu `pm2 restart bot-grup`.
- **"Bot dikeluarkan dari perangkat tertaut"**: jalankan `rm -rf auth && npm start`, lalu ulangi Langkah 4.
- **Materi tidak tersimpan**: lihat `pm2 logs bot-grup`. Kemungkinan salahnya ada di token GitHub, atau teksnya terlalu pendek
  dan tanpa link (dianggap salam). Untuk melihat alasan setiap pesan dilewati, tambahkan `LOG_DETAIL=1` di `.env`.
- **Nomor bot diblokir WhatsApp**: siapkan nomor baru, masukkan ke grup, ubah `BOT_NUMBER`, lalu
  `rm -rf auth && npm start` dan ulangi Langkah 4. Materi yang sudah tersimpan di website tidak hilang.
- **Materi lama** (sebelum bot dipasang) tidak terbaca otomatis. Ekspor chat grup (menu grup → Lainnya → Ekspor chat)
  dan minta bantuan untuk memasukkannya sekaligus.
