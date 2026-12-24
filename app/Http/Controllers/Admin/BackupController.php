<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\BackupManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class BackupController extends Controller
{
    private const CHUNK_DIRECTORY = 'backup-uploads';

    private const MAX_RESTORE_BYTES = 256 * 1024 * 1024;

    public function __construct(private readonly BackupManager $backups) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'items' => $this->backups->list(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'scope' => ['sometimes', 'required', 'in:admin,guru,db,semua'],
        ], [
            'scope.in' => 'Jenis backup tidak valid.',
        ]);

        $rawScope = (string) ($data['scope'] ?? 'admin');
        $scope = in_array($rawScope, ['guru', 'semua'], true) ? 'guru' : 'admin';

        set_time_limit(0);

        try {
            $item = $this->backups->create($scope, $request->user());
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'message' => 'Gagal membuat backup. '.($e instanceof RuntimeException ? $e->getMessage() : 'Periksa izin folder penyimpanan lalu coba lagi.'),
            ], 500);
        }

        return response()->json([
            'ok' => true,
            'message' => $scope === 'guru'
                ? 'Backup DB Guru berhasil dibuat.'
                : 'Backup DB Admin berhasil dibuat.',
            'item' => $item,
        ], 201);
    }

    public function restore(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['nullable', 'file', 'max:262144'],
            'filename' => ['nullable', 'string', 'max:255'],
        ], [
            'file.max' => 'Ukuran file backup maksimal 256 MB.',
            'file.uploaded' => 'File backup gagal diunggah. Pastikan ukurannya tidak melebihi batas server.',
        ]);

        $file = $request->file('file');
        $filename = trim((string) $request->input('filename', ''));

        if (! $file && $filename === '') {
            return response()->json([
                'ok' => false,
                'message' => 'Pilih file backup atau nama backup yang akan dipulihkan.',
            ], 422);
        }

        set_time_limit(0);

        try {
            if ($file) {
                $extension = strtolower((string) $file->getClientOriginalExtension());
                if (! in_array($extension, ['zip', 'sql'], true)) {
                    return response()->json([
                        'ok' => false,
                        'message' => 'Format file backup harus .zip atau .sql.',
                    ], 422);
                }

                $result = $this->backups->restore((string) $file->getRealPath(), $extension, $request->user());
            } else {
                if (! $this->backups->isValidName($filename)) {
                    return response()->json([
                        'ok' => false,
                        'message' => 'Nama file backup tidak valid.',
                    ], 422);
                }

                $paths = array_filter([
                    Storage::disk('local')->path(BackupManager::DIRECTORY.'/'.$filename),
                ], fn (string $path) => is_file($path));

                if ($paths === []) {
                    return response()->json([
                        'ok' => false,
                        'message' => 'File backup tidak ditemukan.',
                    ], 404);
                }

                $result = $this->backups->restore((string) reset($paths), 'zip', $request->user());
            }
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'message' => $e instanceof RuntimeException
                    ? $e->getMessage()
                    : 'Restore gagal. Database tidak dapat dipulihkan dari file tersebut.',
            ], 422);
        }

        return $this->restoreSuccess($result);
    }

    /**
     * Terima satu bagian (chunk) file backup agar restore file besar tetap
     * berjalan meskipun upload_max_filesize / post_max_size server kecil.
     */
    public function restoreChunk(Request $request): JsonResponse
    {
        $data = $request->validate([
            'uploadId' => ['required', 'string', 'regex:/^[a-f0-9]{32}$/'],
            'chunkIndex' => ['required', 'integer', 'min:0', 'max:4095'],
            'totalChunks' => ['required', 'integer', 'min:1', 'max:4096'],
            'filename' => ['required', 'string', 'max:255'],
            'chunk' => ['required', 'file', 'max:1024'],
        ], [
            'uploadId.*' => 'Sesi unggah backup tidak valid.',
            'chunkIndex.*' => 'Bagian file backup tidak valid.',
            'totalChunks.*' => 'Jumlah bagian file backup tidak valid.',
            'filename.*' => 'Nama file backup tidak valid.',
            'chunk.required' => 'Bagian file backup tidak ditemukan.',
            'chunk.uploaded' => 'Bagian file backup gagal diunggah karena melebihi batas server.',
            'chunk.max' => 'Bagian file backup terlalu besar.',
        ]);

        $extension = strtolower(pathinfo((string) $data['filename'], PATHINFO_EXTENSION));
        if (! in_array($extension, ['zip', 'sql'], true)) {
            return response()->json([
                'ok' => false,
                'message' => 'Format file backup harus .zip atau .sql.',
            ], 422);
        }

        $index = (int) $data['chunkIndex'];
        $total = (int) $data['totalChunks'];
        if ($index >= $total) {
            return response()->json([
                'ok' => false,
                'message' => 'Bagian file backup tidak valid.',
            ], 422);
        }

        $uploadId = (string) $data['uploadId'];
        $this->cleanupStaleChunkUploads($uploadId);

        $stored = $request->file('chunk')->storeAs(
            self::CHUNK_DIRECTORY.'/'.$uploadId,
            'chunk-'.$index.'.part',
            'local',
        );
        if ($stored === false) {
            return response()->json([
                'ok' => false,
                'message' => 'Gagal menyimpan bagian file backup di server.',
            ], 500);
        }

        return response()->json([
            'ok' => true,
            'received' => $index + 1,
            'total' => $total,
        ]);
    }

    /**
     * Gabungkan seluruh bagian file lalu jalankan restore yang sama dengan
     * unggahan langsung.
     */
    public function restoreChunked(Request $request): JsonResponse
    {
        $data = $request->validate([
            'uploadId' => ['required', 'string', 'regex:/^[a-f0-9]{32}$/'],
            'totalChunks' => ['required', 'integer', 'min:1', 'max:4096'],
            'filename' => ['required', 'string', 'max:255'],
        ], [
            'uploadId.*' => 'Sesi unggah backup tidak valid.',
            'totalChunks.*' => 'Jumlah bagian file backup tidak valid.',
            'filename.*' => 'Nama file backup tidak valid.',
        ]);

        $extension = strtolower(pathinfo((string) $data['filename'], PATHINFO_EXTENSION));
        if (! in_array($extension, ['zip', 'sql'], true)) {
            return response()->json([
                'ok' => false,
                'message' => 'Format file backup harus .zip atau .sql.',
            ], 422);
        }

        $uploadId = (string) $data['uploadId'];
        $total = (int) $data['totalChunks'];
        $disk = Storage::disk('local');
        $dir = self::CHUNK_DIRECTORY.'/'.$uploadId;

        $tmpPath = tempnam(sys_get_temp_dir(), 'sapg-restore-');
        if ($tmpPath === false) {
            $disk->deleteDirectory($dir);

            return response()->json([
                'ok' => false,
                'message' => 'Tidak dapat menyiapkan file sementara untuk restore.',
            ], 500);
        }

        $out = fopen($tmpPath, 'wb');
        if ($out === false) {
            @unlink($tmpPath);
            $disk->deleteDirectory($dir);

            return response()->json([
                'ok' => false,
                'message' => 'Tidak dapat menyiapkan file sementara untuk restore.',
            ], 500);
        }

        $totalBytes = 0;
        $combineError = null;
        try {
            for ($i = 0; $i < $total; $i++) {
                $chunkPath = $disk->path($dir.'/chunk-'.$i.'.part');
                if (! is_file($chunkPath)) {
                    throw new RuntimeException('Bagian file backup tidak lengkap. Silakan ulangi unggah.');
                }
                $totalBytes += (int) filesize($chunkPath);
                if ($totalBytes > self::MAX_RESTORE_BYTES) {
                    throw new RuntimeException('Ukuran file backup melebihi batas 256 MB.');
                }
                $in = fopen($chunkPath, 'rb');
                if ($in === false) {
                    throw new RuntimeException('Bagian file backup tidak dapat dibaca. Silakan ulangi unggah.');
                }
                stream_copy_to_stream($in, $out);
                fclose($in);
            }
        } catch (Throwable $e) {
            $combineError = $e instanceof RuntimeException
                ? $e->getMessage()
                : 'Gagal menggabungkan bagian file backup.';
        } finally {
            fclose($out);
        }

        if ($combineError !== null) {
            @unlink($tmpPath);
            $disk->deleteDirectory($dir);

            return response()->json(['ok' => false, 'message' => $combineError], 422);
        }

        if ($totalBytes <= 0) {
            @unlink($tmpPath);
            $disk->deleteDirectory($dir);

            return response()->json(['ok' => false, 'message' => 'File backup kosong.'], 422);
        }

        set_time_limit(0);

        try {
            $result = $this->backups->restore($tmpPath, $extension, $request->user());
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'message' => $e instanceof RuntimeException
                    ? $e->getMessage()
                    : 'Restore gagal. Database tidak dapat dipulihkan dari file tersebut.',
            ], 422);
        } finally {
            @unlink($tmpPath);
            $disk->deleteDirectory($dir);
        }

        return $this->restoreSuccess($result);
    }

    /**
     * @param  array{safetyBackup: string, scope: string, restoredUploads: int, tables: int}  $result
     */
    private function restoreSuccess(array $result): JsonResponse
    {
        $uploadNote = $result['restoredUploads'] > 0
            ? " dan {$result['restoredUploads']} file unggahan"
            : '';
        $scopeLabel = match ($result['scope']) {
            'all' => 'seluruh data admin dan guru',
            'guru' => 'data akun guru',
            default => 'data admin',
        };

        return response()->json([
            'ok' => true,
            'message' => "Restore {$scopeLabel}{$uploadNote} berhasil. Cadangan otomatis sebelum restore: {$result['safetyBackup']}",
            'result' => $result,
        ]);
    }

    private function cleanupStaleChunkUploads(string $keepId): void
    {
        $disk = Storage::disk('local');
        $root = $disk->path(self::CHUNK_DIRECTORY);
        if (! is_dir($root)) {
            return;
        }

        foreach (scandir($root) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..' || $entry === $keepId) {
                continue;
            }
            $path = $root.DIRECTORY_SEPARATOR.$entry;
            if (! is_dir($path)) {
                continue;
            }
            if (time() - (int) @filemtime($path) > 6 * 3600) {
                $disk->deleteDirectory(self::CHUNK_DIRECTORY.'/'.$entry);
            }
        }
    }

    public function download(string $filename): StreamedResponse|JsonResponse
    {
        if (! $this->backups->isValidName($filename)) {
            return response()->json(['ok' => false, 'message' => 'Nama file backup tidak valid.'], 404);
        }

        $relative = BackupManager::DIRECTORY.'/'.$filename;
        if (! Storage::disk('local')->exists($relative)) {
            return response()->json(['ok' => false, 'message' => 'File backup tidak ditemukan.'], 404);
        }

        return Storage::disk('local')->download($relative, $filename, [
            'Content-Type' => 'application/zip',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function destroy(string $filename): JsonResponse
    {
        if (! $this->backups->isValidName($filename)) {
            return response()->json(['ok' => false, 'message' => 'Nama file backup tidak valid.'], 404);
        }

        try {
            $deleted = $this->backups->delete($filename);
        } catch (Throwable $e) {
            report($e);
            $deleted = false;
        }

        if (! $deleted) {
            return response()->json(['ok' => false, 'message' => 'File backup tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'File backup berhasil dihapus.',
        ]);
    }
}
