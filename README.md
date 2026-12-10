# Adh-Dhiyaa Finance — Pola Koneksi Damai IV

Paket ini mempertahankan struktur dan fitur Adh-Dhiyaa Finance dari file terbaru yang diunggah, dengan pola komunikasi yang sama seperti aplikasi Damai IV.

## Yang disamakan
- `config.js` berisi endpoint Apps Script terpusat.
- `index.html` memuat `config.js` lebih dahulu, kemudian `app.js`.
- Frontend memakai JSONP dengan callback unik dan `script.src`.
- Backend `Code.gs` memakai `doGet()` dan mengembalikan JavaScript JSONP.
- Bootstrap dijalankan otomatis saat aplikasi dibuka.
- Sinkronisasi ulang berjalan setiap 10 detik ketika halaman aktif.
- Saat tab kembali aktif atau jendela mendapat fokus, aplikasi mencoba memuat ulang data.

## Deploy
1. Backup repository saat ini.
2. Ekstrak ZIP dan ganti file frontend/backend yang sesuai di root repository Vercel.
3. Commit dan push ke branch yang dipakai Vercel.
4. Pastikan deployment berstatus Ready.
5. Di HP/tablet, buka URL Vercel melalui Chrome Incognito untuk pengujian awal.

**Catatan:** `Code.gs` disertakan sebagai salinan dari file yang diunggah. Paket ini tidak mengubah spreadsheet ID, nama sheet, maupun data spreadsheet. Fokus perubahan ada di frontend; endpoint di `config.js` tetap sama.
