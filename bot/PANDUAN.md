# Panduan Menyiapkan Bot WhatsApp "Mengenal Islam"

Cara kerja bot:

1. Anda membagikan materi ke grup WhatsApp Mengenal Islam seperti biasa.
2. Anda **forward** pesan yang sama ke nomor **Bot Mengenal Islam**.
3. Bot menyimpannya ke website. Dalam 1–2 menit materi sudah tampil, dan bot membalas "✅ Tersimpan".

| Yang di-forward | Tersimpan sebagai |
|---|---|
| Link YouTube (boleh dengan teks) | **Video** (baris pertama teks menjadi judul) |
| File PDF (keterangan file menjadi judul) | **Ebook** (file disimpan di website) |
| Teks panjang | **Artikel** (baris pertama menjadi judul, sisanya isi) |
| Teks pendek + link artikel | **Artikel** dengan tombol "Baca di sumber" |

Tambahkan baris berikut di pesan jika ingin (opsional):

```
Tema: Aqidah
Oleh: Ustadz Fulan
```

Perintah ke bot: `bantuan` menampilkan petunjuk, dan `hapus terakhir` menghapus materi yang terakhir disimpan.

Hanya nomor yang terdaftar di `ADMIN_NUMBERS` yang bisa menyimpan materi. Pesan dari nomor lain diabaikan.

---

## Yang perlu disiapkan

- **Satu nomor HP baru** (kartu perdana biasa) yang **belum terdaftar di WhatsApp** dan bisa menerima SMS atau telepon. Jangan pakai nomor pribadi.
- Akun **Facebook** (untuk membuat akun Meta Business).
- Akun **Cloudflare** (gratis): https://dash.cloudflare.com/sign-up
- Akun **GitHub** (sudah ada: kezihome53).

Catat setiap nilai yang ditandai 📝, karena nanti dimasukkan ke Cloudflare di Langkah 4.

---

## Langkah 1 — Aktifkan website (GitHub Pages)

1. Buka https://github.com/kezihome53/Mengenal_Islam, lalu buka **Settings → Pages**.
2. Di **Source** pilih **Deploy from a branch**. Di **Branch** pilih **main** dan folder **/ (root)**, lalu klik **Save**.
3. Tunggu 1–2 menit. Alamat website muncul di bagian atas halaman itu, biasanya `https://kezihome53.github.io/Mengenal_Islam/`.
   📝 **SITE_URL** = alamat tersebut

## Langkah 2 — Token GitHub (izin bot menyimpan materi)

1. Buka https://github.com/settings/personal-access-tokens/new
2. **Token name**: `bot-mengenal-islam`. **Expiration**: pilih paling lama atau *No expiration*.
3. **Repository access**: pilih **Only select repositories**, lalu pilih **Mengenal_Islam**.
4. **Permissions → Repository permissions → Contents**: ubah menjadi **Read and write**.
5. Klik **Generate token** dan salin tokennya. Token hanya tampil sekali.
   📝 **GITHUB_TOKEN** = token tersebut
   📝 **GITHUB_REPO** = `kezihome53/Mengenal_Islam`

## Langkah 3 — Nomor bot di WhatsApp Business Platform (Meta)

1. Buka https://developers.facebook.com/apps dan klik **Create App**.
   - Pilih use case **Connect with customers through WhatsApp**. Jika tidak ada, pilih **Other → Business**.
   - Nama aplikasi: `Mengenal Islam Bot`. Ikuti langkahnya sampai selesai, termasuk membuat atau memilih **Business portfolio**.
2. Di menu kiri buka **WhatsApp → API Setup**.
   - Klik **Add phone number** dan masukkan nomor HP baru. Nama tampilan: `Mengenal Islam`.
   - Masukkan kode verifikasi dari SMS atau telepon.
   - Setelah selesai, salin **Phone number ID** (bukan nomor teleponnya).
     📝 **PHONE_NUMBER_ID** = angka tersebut
3. **Token permanen**:
   - Buka https://business.facebook.com/settings, lalu **Users → System users → Add**. Nama: `bot`, peran **Admin**.
   - Klik **Assign assets**. Pilih aplikasi `Mengenal Islam Bot` (Full control), lalu akun WhatsApp Anda (Full control).
   - Klik **Generate new token**. Pilih aplikasi `Mengenal Islam Bot`, masa berlaku **Never**, dan centang izin `whatsapp_business_messaging` dan `whatsapp_business_management`.
   - Salin tokennya.
     📝 **WA_TOKEN** = token tersebut
4. **App Secret**: di developers.facebook.com buka aplikasi Anda, lalu **App settings → Basic → App secret → Show**.
   📝 **APP_SECRET** = nilai tersebut
