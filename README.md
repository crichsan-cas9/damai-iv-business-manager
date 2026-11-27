# Damai IV Business Manager — Google Sheets Edition

Paket web app statis untuk **Ayam Goreng Bawang Putih Damai IV**. Frontend dapat di-deploy ke Vercel tanpa Supabase. Google Sheets menjadi penyimpanan data dan Google Apps Script menjadi API penghubung.

## Isi paket
- `index.html`, `style.css`, `app.js`: aplikasi web.
- `Code.gs`: backend Google Apps Script.

## A. Siapkan database Google Sheets (sekali saja)
1. Buat spreadsheet baru di https://sheets.google.com, beri nama `Database Damai IV`.
2. Dari spreadsheet, pilih **Extensions → Apps Script**.
3. Hapus kode contoh `myFunction` di editor.
4. Buka file `Code.gs` dari ZIP ini, salin seluruh isinya, lalu tempel ke editor Apps Script.
5. Klik **Save**.
6. Pilih **Deploy → New deployment**.
7. Klik ikon roda gigi / Select type, pilih **Web app**.
8. Isi Description: `Damai IV API`; Execute as: **Me**; Who has access: **Anyone**.
9. Klik **Deploy**. Berikan izin yang diminta Google untuk mengakses spreadsheet milikmu.
10. Salin **Web app URL** yang berakhiran `/exec`.
11. Kembali ke spreadsheet. Jika tab database belum muncul, jalankan `doGet` bukan dari editor; tab akan otomatis dibuat ketika aplikasi pertama kali menghubungi endpoint.

## B. Deploy aplikasi ke Vercel
1. Ekstrak ZIP ini. Pastikan `index.html`, `app.js`, dan `style.css` berada langsung di folder utama (root).
2. Buka https://vercel.com/drop.
3. Upload folder project (atau ZIP project jika halaman upload menerima ZIP).
4. Jika Vercel meminta Framework Preset, pilih **Other**. Build Command dan Output Directory dapat dikosongkan; ini adalah situs statis.
5. Deploy. Tidak ada Environment Variables yang diperlukan.

## C. Hubungkan Vercel ke Google Sheets
1. Buka URL Vercel hasil deployment.
2. Masuk ke menu **Pengaturan** pada sidebar.
3. Tempel Web app URL Apps Script yang berakhiran `/exec`.
4. Klik **Simpan & hubungkan**.
5. Klik **Buat / periksa struktur Google Sheets** satu kali.
6. Kembali ke dashboard. Status koneksi seharusnya berubah menjadi `Terhubung ke Google Sheets`.

## D. Cara kerja dan pembaruan data
- Aplikasi memuat ulang data dari Google Sheets setiap 60 detik, saat tab browser kembali aktif, atau ketika tombol Refresh ditekan.
- Semua perangkat yang membuka URL aplikasi dan memakai URL Apps Script yang sama akan membaca database yang sama.
- Catatan transaksi dan daftar stok disimpan di spreadsheet. Ekspor laporan tersedia dalam format CSV yang dapat dibuka di Excel.
- Untuk perubahan kode aplikasi, upload/deploy ulang project di Vercel. Untuk perubahan backend, edit `Code.gs` lalu **Deploy → Manage deployments → Edit → New version → Deploy**.

## Catatan penting tentang akses dan keamanan
Versi ini dirancang untuk instalasi sederhana usaha kecil, bukan sistem perbankan atau data berisiko tinggi. Web App Apps Script dengan akses **Anyone** berarti URL endpoint dapat diakses siapa pun yang memilikinya; URL endpoint tidak boleh dipublikasikan. Jangan menyimpan data pribadi sensitif. Untuk penggunaan multi-karyawan dengan kontrol akses yang kuat, tambahkan autentikasi dan otorisasi sebelum dipakai secara luas. Google Apps Script juga memiliki kuota penggunaan harian dan batas eksekusi.

## Batasan versi awal
- Saldo rekening dihitung dari transaksi yang dicatat. Masukkan nominal bersih yang benar-benar menjadi saldo merchant setelah potongan platform.
- Stok bahan baku dicatat manual melalui stok masuk/keluar; resep dan pengurangan stok otomatis dari penjualan belum diaktifkan.
- Laba pada dashboard adalah selisih penjualan dikurangi pengeluaran yang dicatat, bukan laporan laba-rugi akuntansi lengkap.
- Data lama yang tersimpan pada browser atau project Supabase sebelumnya tidak otomatis dipindahkan. Mulai pencatatan baru di spreadsheet ini atau lakukan migrasi manual.

## Update fitur Edit & Hapus transaksi

Paket `damai-iv-google-sheets-edit-delete.zip` menambahkan edit dan hapus untuk transaksi serta daftar belanja. Agar perubahan aktif:

1. Ekstrak ZIP versi terbaru.
2. Perbarui file frontend (`index.html`, `style.css`, `app.js`) pada project Vercel lalu deploy ulang. Jika memakai Vercel Drop, unggah folder hasil ekstraksi sebagai deployment baru pada project yang sama melalui alur import/deployment project; jangan membuat project baru bila ingin mempertahankan domain.
3. Buka Google Sheets yang sudah digunakan → Extensions → Apps Script.
4. Ganti seluruh isi `Code.gs` dengan file `Code.gs` dari ZIP terbaru, lalu Save.
5. Apps Script → Deploy → Manage deployments → Edit deployment (ikon pensil) → Version: New version → Deploy.
6. URL `/exec` tetap sama jika memperbarui deployment yang sama. Tidak perlu membuat spreadsheet baru dan data lama tetap berada di spreadsheet.
7. Refresh aplikasi Vercel. Coba edit satu transaksi uji, simpan, lalu pastikan perubahan tampil setelah refresh.

Penghapusan bersifat permanen (baris dihapus dari sheet). Pastikan spreadsheet memiliki backup sebelum menghapus transaksi penting.
