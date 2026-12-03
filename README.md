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


## Pembaruan perbaikan tanggal
Versi ini menormalkan tanggal dari Google Sheets (YYYY-MM-DD, ISO timestamp, dan DD/MM/YYYY) agar riwayat transaksi tidak menampilkan Invalid Date. Tidak perlu mengubah data tanggal yang sudah tersimpan.


## Pembaruan respons input
Form transaksi dan daftar belanja sekarang menggunakan optimistic UI: item tampil langsung dengan indikator 'Menyimpan…' sementara Google Apps Script menyimpan ke spreadsheet. Jika server gagal menyimpan, item sementara dibatalkan dan pesan error ditampilkan. Ini mempercepat respons tampilan, bukan mempercepat waktu tulis Google Sheets di sisi server.


## Perbaikan zona waktu tanggal
Backend `Code.gs` menggunakan `Spreadsheet.getSpreadsheetTimeZone()` saat mengubah nilai Date dari Google Sheets menjadi YYYY-MM-DD. Set zona waktu spreadsheet ke (GMT+07:00) Jakarta agar tanggal konsisten. Setelah mengganti Code.gs, deploy ulang Apps Script sebagai New version.


## Perbaikan tampilan tanggal (tanpa timezone browser)
Fungsi `dateLabel` kini memformat tanggal YYYY-MM-DD langsung sebagai teks tanpa membuat objek JavaScript Date. Ini mencegah browser dengan zona waktu berbeda menggeser tanggal kalender sehari. Data Google Sheets tidak diubah.


## Pembaruan laporan harian dan ekspor PDF
- Kartu ringkasan mengikuti tanggal yang dipilih: total penjualan, total belanja, selisih tercatat, dan jumlah transaksi.
- Tombol Ekspor PDF membuat laporan A4 yang rapi melalui dialog cetak browser. Pilih "Save as PDF" / "Simpan sebagai PDF".
- Ekspor CSV tetap tersedia.
- Tidak ada perubahan pada struktur database atau data transaksi.


## Sinkronisasi multi-device (akun bersama)
1. Buka Pengaturan di aplikasi pada perangkat yang saat ini sudah terhubung.
2. Salin URL Web App Google Apps Script yang digunakan (akhiran `/exec`).
3. Di repository GitHub, buka `config.js` dan ganti `PASTE_URL_WEB_APP_APPS_SCRIPT_DI_SINI` dengan URL tersebut.
4. Commit `config.js` ke branch yang terhubung ke Vercel. Vercel akan deploy otomatis.
5. Setelah deployment Ready, buka URL Vercel yang sama dari laptop/HP lain. Perangkat baru tidak perlu memasukkan URL database.
6. Aplikasi mengambil pembaruan otomatis setiap 10 detik selama tab terbuka dan aktif. Saat tab kembali aktif, aplikasi langsung sinkronisasi. Tombol Refresh tetap tersedia.
7. Semua perangkat menulis dan membaca spreadsheet Google Sheets yang sama.

Penting:
- `config.js` adalah konfigurasi publik yang dikirim ke browser. URL Apps Script bukan password; siapa pun yang mengetahui endpoint dan endpoint yang disetel Anyone dapat berpotensi mengakses API. Jangan membagikan URL website/endpoint ke publik. Untuk keamanan lebih kuat diperlukan autentikasi dan otorisasi pengguna.
- Google Sheets + Apps Script menggunakan polling, bukan WebSocket push. "Realtime" di paket ini berarti near-real-time dengan jeda maksimal sekitar 10 detik ketika perangkat aktif dan koneksi tersedia.
- Jika dua perangkat mengedit transaksi yang sama pada saat bersamaan, perubahan terakhir dapat menimpa perubahan sebelumnya. Hindari mengedit baris yang sama secara bersamaan.


## Paket gabungan: perbaikan tanggal + fitur multi-device + laporan
Paket ini menggabungkan:
- Backend `Code.gs` yang membaca kolom tanggal melalui `getDisplayValues()` dan menormalisasikannya ke `YYYY-MM-DD`.
- Kolom selain tanggal tetap diambil dari `getValues()` sehingga nominal, kuantitas, dan ID tidak diformat ulang.
- Fitur edit/hapus transaksi dan daftar belanja.
- Optimistic UI untuk input yang terasa lebih responsif.
- Laporan harian dengan ringkasan dan ekspor PDF.
- Konfigurasi endpoint terpusat melalui `config.js`.
- Sinkronisasi lintas perangkat dengan polling 10 detik.

Pemasangan:
1. Perbarui `Code.gs` di Apps Script, simpan, lalu Deploy > Manage deployments > Edit > New version > Deploy.
2. Isi URL `/exec` yang sama pada `config.js` di GitHub (satu kali), lalu commit.
3. Perbarui file frontend `app.js`, `index.html`, `style.css`, dan `config.js` di root repository GitHub.
4. Tunggu Vercel Production deployment berstatus Ready.
5. Buka URL Vercel yang sama pada perangkat lain. Perangkat baru tidak perlu mengisi URL database secara manual.

Catatan: `config.js` harus berisi URL Apps Script milik pengguna; paket tidak dapat mengisi URL tersebut karena URL pribadi belum diberikan dalam permintaan ini.


## Pembaruan fitur operasional (Desember 2026)
- Filter riwayat penjualan dan belanja berdasarkan rentang tanggal serta pencarian nama/keterangan.
- Grafik penjualan berdasarkan jumlah porsi dan pendapatan, mengikuti filter yang dipilih.
- Kategori daftar belanja dengan satuan otomatis: Ayam fresh (ekor), Beras (liter), Timun (kg), Cabe rawit (kg), Bawang putih (kg), Sasa/Royko/Garam/Sterofoam (pcs), Kertas nasi (per belanja), dan Lainnya (nama serta satuan manual).
- Kolom Keterangan tetap tersedia.
- `Code.gs` diperbarui dari Code(1).gs; kolom `category` ditambahkan di akhir sheet `shopping` secara otomatis saat inisialisasi/sinkronisasi. Data lama tidak dihapus.

### Catatan pemasangan
1. Backup spreadsheet sebelum deployment.
2. Ganti isi Apps Script dengan `Code.gs` pada paket ini dan deploy versi baru.
3. Upload isi folder project ke GitHub/Vercel.
4. Buka menu Pengaturan dan jalankan sinkronisasi. Kolom kategori baru akan ditambahkan pada sheet `shopping` di ujung kanan.
5. Uji tambah/edit daftar belanja dan filter sebelum dipakai operasional.
