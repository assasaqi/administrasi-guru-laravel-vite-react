<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PDO;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Pembuat, pemulih, dan pengelola file backup SAPG.
 *
 * Dua jenis backup:
 * - `admin` : seluruh data yang dikelola akun admin (profil madrasah, akun
 *             pengguna, data guru, siswa & riwayatnya, kelas, mapel, jam
 *             belajar, kalender pendidikan, jadwal mengajar, checklist
 *             supervisi) beserta foto profil pada `uploads/foto/`.
 * - `guru`  : seluruh data yang dikelola akun guru (RPE, program tahunan &
 *             semester, perangkat, perencanaan, jurnal, presensi, bahan ajar,
 *             LKPD, penilaian, catatan wali kelas) beserta dokumen unggahan
 *             pada `uploads/dokumen/`.
 *
 * Format file: arsip ZIP berisi `database.sql`, `manifest.json`, dan berkas
 * unggahan pada folder `uploads/`. Logo lembaga selalu dikecualikan.
 */
final class BackupManager
{
    public const DIRECTORY = 'backups';

    /** Tabel data akun admin (scope `admin`). */
    private const ADMIN_TABLES = [
        'lembaga_profil',
        'lembaga_kelas',
        'lembaga_mapel',
        'jam_belajar',
        'users',
        'data_guru',
        'siswa',
        'siswa_riwayat',
        'kalender_pendidikan',
        'jadwal_mengajar',
        'checklist_supervisi',
    ];

    /** Tabel data akun guru (scope `guru`). */
    private const GURU_TABLES = [
        'rpe_pengaturan',
        'rincian_pekan_efektif',
        'program_pembelajaran',
        'program_pembelajaran_item',
        'perangkat_dokumen',
        'perencanaan_pembelajaran',
        'jurnal_kbm',
        'presensi_siswa',
        'detail_presensi_siswa',
        'bahan_ajar',
        'lkpd_guru',
        'penilaian_asesmen',
        'penilaian_nilai',
        'penilaian_nilai_item',
        'catatan_wali_kelas',
    ];

    /** Tabel sementara yang tidak perlu ikut dibackup/dipulihkan. */
    private const EPHEMERAL_TABLES = [
        'sessions',
        'cache',
        'cache_locks',
        'jobs',
        'job_batches',
        'failed_jobs',
        'laravel_sessions',
    ];

    private const NAME_PATTERN = '/^SAPGBackup_(Admin|Guru|All|DB|Semua|Auto)_\d{8}_\d{6}_[a-f0-9]{8}\.zip$/';

    /** Format manifest yang menyertakan pemisahan berkas unggahan per scope. */
    private const MANIFEST_VERSION = 2;

    private const MAX_SQL_BYTES = 268435456; // 256 MB

    /**
     * @return list<array{name: string, size: int, modifiedAt: string, type: string, scope: string}>
     */
    public function list(): array
    {
        $dir = $this->directory();

        if (! is_dir($dir)) {
            return [];
        }

        $entries = [];
        foreach (scandir($dir) ?: [] as $file) {
            if (! $this->isValidName($file)) {
                continue;
            }
            $path = $dir.DIRECTORY_SEPARATOR.$file;
            if (! is_file($path)) {
                continue;
            }
            $entries[] = $this->describe($file, $path);
        }

        usort(
            $entries,
            fn (array $a, array $b) => strcmp($b['modifiedAt'], $a['modifiedAt']) ?: strcmp($b['name'], $a['name']),
        );

        return $entries;
    }

    public function isValidName(string $filename): bool
    {
        return preg_match(self::NAME_PATTERN, $filename) === 1;
    }

    public function path(string $filename): string
    {
        if (! $this->isValidName($filename)) {
            throw new RuntimeException('Nama file backup tidak valid.');
        }

        return $this->directory().DIRECTORY_SEPARATOR.$filename;
    }

