# Mengenal Islam

Website kumpulan artikel, ebook, dan video kajian Islam yang dibagikan di grup WhatsApp Mengenal Islam.

- **Website**: `index.html`. Daftar materi diambil dari `data/konten.json` dan ditampilkan lewat GitHub Pages.
- **Bot WhatsApp**: `bot/worker.js`. Materi yang di-forward ke nomor bot otomatis tersimpan ke `data/konten.json`.
  Cara menyiapkannya ada di [bot/PANDUAN.md](bot/PANDUAN.md).
- **Bot grup otomatis**: `bot-grup/`. Bot ikut menjadi anggota grup dan menyimpan setiap materi yang dibagikan admin.
  Cara menyiapkannya ada di [bot-grup/PANDUAN.md](bot-grup/PANDUAN.md).
- **Ebook (PDF)** yang dikirim lewat bot disimpan di folder `ebook/`.