5. Masih di **App settings → Basic**, isi **Privacy Policy URL** dengan
   `https://kezihome53.github.io/Mengenal_Islam/kebijakan-privasi.html`, lalu **Save changes**.
6. Buat kata sandi bebas untuk webhook, misalnya `mengenalislam2026rahasia`.
   📝 **VERIFY_TOKEN** = kata sandi tersebut
7. 📝 **ADMIN_NUMBERS** = nomor WA **pribadi** Anda (yang akan mem-forward materi), format `628xxxxxxxxxx` tanpa `+`. Untuk beberapa admin, pisahkan dengan koma.

## Langkah 4 — Jalankan program bot (Cloudflare Workers, gratis)

1. Buka https://dash.cloudflare.com, lalu **Workers & Pages → Create → Create Worker**.
2. Nama: `mengenal-islam-bot`, lalu klik **Deploy**.
3. Klik **Edit code**. Hapus semua kode yang ada, lalu tempel seluruh isi file
   [`bot/worker.js`](https://github.com/kezihome53/Mengenal_Islam/blob/main/bot/worker.js) (buka file itu dan klik tombol *Copy raw file*). Klik **Deploy**.
4. Kembali ke halaman worker, lalu buka **Settings → Variables and Secrets → Add**. Masukkan semua nilai 📝 di atas.
   Pilih tipe **Secret** untuk `WA_TOKEN`, `APP_SECRET`, `GITHUB_TOKEN`, dan `VERIFY_TOKEN`, dan tipe **Text** untuk yang lain:

   | Nama | Contoh |
   |---|---|
   | `VERIFY_TOKEN` | `mengenalislam2026rahasia` |
   | `APP_SECRET` | (dari Langkah 3.4) |
   | `WA_TOKEN` | (dari Langkah 3.3) |
   | `PHONE_NUMBER_ID` | `123456789012345` |
   | `ADMIN_NUMBERS` | `6281234567890` |
   | `GITHUB_TOKEN` | (dari Langkah 2) |
   | `GITHUB_REPO` | `kezihome53/Mengenal_Islam` |
   | `SITE_URL` | `https://kezihome53.github.io/Mengenal_Islam/` |

5. Salin alamat worker, contohnya `https://mengenal-islam-bot.namaanda.workers.dev`.
   Jika dibuka di browser, alamat ini menampilkan "Bot Mengenal Islam aktif."

## Langkah 5 — Sambungkan WhatsApp ke bot (webhook)

1. Di developers.facebook.com buka aplikasi Anda, lalu **WhatsApp → Configuration**.
2. Di **Webhook** klik **Edit**:
   - **Callback URL**: alamat worker dari Langkah 4.5
   - **Verify token**: nilai `VERIFY_TOKEN`
   - Klik **Verify and save**.
3. Di **Webhook fields**, klik **Subscribe** pada baris **messages**.
4. Di bagian atas halaman aplikasi, ubah **App Mode** dari *Development* menjadi **Live**.

## Langkah 6 — Coba

1. Simpan nomor bot di kontak HP Anda dengan nama "Bot Mengenal Islam".
2. Dari nomor admin, kirim `bantuan` ke bot. Bot akan membalas dengan petunjuk.
3. Forward satu materi (misalnya link YouTube kajian). Tunggu balasan "✅ Tersimpan", lalu buka website.

---

## Jika ada masalah

- **Bot tidak membalas sama sekali**: periksa Langkah 5. Webhook harus *Verified*, field **messages** harus sudah di-subscribe, dan aplikasi harus dalam mode **Live**. Periksa juga apakah `ADMIN_NUMBERS` sama persis dengan nomor pengirim (format 628…).
- **Bot membalas "Gagal menyimpan"**: periksa `GITHUB_TOKEN` (izin *Contents: Read and write* untuk repo Mengenal_Islam) dan `GITHUB_REPO`.
- **Melihat pesan error**: di Cloudflare buka worker, lalu **Logs → Begin log stream**, dan kirim pesan ke bot.
- **Menghapus atau mengubah materi**: buka file `data/konten.json` di GitHub, klik ikon pensil, ubah atau hapus entrinya, lalu klik **Commit changes**.
- **File PDF besar (lebih dari 25 MB)**: unggah ke Google Drive, lalu kirim ke bot sebagai teks berisi judul dan link-nya.

## Biaya

- Pesan yang Anda kirim ke bot dan balasan bot di dalam 24 jam: **gratis** (percakapan layanan WhatsApp).
- Cloudflare Workers paket gratis: 100.000 permintaan per hari, jauh lebih dari cukup.
- GitHub Pages: gratis.
