-- =====================================================================
-- Sistem Administrasi Guru Madrasah - Skema Database MySQL
-- Target: MySQL 8.x (Laragon) / MariaDB 10.6+
--
-- Cara pakai di Laragon:
--   1. Buka Laragon > Database (HeidiSQL/phpMyAdmin), login sebagai root.
--   2. Import file ini. Semua tabel + data awal akan dibuat otomatis.
--
-- File ini idempotent: aman dijalankan berulang kali tanpa duplikasi data.
-- Jika tabel sudah dibuat otomatis oleh aplikasi (initDb di apps/api/src/db.ts),
-- cukup jalankan bagian CREATE DATABASE + CREATE USER di bawah.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS `administrasi_guru_db`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Akun aplikasi (default ada di apps/api/src/db.ts).
-- Password: madrasah123  |  Ubah jika perlu, atau hapus bagian ini dan
-- gunakan user root Laragon (set DB_USER=root, DB_PASSWORD= di env).
-- ---------------------------------------------------------------------
CREATE USER IF NOT EXISTS 'madrasah'@'localhost' IDENTIFIED BY 'madrasah123';
CREATE USER IF NOT EXISTS 'madrasah'@'127.0.0.1' IDENTIFIED BY 'madrasah123';
CREATE USER IF NOT EXISTS 'madrasah'@'%' IDENTIFIED BY 'madrasah123';

GRANT ALL PRIVILEGES ON `administrasi_guru_db`.* TO 'madrasah'@'localhost';
GRANT ALL PRIVILEGES ON `administrasi_guru_db`.* TO 'madrasah'@'127.0.0.1';
GRANT ALL PRIVILEGES ON `administrasi_guru_db`.* TO 'madrasah'@'%';
FLUSH PRIVILEGES;

USE `administrasi_guru_db`;

-- =====================================================================
-- 1. AKUN & SESI
-- =====================================================================
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama VARCHAR(150) NOT NULL,
  mapel VARCHAR(120) NOT NULL DEFAULT '',
  role ENUM('guru', 'admin') NOT NULL DEFAULT 'guru',
  jabatan VARCHAR(120) NOT NULL DEFAULT 'Guru Mata Pelajaran',
  status ENUM('Aktif', 'Nonaktif') NOT NULL DEFAULT 'Aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id INT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 2. JURNAL KBM
