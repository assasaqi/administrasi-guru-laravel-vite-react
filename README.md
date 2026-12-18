# Administrasi Guru Madrasah

Aplikasi administrasi pembelajaran madrasah: jurnal mengajar harian, presensi siswa, jadwal mengajar, perangkat pembelajaran, kalender pendidikan, rincian pekan efektif, laporan cetak, serta panel operator (admin).

Aplikasi ini adalah hasil konversi dari backend Node/Hono + frontend React/Vite sebelumnya (dan versi awal Google Apps Script) menjadi **Laravel + Vite + React + TypeScript**.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Backend | Laravel 13 (PHP 8.3+), session auth, validasi, query builder |
| Frontend | React 19 + TypeScript, TanStack Router/Query/Table/Form, Tailwind CSS 4 |
| Build | Vite 6 + `laravel-vite-plugin` |
| Database | MySQL 8 (UTF-8 `utf8mb4`) |

Frontend SPA dilayani langsung oleh Laravel (`resources/views/app.blade.php`). Semua endpoint tetap memakai kontrak lama di bawah prefix `/api` dengan bentuk respons `{ ok, ... }`.

## Kebutuhan

- PHP 8.3+ dengan ekstensi `pdo_mysql`, `openssl`, `mbstring`, `zip`, `fileinfo`, `curl`
- Composer 2
- Node.js 20+ dan npm
- MySQL 8 (mis. Laragon/XAMPP)

> Login akun lama yang masih memakai hash scrypt Node.js membutuhkan Node.js di server saat login pertama. Setelah berhasil login, hash otomatis diubah menjadi bcrypt Laravel.

## Instalasi

```bash
composer install
cp .env.example .env          # Windows: copy .env.example .env
php artisan key:generate

# sesuaikan kredensial DB di .env
php artisan migrate --seed

npm install
npm run build
```

Jalankan server:

```bash
php artisan serve
# buka http://127.0.0.1:8000
```

Mode pengembangan (hot reload):

```bash
php artisan serve
npm run dev
```

## Konfigurasi Penting (.env)

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=administrasi_guru_db
DB_USERNAME=root
DB_PASSWORD=

SESSION_DRIVER=database
SESSION_COOKIE=madrasah_session
SESSION_LIFETIME=480
SESSION_TABLE=laravel_sessions

APP_TIMEZONE=Asia/Jakarta
MADRASAH_SECRET=       # kunci enkripsi password guru (lihat catatan di bawah)
```

- `SESSION_TABLE` dipisah (`laravel_sessions`) agar tabel `sessions` milik aplikasi lama tetap utuh.
- `MADRASAH_SECRET` adalah kunci enkripsi kolom `data_guru.password_enc`. Bila dikosongkan, dipakai `DB_PASSWORD` lalu `madrasah-default-key`, sama seperti aplikasi Node.js sebelumnya, sehingga password guru lama tetap bisa dibuka operator.

## Akun Bawaan (hasil seeder, hanya pada database kosong)

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `admin123` | admin |

> Seeder hanya mengisi data bila tabel masih kosong, sehingga data produksi tidak tertimpa. Akun guru dibuat oleh operator melalui panel admin (Daftar Guru).

## Perintah Berguna

```bash
php artisan migrate            # menjalankan migrasi baru
php artisan db:seed            # mengisi data awal (aman diulang)
npm run typecheck              # cek tipe TypeScript
npm run build                  # build aset produksi
php artisan serve              # server aplikasi
php artisan config:clear       # setelah mengubah .env
```

## Struktur Proyek

```
app/
  Http/Controllers/            # Auth, dashboard, jurnal, presensi, jadwal, dll.
  Http/Controllers/Admin/      # Panel operator (akun guru, daftar guru, lembaga)
  Http/Middleware/             # EnsureAdmin, SecurityHeaders
  Models/User.php              # memakai kolom password_hash
  Support/
    Api.php                    # konstanta + serialisasi payload (camelCase)
    JadwalConflict.php         # deteksi bentrok guru/kelas pada jadwal
    Passwords.php              # verifikasi bcrypt + hash scrypt lama
    SecretBox.php              # enkripsi AES-256-GCM password guru
bootstrap/app.php              # alias middleware, error JSON { ok,message }
database/
  migrations/                  # skema aplikasi (aman untuk DB lama)
  seeders/DatabaseSeeder.php
resources/
  js/                          # SPA React + TypeScript (routes, components, lib)
    lib/shared.ts              # tipe & skema zod (alias @madrasah/shared)
    lib/api.ts                 # klien API + token CSRF
  views/app.blade.php          # entri @vite
routes/web.php                 # grup /api + fallback SPA
legacy/                        # arsip Google Apps Script & skema MySQL lama
```

## Catatan Migrasi Data

- Migrasi memakai penjaga `Schema::hasTable()` sehingga aman dijalankan pada database yang sudah berisi data dari aplikasi lama.
- Kolom `users.password_hash` dipertahankan agar hash lama tetap valid.
- Token CSRF: frontend membaca cookie `XSRF-TOKEN` dan mengirim header `X-XSRF-TOKEN` untuk setiap request mutasi.
- Semua respons error API berbentuk `{ ok: false, message }` (validasi 422, sesi berakhir 401, akses ditolak 403, bentrok jadwal 409).

## Deploy ke cPanel

Panduan langkah demi langkah (document root, database, `.env`, permission, impor data, update) ada di [`deploy/cpanel/README.md`](deploy/cpanel/README.md).

```bash
npm run build:cpanel
```

Perintah tersebut membangun aset React lalu menghasilkan:

- `release/administrasi-guru-cpanel-YYYYMMDD.zip` — aplikasi siap unggah, sudah berisi `vendor/` produksi (tanpa paket dev), `public/build`, dan contoh `.env` produksi.
- `release/database-lokal-YYYYMMDD.sql` — dump data dari database lokal (opsional), juga disalin ke dalam ZIP sebagai `database/import-data-lokal.sql`.

Server harus memakai **PHP 8.3+**, MySQL/MariaDB, dan Apache dengan `mod_rewrite`.

## Lisensi

MIT