    /**
     * @return array{name: string, size: int, modifiedAt: string, type: string, scope: string}
     */
    public function create(string $scope, ?User $user = null, bool $auto = false): array
    {
        $scope = match ($scope) {
            'all' => 'all',
            'guru', 'semua' => 'guru',
            default => 'admin',
        };
        $label = $auto || $scope === 'all' ? 'Auto' : ($scope === 'guru' ? 'Guru' : 'Admin');

        $filename = sprintf(
            'SAPGBackup_%s_%s_%s.zip',
            $label,
            now()->format('Ymd_His'),
            bin2hex(random_bytes(4)),
        );
        $zipPath = $this->path($filename);
        $tmpSql = tempnam(sys_get_temp_dir(), 'sapg-sql-');

        if ($tmpSql === false) {
            throw new RuntimeException('Tidak dapat membuat file sementara untuk backup.');
        }

        try {
            $handle = fopen($tmpSql, 'wb');
            if ($handle === false) {
                throw new RuntimeException('Tidak dapat menulis file sementara backup.');
            }

            $pdo = DB::connection()->getPdo();
            $tables = $this->scopeTables($scope, $pdo, (string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME));
            $tableCount = $this->writeDump($handle, $tables);
            fclose($handle);

            $zip = new ZipArchive();
            if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('Tidak dapat membuat arsip backup.');
            }

            $zip->addFile($tmpSql, 'database.sql');

            $fileCount = $this->addUploadsToZip($zip, $scope);

            $manifest = [
                'app' => 'SAPG',
                'formatVersion' => self::MANIFEST_VERSION,
                'scope' => $scope,
                'createdAt' => now()->toDateTimeString(),
                'createdBy' => $user ? ['id' => (int) $user->id, 'nama' => (string) $user->nama] : null,
                'tables' => $tableCount,
                'tableNames' => $tables,
                'auto' => $auto,
                'files' => $fileCount,
            ];

            $zip->addFromString(
                'manifest.json',
                (string) json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            );

            if (! $zip->close()) {
                @unlink($zipPath);
                throw new RuntimeException('Gagal menyelesaikan arsip backup.');
            }
        } catch (Throwable $e) {
            @unlink($tmpSql);
            if (is_file($zipPath)) {
                @unlink($zipPath);
            }
            throw $e;
        }

        @unlink($tmpSql);

