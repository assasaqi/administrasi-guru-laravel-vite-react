# Database MySQL (Laragon)

Skema dan data awal project ini ada di `database/schema.sql`.

## Yang sudah disiapkan

| Item | Nilai |
| :--- | :--- |
| Database | `administrasi_guru_db` |
| Host / Port | `127.0.0.1` / `3306` (MySQL Laragon 8.4) |
| User | `madrasah` |
| Password | `madrasah123` |
| Charset | `utf8mb4` / `utf8mb4_unicode_ci` |

> Catatan: `madrasah_db` **tidak** dipakai karena sudah berisi data project PPDB lain. Database itu tidak diubah.

14 tabel yang dibuat (sama persis dengan `initDb()` di `apps/api/src/db.ts`):
`users`, `sessions`, `jurnal_kbm`, `siswa`, `jadwal_mengajar`, `presensi_siswa`,
`detail_presensi_siswa`, `bahan_ajar`, `lkpd_guru`, `perencanaan_pembelajaran`,
`penilaian_asesmen`, `kalender_pendidikan`, `rincian_pekan_efektif`, `checklist_supervisi`.

## Akun login bawaan

| Username | Password | Role |
| :--- | :--- | :--- |
| `gurutik` | `tik12345` | guru |
| `guru2` | `guru12345` | guru |
| `admin` | `admin123` | admin |

## Import ulang / setup di komputer lain

1. Jalankan MySQL dari Laragon.
2. Buka Terminal Laragon (atau bash), lalu:

```bash
"C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql.exe" -u root < database/schema.sql
```

Atau lewat HeidiSQL/phpMyAdmin: login sebagai `root`, buka tab **Import**, pilih `database/schema.sql`, lalu **Run/Go**.

File bersifat *idempotent* — aman dijalankan berulang, data yang sudah ada tidak terduplikasi.

## Menghapus & membuat ulang database

```bash
"C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql.exe" -u root -e "DROP DATABASE administrasi_guru_db;"
"C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql.exe" -u root < database/schema.sql
```

## Mengubah nama database / kredensial

Aplikasi membaca environment variable berikut (lihat `apps/api/src/db.ts`):

```
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=madrasah
DB_PASSWORD=madrasah123
DB_NAME=administrasi_guru_db
```

Project ini belum memakai `dotenv`, jadi set lewat environment sebelum menjalankan API, contoh di PowerShell:

```powershell
$env:DB_NAME="nama_lain"; pnpm dev
```

Bash:

```bash
DB_NAME=nama_lain pnpm dev
```

Kalau memakai user `root` Laragon (password kosong):

```bash
DB_USER=root DB_PASSWORD= pnpm dev
```
