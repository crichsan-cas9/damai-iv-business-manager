# Adh-Dhiyaa' Finance — Spreadsheet-bound Apps Script edition

Paket ini mempertahankan fitur aplikasi Adh-Dhiyaa' Finance dan mengubah koneksi agar mengikuti pola Damai IV:

- Apps Script dibuat dari dalam Spreadsheet melalui `Extensions > Apps Script`.
- Backend mengambil database dengan `SpreadsheetApp.getActiveSpreadsheet()`.
- Tidak memakai `SPREADSHEET_ID`, `SpreadsheetApp.openById()`, atau `Script Properties`.
- Frontend memakai satu URL Web App `/exec` terpusat di `config.js`.
- Semua perangkat memakai endpoint yang sama setelah frontend di-deploy.
- Komunikasi browser menggunakan JSONP (`action`, `payload`, `callback`).
- Sinkronisasi latar belakang setiap 10 detik ketika tab aktif, dan dilewati saat modal/form sedang terbuka.
- Pengaturan menampilkan URL API dari `config.js`, status koneksi, tombol sinkronisasi manual, dan waktu sinkronisasi terakhir yang berhasil.
- Aturan transaksi: Debit = uang masuk (IN), Kredit = uang keluar (OUT). Saldo bertambah pada Debit dan berkurang pada Kredit.

## File paket

- `index.html`
- `style.css`
- `app.js`
- `config.js`
- `Code.gs`

## A. Buat Spreadsheet database BARU

1. Buat Google Spreadsheet baru, misalnya `Database Adh-Dhiyaa Finance`.
2. Buka spreadsheet tersebut.
3. Pilih `Extensions > Apps Script`.
4. Pastikan project Apps Script dibuat dari spreadsheet itu, bukan sebagai project standalone.
5. Hapus kode contoh, lalu salin seluruh isi `Code.gs` dari paket ini.
6. Save.
7. Dari dropdown fungsi di editor, pilih `setupDatabase`, lalu klik Run.
8. Berikan izin akses Google yang diminta.
9. Kembali ke spreadsheet. Sheet database akan dibuat otomatis oleh `setupDatabase()`.

**Penting:** jangan mengisi `SPREADSHEET_ID` di Project Settings > Script Properties. Sistem ini tidak menggunakannya. Hubungan ke spreadsheet berasal dari project Apps Script yang dibuat melalui menu Extensions pada spreadsheet tujuan.

## B. Deploy Apps Script sebagai Web App

1. Di Apps Script, pilih `Deploy > New deployment`.
2. Pilih tipe `Web app`.
3. Description: `Adh-Dhiyaa Finance API`.
4. Execute as: `Me`.
5. Who has access: `Anyone` (sesuaikan kebijakan akses organisasi jika berbeda).
6. Klik Deploy dan selesaikan otorisasi.
7. Salin URL Web App yang berakhiran `/exec`.

Jika backend diperbarui kemudian, gunakan `Deploy > Manage deployments > Edit > New version > Deploy`. URL `/exec` deployment yang sama biasanya tetap.

## C. Hubungkan frontend satu kali

1. Buka `config.js`.
2. Ganti teks `TEMPEL_URL_WEB_APP_APPS_SCRIPT_BERAKHIRAN_EXEC_DI_SINI` dengan URL `/exec` dari deployment Apps Script yang baru.
3. Commit/push file frontend ke GitHub yang terhubung ke Vercel, atau deploy folder ini sebagai project statis.
4. Setelah deployment Vercel Ready, buka aplikasi dan tekan Refresh untuk menguji koneksi.

Contoh:

```js
window.ADH_DHIYAA_CONFIG = {
  endpoint: "https://script.google.com/macros/s/ID_DEPLOYMENT/exec"
};
```

Jangan masukkan URL Spreadsheet. Yang dimasukkan ke `config.js` hanya URL Web App Apps Script.

## D. Perangkat lain

Semua laptop/HP cukup membuka URL Vercel yang sama. Tidak perlu memasukkan URL database pada perangkat baru, karena endpoint dibaca dari `config.js`.

## E. Aturan Debit dan Kredit

- **Debit (IN):** uang masuk; menambah saldo akun kas.
- **Kredit (OUT):** uang keluar; mengurangi saldo akun kas.
- Dashboard menghitung pemasukan dari transaksi Debit dan pengeluaran dari transaksi Kredit.
- Nilai internal `IN`/`OUT` dipertahankan agar kompatibel dengan data lama; label pengguna ditampilkan sebagai Debit/Kredit.

## F. Uji koneksi

Buka URL `/exec` di browser untuk health check, atau gunakan aplikasi dan pilih `Pengaturan > Tes & Sinkronkan Koneksi`.

Jalankan `setupDatabase()` sekali dari editor Apps Script untuk membuat struktur sheet. Backup dahulu jika spreadsheet sudah berisi data.

## Catatan penting

- `getActiveSpreadsheet()` dipakai karena Apps Script harus container-bound ke spreadsheet target. Jika project dibuat sebagai standalone, backend akan menampilkan pesan bahwa spreadsheet aktif tidak ditemukan.
- URL `/exec` berada di `config.js` dan dikirim ke browser. URL ini bukan password. Dengan akses `Anyone`, siapa pun yang mengetahui endpoint dapat mencoba memanggil API. Untuk penggunaan publik atau multi-pengguna, tambahkan autentikasi dan otorisasi.
- JSONP menggunakan permintaan GET. Hindari payload sangat besar karena panjang URL dapat terbatas.
- Sinkronisasi 10 detik adalah near-real-time polling, bukan WebSocket.
- Backup spreadsheet sebelum mengganti backend atau menjalankan setup pada database yang sudah berisi data.


## Mode koneksi API (Auto / Manual)
- **Auto** membaca endpoint dari `config.js` yang dipublikasikan melalui Vercel.
- **Manual** memungkinkan pengguna memasukkan URL Web App Apps Script berakhiran `/exec`.
- Pilihan mode dan URL manual disimpan di localStorage perangkat/browser tersebut; pengaturan manual tidak otomatis berpindah ke perangkat lain.
- Gunakan tombol **Simpan Mode & Tes Koneksi** untuk menerapkan pilihan dan menjalankan bootstrap.
- Auto-sync berjalan setiap 10 detik saat aplikasi terlihat. Waktu sinkronisasi terakhir hanya berubah setelah bootstrap sukses.
- Jika browser menghapus data situs/localStorage, pilihan Manual perlu dimasukkan kembali.