        return $this->describe($filename, $zipPath);
    }

    /**
     * Pulihkan database (dan berkas unggahan bila backup "semua") dari arsip
     * ZIP buatan aplikasi atau berkas SQL biasa.
     *
     * @return array{safetyBackup: string, scope: string, restoredUploads: int, tables: int}
     */
    public function restore(string $sourcePath, string $extension, ?User $user = null): array
    {
        $extension = strtolower($extension);

        if (! is_file($sourcePath) || filesize($sourcePath) === 0) {
            throw new RuntimeException('File backup kosong atau tidak dapat dibaca.');
        }

        $sqlTemp = null;
        $sqlPath = $sourcePath;
        $scope = 'admin';
        $manifestVersion = 1;
        $manifestScope = '';
        $manifestFound = false;
        $uploadEntries = [];
        $zip = null;
        $zipOpen = false;

        try {
            if ($extension === 'zip') {
                $zip = new ZipArchive();
                if ($zip->open($sourcePath) !== true) {
                    throw new RuntimeException('Arsip backup tidak valid atau rusak.');
                }
                $zipOpen = true;

                $manifestRaw = $zip->getFromName('manifest.json');
                if (is_string($manifestRaw)) {
                    $manifest = json_decode($manifestRaw, true);
                    if (is_array($manifest)) {
                        $manifestFound = true;
                        $manifestVersion = (int) ($manifest['formatVersion'] ?? 1);
                        $manifestScope = (string) ($manifest['scope'] ?? 'db');
                        $scope = match ($manifestScope) {
                            'all' => 'all',
                            'guru', 'semua' => 'guru',
                            default => 'admin',
                        };
                    }
                }

                $sqlTemp = tempnam(sys_get_temp_dir(), 'sapg-restore-');
                if ($sqlTemp === false) {
                    throw new RuntimeException('Tidak dapat membuat file sementara untuk restore.');
                }

                $in = $zip->getStream('database.sql');
                if ($in === false) {
                    throw new RuntimeException('Arsip backup tidak berisi database.sql.');
                }

                $out = fopen($sqlTemp, 'wb');
                if ($out === false) {
                    fclose($in);
                    throw new RuntimeException('Tidak dapat menulis file sementara restore.');
                }

                $written = stream_copy_to_stream($in, $out, self::MAX_SQL_BYTES + 1);
                fclose($in);
                fclose($out);

                if ($written === false || $written === 0) {
                    throw new RuntimeException('Isi database pada arsip backup kosong atau tidak dapat dibaca.');
                }
                if ($written > self::MAX_SQL_BYTES) {
                    throw new RuntimeException('Ukuran database di dalam arsip backup melebihi batas yang diizinkan.');
                }

                $sqlPath = $sqlTemp;

                for ($i = 0; $i < $zip->numFiles; $i++) {
                    $name = (string) $zip->getNameIndex($i);
                    if ($this->isValidUploadEntry($name)) {
                        $uploadEntries[] = $name;
                    }
                }
            } elseif ($extension === 'sql') {
                if (filesize($sourcePath) > self::MAX_SQL_BYTES) {
                    throw new RuntimeException('Ukuran file SQL melebihi batas yang diizinkan.');
                }
            } else {
                throw new RuntimeException('Format file backup harus .zip atau .sql.');
            }

            // Cadangkan seluruh data terkelola sebelum menimpa apa pun agar
            // rollback tetap utuh untuk semua jenis backup (termasuk file lama).
            $safety = $this->create('all', $user, true);

            try {
                $tables = $this->applySql($sqlPath);
            } catch (Throwable $e) {
                // Pulihkan kembali kondisi semula memakai cadangan otomatis.
                try {
                    $this->restoreSqlFromZip($safety['name']);
                } catch (Throwable) {
                    // Biarkan pesan error asli yang dilaporkan.
                }
                throw new RuntimeException('Restore gagal, database dikembalikan ke kondisi sebelumnya: '.$e->getMessage(), 0, $e);
            }

            $restoredUploads = 0;
            if ($zip instanceof ZipArchive && $manifestVersion >= self::MANIFEST_VERSION) {
                // Format baru: tiap scope hanya memulihkan folder unggahan
                // miliknya sehingga data admin & guru tidak saling menimpa.
                $uploadFolders = match ($scope) {
                    'all' => ['foto', 'dokumen'],
                    'guru' => ['dokumen'],
                    default => ['foto'],
                };
                $restoredUploads = $this->extractUploads($zip, $uploadEntries, $uploadFolders, true);
            } elseif ($zip instanceof ZipArchive && $manifestFound && $manifestScope === 'semua') {
                // Arsip lama scope "semua" (sebelum pemisahan admin/guru)
                // memuat unggahan foto & dokumen; pertahankan perilaku lamanya.
                $restoredUploads = $this->extractUploads($zip, $uploadEntries, ['foto', 'dokumen'], true);
            }

            return [
                'safetyBackup' => $safety['name'],
                'scope' => $scope,
                'restoredUploads' => $restoredUploads,
                'tables' => $tables,
            ];
        } finally {
            if ($zip instanceof ZipArchive && $zipOpen) {
                $zip->close();
            }
            if ($sqlTemp !== null && is_file($sqlTemp)) {
                @unlink($sqlTemp);
            }
        }
    }

    public function delete(string $filename): bool
    {
        $path = $this->path($filename);
        if (! is_file($path)) {
            return false;
        }

        return @unlink($path);
    }

    /**
     * @return array{name: string, size: int, modifiedAt: string, type: string, scope: string}
     */
    private function describe(string $filename, string $path): array
    {
        $type = 'admin';
        $scope = 'admin';

        if (str_starts_with($filename, 'SAPGBackup_Guru_') || str_starts_with($filename, 'SAPGBackup_Semua_')) {
            $type = 'guru';
            $scope = 'guru';
        } elseif (str_starts_with($filename, 'SAPGBackup_Auto_')) {
            $type = 'auto';
            $scope = 'all';
        }

        return [
            'name' => $filename,
            'size' => (int) filesize($path),
            'modifiedAt' => date('Y-m-d H:i:s', (int) filemtime($path)),
            'type' => $type,
            'scope' => $scope,
        ];
    }

    private function restoreSqlFromZip(string $filename): void
    {
        $zipPath = $this->path($filename);
        $zip = new ZipArchive();
        if ($zip->open($zipPath) !== true) {
            throw new RuntimeException('Cadangan otomatis tidak dapat dibuka.');
        }

        $in = $zip->getStream('database.sql');
        if ($in === false) {
            $zip->close();
            throw new RuntimeException('Cadangan otomatis tidak berisi database.sql.');
        }

        $tmp = tempnam(sys_get_temp_dir(), 'sapg-rollback-');
        $out = $tmp !== false ? fopen($tmp, 'wb') : false;
        if ($tmp === false || $out === false) {
            fclose($in);
            $zip->close();
            throw new RuntimeException('Tidak dapat menyiapkan rollback.');
        }

        stream_copy_to_stream($in, $out);
        fclose($in);
        fclose($out);
        $zip->close();

        try {
            $this->applySql($tmp);
        } finally {
            @unlink($tmp);
        }
    }

    private function directory(): string
    {
        $dir = Storage::disk('local')->path(self::DIRECTORY);
        if (! is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        return $dir;
    }

    /**
     * Daftar tabel yang termasuk dalam cakupan backup dan tersedia di database.
     *
     * @return list<string>
     */
    private function scopeTables(string $scope, PDO $pdo, string $driver): array
    {
        $available = array_flip(array_map('strtolower', $this->tableNames($pdo, $driver)));
        $wanted = match ($scope) {
            'all' => array_values(array_unique([...self::ADMIN_TABLES, ...self::GURU_TABLES])),
            'guru' => self::GURU_TABLES,
            default => self::ADMIN_TABLES,
        };

        return array_values(array_filter(
            $wanted,
            fn (string $table) => isset($available[strtolower($table)]),
        ));
    }

    /**
     * Tulis dump SQL untuk tabel-tabel tertentu ke file handle dan kembalikan
     * jumlah tabel yang ditulis.
     *
     * @param  resource  $handle
     * @param  list<string>  $tables
     */
    private function writeDump($handle, array $tables): int
    {
        $pdo = DB::connection()->getPdo();
        $driver = (string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $isSqlite = $driver === 'sqlite';

        fwrite($handle, "-- Backup database SAPG\n");
        fwrite($handle, '-- Dibuat: '.now()->toDateTimeString()."\n\n");

        if ($isSqlite) {
            fwrite($handle, "PRAGMA foreign_keys=OFF;\n\n");
        } else {
            fwrite($handle, "SET FOREIGN_KEY_CHECKS=0;\n");
            fwrite($handle, "SET NAMES utf8mb4;\n\n");
        }

        foreach ($tables as $table) {
            $quoted = $this->quoteIdentifier($table);
            fwrite($handle, "DROP TABLE IF EXISTS {$quoted};\n");
            fwrite($handle, rtrim($this->createTableSql($pdo, $driver, $table), ";\n\r\t ").";\n");

            $columns = [];
            $columnRows = $pdo->query('SELECT * FROM '.$quoted.' LIMIT 1');
            if ($columnRows !== false) {
                $first = $columnRows->fetch(PDO::FETCH_ASSOC);
                // Kolom diambil dari metadata agar tabel kosong tetap memiliki daftar kolom.
                $columnStmt = $driver === 'sqlite'
                    ? $pdo->query('PRAGMA table_info('.$quoted.')')
                    : $pdo->query('SHOW COLUMNS FROM '.$quoted);
                if ($columnStmt !== false) {
                    while ($col = $columnStmt->fetch(PDO::FETCH_ASSOC)) {
                        $columns[] = (string) ($col['name'] ?? $col['Field'] ?? '');
                    }
                }
                $columnRows->closeCursor();
                unset($first);
            }

            $columns = array_values(array_filter($columns, fn (string $c) => $c !== ''));
            if ($columns === []) {
                continue;
            }

            $columnList = implode(', ', array_map(fn (string $c) => $this->quoteIdentifier($c), $columns));
            $rows = $pdo->query('SELECT * FROM '.$quoted);
            if ($rows === false) {
                continue;
            }

            $batch = [];
            $flush = function () use (&$batch, $handle, $quoted, $columnList, $pdo): void {
                if ($batch === []) {
                    return;
                }
                $values = [];
                foreach ($batch as $row) {
                    $cells = [];
                    foreach ($row as $value) {
                        $cells[] = $value === null ? 'NULL' : $pdo->quote((string) $value);
                    }
                    $values[] = '('.implode(', ', $cells).')';
                }
                fwrite($handle, "INSERT INTO {$quoted} ({$columnList}) VALUES\n".implode(",\n", $values).";\n");
                $batch = [];
            };

            while ($row = $rows->fetch(PDO::FETCH_ASSOC)) {
                $batch[] = array_values($row);
                if (count($batch) >= 100) {
                    $flush();
                }
            }
            $flush();
            $rows->closeCursor();
            fwrite($handle, "\n");
        }

        if ($isSqlite) {
            // Indeks & trigger SQLite tersimpan terpisah dari CREATE TABLE.
            $tableSet = array_flip($tables);
            $extras = $pdo->query(
                "SELECT tbl_name, sql FROM sqlite_master WHERE type IN ('index', 'trigger') AND sql IS NOT NULL ORDER BY CASE type WHEN 'index' THEN 0 ELSE 1 END, name",
            );
            if ($extras !== false) {
                foreach ($extras->fetchAll(PDO::FETCH_ASSOC) as $extra) {
                    if (! isset($tableSet[(string) $extra['tbl_name']])) {
                        continue;
                    }
                    $extraSql = trim((string) $extra['sql']);
                    if ($extraSql !== '') {
                        fwrite($handle, rtrim($extraSql, "; \n\r\t").";\n");
                    }
                }
            }
            fwrite($handle, "\nPRAGMA foreign_keys=ON;\n");
        } else {
            fwrite($handle, "SET FOREIGN_KEY_CHECKS=1;\n");
        }

        return count($tables);
    }

    /**
     * @return list<string>
     */
    private function tableNames(PDO $pdo, string $driver): array
    {
        if ($driver === 'sqlite') {
            $rows = $pdo->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN);
        } else {
            $rows = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
            $rows = array_map(fn (array $row) => (string) $row[0], $rows);
        }

        $excluded = array_map('strtolower', self::EPHEMERAL_TABLES);

        return array_values(array_filter(
            array_map('strval', $rows),
            fn (string $name) => ! in_array(strtolower($name), $excluded, true),
        ));
    }

    private function createTableSql(PDO $pdo, string $driver, string $table): string
    {
        if ($driver === 'sqlite') {
            $stmt = $pdo->prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?");
            $stmt->execute([$table]);
            $sql = (string) ($stmt->fetchColumn() ?: '');
            if ($sql === '') {
                throw new RuntimeException("Struktur tabel {$table} tidak ditemukan.");
            }

            return $sql;
        }

        $row = $pdo->query('SHOW CREATE TABLE '.$this->quoteIdentifier($table))->fetch(PDO::FETCH_NUM);
        $sql = (string) ($row[1] ?? '');
        if ($sql === '') {
            throw new RuntimeException("Struktur tabel {$table} tidak ditemukan.");
        }

        return $sql;
    }

    private function quoteIdentifier(string $name): string
    {
        return '`'.str_replace('`', '``', $name).'`';
    }

    /**
     * Path relatif logo madrasah pada penyimpanan lokal (mis. uploads/foto/xxx.png).
     * Logo lembaga bukan bagian dari data backup sehingga tidak boleh ikut
     * tersimpan ke arsip maupun terhapus saat restore.
     */
    private function lembagaLogoUploadPath(): ?string
    {
        try {
            $logo = trim((string) (DB::table('lembaga_profil')->where('id', 1)->value('logo_url') ?? ''));
        } catch (Throwable) {
            return null;
        }

        if ($logo === '' || (! str_starts_with($logo, '/') && ! str_starts_with($logo, 'uploads/'))) {
            return null;
        }

        $path = (string) (parse_url($logo, PHP_URL_PATH) ?: $logo);
        if (preg_match('#^/+(?:api/)?(uploads/(?:foto|dokumen)/[^/]+)$#', '/'.ltrim($path, '/'), $match) === 1) {
            return $match[1];
        }

        return null;
    }

    private function isLembagaLogoUpload(string $relativePath): bool
    {
        $logo = $this->lembagaLogoUploadPath();

        return $logo !== null && strcasecmp(str_replace('\\', '/', $relativePath), $logo) === 0;
    }

    private function addUploadsToZip(ZipArchive $zip, string $scope = 'all'): int
    {
        $disk = Storage::disk('local');
        $count = 0;
        $folders = match ($scope) {
            'all' => ['foto', 'dokumen'],
            'guru' => ['dokumen'],
            default => ['foto'],
        };

        foreach ($folders as $folder) {
            $dir = 'uploads/'.$folder;
            if (! $disk->exists($dir)) {
                continue;
            }

            $files = $disk->allFiles($dir);
            sort($files);
            foreach ($files as $relative) {
                if (! $this->isValidUploadPath($relative) || $this->isLembagaLogoUpload($relative)) {
                    continue;
                }
                $absolute = $disk->path($relative);
                if (is_file($absolute) && $zip->addFile($absolute, $relative)) {
                    $count++;
                }
            }
        }

        return $count;
    }

    private function isValidUploadPath(string $path): bool
    {
        return preg_match('#^uploads/(?:foto|dokumen)/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|pdf|doc|docx|ppt|pptx|xls|xlsx)$#i', $path) === 1;
    }

    private function isValidUploadEntry(string $name): bool
    {
        return $this->isValidUploadPath($name) && ! str_contains($name, '..');
    }

    /**
     * @param  list<string>|null  $folders  subfolder unggahan yang dipulihkan
     */
    private function extractUploads(
        ZipArchive $zip,
        array $entries,
        ?array $folders = null,
        bool $prune = false,
    ): int {
        $disk = Storage::disk('local');
        $restored = 0;
        $folders = $folders ?? ['foto', 'dokumen'];
        $allowed = array_flip($folders);

        $belongsToScope = function (string $path) use ($allowed): bool {
            return preg_match('#^uploads/(foto|dokumen)/#', $path, $match) === 1
                && isset($allowed[$match[1]]);
        };

        if ($prune) {
            // Kondisi setelah restore harus sama dengan saat backup dibuat:
            // berkas pada folder scope yang tidak ada di arsip dihapus, tanpa
            // menyentuh folder scope lain maupun logo lembaga.
            $expected = array_flip($entries);
            foreach ($folders as $folder) {
                $dir = 'uploads/'.$folder;
                if (! $disk->exists($dir)) {
                    continue;
                }
                foreach ($disk->allFiles($dir) as $existing) {
                    if (! isset($expected[$existing])
                        && $belongsToScope($existing)
                        && ! $this->isLembagaLogoUpload($existing)) {
                        $disk->delete($existing);
                    }
                }
            }
        }

        foreach ($entries as $entry) {
            if (! $this->isValidUploadEntry($entry)
                || ! $belongsToScope($entry)
                || $this->isLembagaLogoUpload($entry)) {
                continue;
            }
            $in = $zip->getStream($entry);
            if ($in === false) {
                continue;
            }
            $relative = substr($entry, strlen('uploads/'));
            $targetDir = dirname($relative);
            if ($targetDir !== '.' && $targetDir !== '') {
                $disk->makeDirectory('uploads/'.$targetDir);
            }
            $target = $disk->path($entry);
            $out = @fopen($target, 'wb');
            if ($out === false) {
                fclose($in);
                continue;
            }
            stream_copy_to_stream($in, $out);
            fclose($out);
            fclose($in);
            $restored++;
        }

        return $restored;
    }

    /**
     * Jalankan seluruh pernyataan SQL pada file terhadap koneksi aktif.
     */
    private function applySql(string $sqlPath): int
    {
        $sql = file_get_contents($sqlPath);
        if ($sql === false) {
            throw new RuntimeException('File SQL backup tidak dapat dibaca.');
        }

        $pdo = DB::connection()->getPdo();
        $driver = (string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $isSqlite = $driver === 'sqlite';

        if ($isSqlite) {
            $pdo->exec('PRAGMA foreign_keys = OFF');
        }

        $executed = 0;
        try {
            foreach ($this->splitStatements($sql) as $statement) {
                $pdo->exec($statement);
                $executed++;
            }
        } finally {
            if ($isSqlite) {
                $pdo->exec('PRAGMA foreign_keys = ON');
            }
        }

        return $executed;
    }

    /**
     * Pisahkan dump SQL menjadi pernyataan-pernyataan tunggal tanpa memotong
     * titik koma yang berada di dalam string / komentar.
     *
     * @return list<string>
     */
    private function splitStatements(string $sql): array
    {
        $statements = [];
        $buffer = '';
        $length = strlen($sql);
        $inSingle = false;
        $inDouble = false;
        $inBacktick = false;
        $inLineComment = false;
        $inBlockComment = false;

        for ($i = 0; $i < $length; $i++) {
            $ch = $sql[$i];
            $next = $i + 1 < $length ? $sql[$i + 1] : '';

            if ($inLineComment) {
                if ($ch === "\n") {
                    $inLineComment = false;
                }
                continue;
            }

            if ($inBlockComment) {
                if ($ch === '*' && $next === '/') {
                    $inBlockComment = false;
                    $i++;
                }
                continue;
            }

            if ($inSingle) {
                $buffer .= $ch;
                if ($ch === '\\') {
                    if ($next !== '') {
                        $buffer .= $next;
                        $i++;
                    }
                } elseif ($ch === "'") {
                    if ($next === "'") {
                        $buffer .= $next;
                        $i++;
                    } else {
                        $inSingle = false;
                    }
                }
                continue;
            }

            if ($inDouble) {
                $buffer .= $ch;
                if ($ch === '\\') {
                    if ($next !== '') {
                        $buffer .= $next;
                        $i++;
                    }
                } elseif ($ch === '"') {
                    if ($next === '"') {
                        $buffer .= $next;
                        $i++;
                    } else {
                        $inDouble = false;
                    }
                }
                continue;
            }

            if ($inBacktick) {
                $buffer .= $ch;
                if ($ch === '`') {
                    if ($next === '`') {
                        $buffer .= $next;
                        $i++;
                    } else {
                        $inBacktick = false;
                    }
                }
                continue;
            }

            if ($ch === '-' && $next === '-') {
                $inLineComment = true;
                $i++;
                continue;
            }
            if ($ch === '#') {
                $inLineComment = true;
                continue;
            }
            if ($ch === '/' && $next === '*') {
                $inBlockComment = true;
                $i++;
                continue;
            }
            if ($ch === "'") {
                $inSingle = true;
                $buffer .= $ch;
                continue;
            }
            if ($ch === '"') {
                $inDouble = true;
                $buffer .= $ch;
                continue;
            }
            if ($ch === '`') {
                $inBacktick = true;
                $buffer .= $ch;
                continue;
            }
            if ($ch === ';') {
                $statement = trim($buffer);
                $buffer = '';
                if ($statement !== '') {
                    $statements[] = $statement;
                }
                continue;
            }

            $buffer .= $ch;
        }

        $tail = trim($buffer);
        if ($tail !== '') {
            $statements[] = $tail;
        }

        return $statements;
    }
}
