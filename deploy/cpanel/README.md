# Deploy ke cPanel

Panduan ini menjelaskan cara memasang aplikasi **Administrasi Guru Madrasah** (Laravel 13 + React/Vite) di shared hosting cPanel.

Paket ZIP dibuat dengan:

```bash
npm run build                 # build aset React ke public/build
node deploy/cpanel/build-package.mjs
```

Hasilnya ada di folder `release/`:

| Berkas | Isi |
| --- | --- |
| `administrasi-guru-cpanel-YYYYMMDD.zip` | Aplikasi lengkap (termasuk `vendor/`) |
| `database-lokal-YYYYMMDD.sql` | Dump data dari komputer lokal (opsional) |

Di dalam ZIP juga disertakan `database/import-data-lokal.sql` bila dump berhasil dibuat.

---

## 1. Persyaratan hosting

- **PHP 8.3 atau lebih baru** (pilih di cPanel → *MultiPHP Manager*).
- Ekstensi PHP: `openssl`, `pdo_mysql`, `mbstring`, `fileinfo`, `ctype`, `json`, `tokenizer`, `xml`, `curl`, `bcmath`.
- **MySQL 5.7+ / MariaDB 10.3+**.
- Apache dengan `mod_rewrite` aktif (standar cPanel).
- HTTPS/SSL aktif (Let's Encrypt di cPanel).
- Disarankan ada akses **Terminal** atau **SSH** untuk menjalankan `php artisan`. Bila tidak ada, lihat bagian [Tanpa Terminal](#10-tanpa-terminal).

> Aplikasi harus dipasang di **root domain atau subdomain**, bukan di subfolder (mis. `domain.com/madrasah`), karena aset Vite memakai path absolut `/build/...`.

---

## 2. Unggah dan susun folder

Ada dua skenario. Pilih salah satu.

### Skenario A — document root diarahkan ke `public` (paling disarankan)

1. Di cPanel → **Domains**, ubah *Document Root* domain/subdomain menjadi:
   `/home/USERNAME/administrasi-guru/public`
2. Unggah ZIP ke `/home/USERNAME/` lalu ekstrak, sehingga menjadi:
   ```
   /home/USERNAME/administrasi-guru/   ← isi ZIP
   ```

Selesai. Tidak perlu menyalin folder `public`.

### Skenario B — document root tetap `public_html`

Gunakan ini bila hosting tidak mengizinkan document root diubah.

1. Ekstrak ZIP di **luar** `public_html`:
   ```
   /home/USERNAME/administrasi-guru/
   ```
2. Salin **seluruh isi** `/home/USERNAME/administrasi-guru/public/` ke `/home/USERNAME/public_html/`
   (termasuk folder `build` dan file `.htaccess`).
3. Ganti `/home/USERNAME/public_html/index.php` dengan file
   [`public_html-index.php`](./public_html-index.php), lalu sesuaikan baris:
   ```php
   $appDir = dirname(__DIR__).'/administrasi-guru';
   ```
   bila nama folder aplikasi berbeda.

> Jangan menaruh folder `vendor`, `app`, atau `.env` di dalam `public_html`.

---

## 3. Buat database

1. cPanel → **MySQL® Databases**.
2. Buat database, mis. `user_madrasah`.
3. Buat user database + password kuat, lalu tambahkan user ke database dengan **ALL PRIVILEGES**.
4. Catat: nama database, username, dan password (biasanya berawalan `user_`).

---

## 4. Buat file `.env`

Di folder aplikasi:

```bash
cp .env.production.example .env
nano .env
```

Isi minimal:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://domain-anda.com

DB_DATABASE=user_madrasah
DB_USERNAME=user_dbuser
DB_PASSWORD=password-database

SESSION_SECURE_COOKIE=true   # hanya jika HTTPS sudah aktif

MADRASAH_SECRET=             # lihat catatan di bawah
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=password-admin-yang-kuat
```

Catatan penting:

- **`MADRASAH_SECRET`**: dipakai untuk mengenkripsi kolom password guru. Bila mengimpor data dari komputer lokal, **biarkan kosong** (`MADRASAH_SECRET=`) agar password guru lama tetap bisa dibuka. Bila diisi, nilainya harus sama dengan server lama. Setelah ada data, jangan mengubahnya.
- `SEED_ADMIN_*` hanya dipakai saat tabel `users` masih kosong (instalasi baru).
- `QUEUE_CONNECTION=sync` karena shared hosting tidak punya worker antrean.

---

## 5. App key, permission, dan database

Jalankan dari folder aplikasi (Terminal cPanel/SSH):

```bash
# 1. Kunci aplikasi (hanya sekali, saat .env baru)
php artisan key:generate --force

# 2. Permission folder tulis
chmod -R 775 storage bootstrap/cache
find storage bootstrap/cache -type d -exec chmod 775 {} \;
find storage bootstrap/cache -type f -exec chmod 664 {} \;

# 3. Pilih salah satu: impor data lokal ATAU instalasi baru
```

### Opsi A — pindahkan data yang sudah ada (dari komputer lokal)

Lewati `migrate`/`db:seed`, lalu impor dump:

- **Via phpMyAdmin**: pilih database → tab **Import** → unggah `database/import-data-lokal.sql` → **Go**.
- **Via Terminal**:
  ```bash
  mysql -u user_dbuser -p user_madrasah < database/import-data-lokal.sql
  ```

Dump sudah berisi struktur tabel + data, ditambah **struktur** tabel framework (`laravel_sessions`, `cache`, `jobs`) yang dibutuhkan aplikasi, tanpa data sesi/antrean. Setelah berhasil, hapus file SQL dari server:

```bash
rm database/import-data-lokal.sql
```

Semua akun yang sekarang dipakai di lokal tetap berlaku (termasuk akun admin dan guru).

### Opsi B — instalasi baru (database kosong)

```bash
php artisan migrate --force
php artisan db:seed --force
```

Seeder membuat satu akun operator dari `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` di `.env`. Setelah login pertama, ganti password tersebut.

---

## 6. Optimasi produksi

```bash
php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

Lalu pastikan **OPcache** aktif (biasanya sudah aktif di cPanel). Bila ada menu *Select PHP Version* → *Options*, centang `opcache.enable`.

Setiap kali `.env` diubah, jalankan:

```bash
php artisan optimize:clear
php artisan config:cache
```

---

## 7. Uji aplikasi

1. Buka `https://domain-anda.com` → harus muncul halaman login.
2. Login sebagai admin, cek menu **Ringkasan**, **Data Guru**, **Jadwal**.
3. Login sebagai guru (bila memakai data lokal) dan cek jadwal/jurnal.
4. Cek `https://domain-anda.com/api/health` → `{"ok":true,...}`.
5. Bila aset tidak muncul, lakukan hard refresh (Ctrl+Shift+R).

---

## 8. Keamanan setelah deploy

- `APP_DEBUG=false` dan `APP_ENV=production`.
- Password admin diganti dari menu akun.
- `SEED_ADMIN_PASSWORD` di `.env` diganti (tidak dipakai lagi setelah ada user, tetapi jangan disimpan default).
- `SESSION_SECURE_COOKIE=true` bila HTTPS aktif.
- Hapus `database/import-data-lokal.sql` setelah impor.
- Jangan pernah menaruh `.env` di `public_html`.
- Backup database rutin dari cPanel.

---

## 9. Update aplikasi

1. Build ulang di komputer: `npm run build` lalu `node deploy/cpanel/build-package.mjs`.
2. Unggah ZIP baru, ekstrak **menimpa** folder aplikasi, **kecuali**:
   - `.env`
   - isi `storage/`
3. Jalankan:
   ```bash
   php artisan migrate --force
   php artisan optimize:clear
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```

Bila hanya mengubah tampilan React, cukup ganti isi `public/build` (atau `public_html/build` pada Skenario B) lalu hard refresh.

### Update via Git (tanpa unggah ZIP)

`public/build` ikut di-commit agar server tidak membutuhkan Node.js. `.env`, `vendor/`, `storage/` runtime, `public/hot`, dan `release/` tetap diabaikan Git.

Di komputer (setelah `npm run build`):

```bash
git add -A
git commit -m "update aplikasi"
git push
```

Di server cPanel ( pertama kali: clone repo ke folder baru, lalu salin `.env`, `vendor/`, dan isi `storage/` dari folder lama):

```bash
cd ~/sistem-admin-pembelajaran
git pull --ff-only
bash deploy/cpanel/deploy-git.sh
```

Untuk Skenario B (`public_html`):

```bash
PUBLIC_HTML=~/public_html bash deploy/cpanel/deploy-git.sh
```

---

## 10. Tanpa Terminal

Bila hosting tidak menyediakan Terminal/SSH:

- **Impor database**: gunakan phpMyAdmin seperti Opsi A.
- **APP_KEY**: salin nilai `APP_KEY` dari `.env` di komputer lokal ke `.env` server (aman untuk satu instalasi).
- **Migrasi/seed**: buka `phpMyAdmin`, impor dump data lokal (Opsi A). Untuk instalasi baru tanpa dump, minta bantuan hosting atau jalankan lewat cron sekali:
  ```
  /usr/local/bin/php /home/USERNAME/administrasi-guru/artisan migrate --force
  ```
- **Cache config**: tidak wajib; aplikasi tetap berjalan tanpa `config:cache`.

---

## 11. Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| **500 Server Error** | Cek `storage/logs/laravel.log`. Biasanya permission `storage`/`bootstrap/cache` atau `.env` salah. |
| **Halaman putih / aset 404** | `public/build` belum terunggah, atau document root salah. Pada Skenario B pastikan isi `public/` disalin ke `public_html`. |
| **419 Page Expired** | Cookie sesi gagal. Pastikan `APP_URL` sesuai, `SESSION_DOMAIN=null`, dan HTTPS + `SESSION_SECURE_COOKIE` konsisten. |
| **Login berhasil lalu kembali ke login** | `SESSION_DRIVER=database` tetapi tabel `laravel_sessions` belum ada → jalankan `php artisan migrate --force`. |
| **Password guru tidak bisa dibuka** | `MADRASAH_SECRET` berbeda dari server lama. Kosongkan atau samakan nilainya. |
| **CSS/JS lama masih muncul** | Hard refresh; pastikan `public/build/manifest.json` yang baru ikut terunggah. |
| **Error "Please provide a valid cache path"** | Folder `storage/framework/{cache/data,sessions,views}` hilang. Buat ulang dan beri permission 775. |
| **`php artisan` versi salah** | Gunakan PHP 8.3: `/usr/local/bin/php` atau pilih versi di MultiPHP Manager. |
| **Redirect loop di `/login`** | Hapus cache config: `php artisan optimize:clear`, cek `APP_URL`. |

---

## Struktur ZIP

```
administrasi-guru/
├── app/  bootstrap/  config/  database/  resources/  routes/  storage/  vendor/
├── public/                 # document root (Skenario A)
│   ├── build/              # hasil npm run build
│   ├── .htaccess
│   └── index.php
├── deploy/cpanel/          # panduan ini + contoh .env + index.php public_html
├── artisan  composer.json  composer.lock
├── .env.example            # contoh konfigurasi produksi
└── .env.production.example
```