-- =====================================================================
CREATE TABLE IF NOT EXISTS jurnal_kbm (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  username VARCHAR(64) NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  tanggal DATE NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  jam_ke VARCHAR(120) NOT NULL,
  tujuan_pembelajaran TEXT NOT NULL,
  bahan_ajar TEXT NOT NULL,
  lkpd VARCHAR(255) NOT NULL,
  tautan VARCHAR(512) NOT NULL DEFAULT '',
  total_siswa INT NOT NULL,
  siswa_hadir INT NOT NULL,
  siswa_tidak_hadir INT NOT NULL,
  daftar_tidak_hadir TEXT NOT NULL,
  status_keterlaksanaan VARCHAR(150) NOT NULL,
  catatan_khusus TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_jurnal_user_tanggal (user_id, tanggal),
  CONSTRAINT fk_jurnal_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 3. DATA SISWA
-- =====================================================================
CREATE TABLE IF NOT EXISTS siswa (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kelas VARCHAR(50) NOT NULL,
  nis VARCHAR(40) NOT NULL DEFAULT '-',
  nama VARCHAR(150) NOT NULL,
  jk ENUM('L', 'P') NOT NULL DEFAULT 'L',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_siswa_kelas (kelas)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 4. JADWAL MENGAJAR
-- =====================================================================
CREATE TABLE IF NOT EXISTS jadwal_mengajar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  guru_nama VARCHAR(150) NOT NULL,
  hari VARCHAR(30) NOT NULL,
  jam_ke VARCHAR(60) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  keterangan VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 5. PRESENSI SISWA PER PERTEMUAN
-- =====================================================================
CREATE TABLE IF NOT EXISTS presensi_siswa (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  username VARCHAR(64) NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  tanggal DATE NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  jam_ke VARCHAR(60) NOT NULL,
  total INT NOT NULL,
  hadir INT NOT NULL,
  sakit INT NOT NULL,
  izin INT NOT NULL,
  alpa INT NOT NULL,
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_presensi_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS detail_presensi_siswa (
  id INT AUTO_INCREMENT PRIMARY KEY,
  presensi_id INT NOT NULL,
  user_id INT NOT NULL,
  tanggal DATE NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  jam_ke VARCHAR(60) NOT NULL,
  nis VARCHAR(40) NOT NULL,
  nama_siswa VARCHAR(150) NOT NULL,
  status ENUM('H', 'S', 'I', 'A') NOT NULL DEFAULT 'H',
  catatan VARCHAR(255) NOT NULL DEFAULT '',
  CONSTRAINT fk_detail_presensi FOREIGN KEY (presensi_id) REFERENCES presensi_siswa(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 6. BAHAN AJAR & LKPD
-- =====================================================================
CREATE TABLE IF NOT EXISTS bahan_ajar (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  judul VARCHAR(200) NOT NULL,
  jenis VARCHAR(100) NOT NULL,
  tautan VARCHAR(512) NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bahan_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lkpd_guru (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  judul VARCHAR(200) NOT NULL,
  jenis VARCHAR(100) NOT NULL,
  tautan VARCHAR(512) NOT NULL DEFAULT '',
  deskripsi TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lkpd_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 7. PERENCANAAN & PENILAIAN
-- =====================================================================
CREATE TABLE IF NOT EXISTS perencanaan_pembelajaran (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  jenis VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  semester VARCHAR(30) NOT NULL,
  tahun VARCHAR(30) NOT NULL,
  tautan VARCHAR(512) NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_perencanaan_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS penilaian_asesmen (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  mapel VARCHAR(120) NOT NULL,
  jenis VARCHAR(120) NOT NULL,
  kelas VARCHAR(50) NOT NULL,
  semester VARCHAR(30) NOT NULL,
  tahun VARCHAR(30) NOT NULL,
  tautan VARCHAR(512) NOT NULL DEFAULT '',
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_penilaian_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 8. KALENDER PENDIDIKAN & RINCIAN PEKAN EFEKTIF
-- =====================================================================
CREATE TABLE IF NOT EXISTS kalender_pendidikan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tanggal_mulai DATE NOT NULL,
  tanggal_selesai DATE NOT NULL,
  judul VARCHAR(200) NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kalender_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rincian_pekan_efektif (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tahun_pelajaran VARCHAR(30) NOT NULL,
  semester ENUM('Ganjil', 'Genap') NOT NULL,
  bulan VARCHAR(30) NOT NULL,
  jumlah_pekan INT NOT NULL,
  pekan_tidak_efektif INT NOT NULL,
  pekan_efektif INT NOT NULL,
  keterangan TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rpe_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- 9. CHECKLIST SUPERVISI (ADMIN)
-- =====================================================================
CREATE TABLE IF NOT EXISTS checklist_supervisi (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username_guru VARCHAR(64) NOT NULL,
  nama_guru VARCHAR(150) NOT NULL,
  kategori VARCHAR(100) NOT NULL,
  nama_dokumen VARCHAR(200) NOT NULL,
  status ENUM('Lengkap', 'Perlu Revisi', 'Belum Ada') NOT NULL DEFAULT 'Lengkap',
  catatan_operator TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- DATA AWAL (seed) - sama seperti initDb() di aplikasi
-- Password: gurutik/tik12345, guru2/guru12345, admin/admin123
-- =====================================================================
INSERT INTO users (username, password_hash, nama, mapel, role, jabatan, status)
SELECT * FROM (
  SELECT 'gurutik' AS username,
         '22cd1cf0040ac2c20b1c8541ee2550c0:e966fd5926d5bdf5385cc689334fbc9cdaa15fb0481fd339735573dc319a1bc5ea7cec739552d347d3feb4419d1026496b725dc1256233a372f9de3db7c3091a' AS password_hash,
         'Guru TIK (Edit Nama)' AS nama,
         'Informatika' AS mapel,
         'guru' AS role,
         'Guru Mata Pelajaran' AS jabatan,
         'Aktif' AS status
  UNION ALL
  SELECT 'guru2',
         '682fcfe4bdef4633cfa4cbe005960f21:0f63665a99be68c776a64e3a9acb0497e981d50d376a4830460da531ffce80fdae0bb42a2e883bb44e46443ec8e0ad7b5749723c024536c717fd1e590b075e6f',
         'Guru 2 (Edit Nama)',
         'Matematika',
         'guru',
         'Guru Mata Pelajaran',
         'Aktif'
  UNION ALL
  SELECT 'admin',
         'd72093443c7baa62cbca639643e04253:208d8a7063561fc52244fab420d92758e739a7ce7648d8fd148add30bf29e630fedec1073bd33274a191926a8a2925d5f892b462e4a87eabc4ffbae04d7d3957',
         'Operator Madrasah',
         'Semua Mapel',
         'admin',
         'Admin / Tim Supervisi',
         'Aktif'
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = seed.username);

INSERT INTO siswa (kelas, nis, nama, jk)
SELECT * FROM (
  SELECT 'VII-A' AS kelas, '2026001' AS nis, 'Ahmad Fauzi' AS nama, 'L' AS jk
  UNION ALL SELECT 'VII-A', '2026002', 'Aisyah Putri', 'P'
  UNION ALL SELECT 'VII-A', '2026003', 'Budi Pratama', 'L'
  UNION ALL SELECT 'VII-A', '2026004', 'Citra Lestari', 'P'
  UNION ALL SELECT 'VII-A', '2026005', 'Muhammad Rizky', 'L'
  UNION ALL SELECT 'VII-A', '2026006', 'Siti Aminah', 'P'
  UNION ALL SELECT 'VII-B', '2026007', 'Dina Rahmawati', 'P'
  UNION ALL SELECT 'VII-B', '2026008', 'Fajar Nugroho', 'L'
  UNION ALL SELECT 'VII-B', '2026009', 'Nabila Zahra', 'P'
  UNION ALL SELECT 'VII-B', '2026010', 'Rafi Akbar', 'L'
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM siswa WHERE nis = seed.nis);

INSERT INTO jadwal_mengajar (guru_nama, hari, jam_ke, kelas, mapel, keterangan)
SELECT * FROM (
  SELECT 'Guru TIK (Edit Nama)' AS guru_nama, 'Senin' AS hari,
         'Jam ke-1, Jam ke-2' AS jam_ke, 'VII-A' AS kelas,
         'Informatika' AS mapel, 'Lab Komputer' AS keterangan
  UNION ALL
  SELECT 'Guru 2 (Edit Nama)', 'Selasa', 'Jam ke-3, Jam ke-4', 'VIII-A', 'Matematika', 'Ruang Kelas VIII-A'
) AS seed
WHERE NOT EXISTS (
  SELECT 1 FROM jadwal_mengajar j
  WHERE j.guru_nama = seed.guru_nama AND j.hari = seed.hari AND j.kelas = seed.kelas
);
