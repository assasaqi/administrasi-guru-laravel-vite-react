<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class UploadController extends Controller
{
    private const IMAGE_MIMES = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    private const DOC_MIMES = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    public function store(Request $request): JsonResponse
    {
        $kind = $request->input('kind') === 'foto' ? 'foto' : 'dokumen';

        if ($kind === 'foto') {
            $request->validate([
                'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            ], [
                'file.required' => 'Pilih file gambar terlebih dahulu.',
                'file.mimes' => 'Format foto harus JPG, PNG, atau WebP.',
                'file.max' => 'Ukuran foto maksimal 2 MB.',
            ]);
        } else {
            $request->validate([
                'file' => ['required', 'file', 'mimes:pdf,doc,docx,ppt,pptx,xls,xlsx', 'max:10240'],
            ], [
                'file.required' => 'Pilih file dokumen terlebih dahulu.',
                'file.mimes' => 'Format dokumen harus PDF, Word, PowerPoint, atau Excel.',
                'file.max' => 'Ukuran dokumen maksimal 10 MB.',
            ]);
        }

        $file = $request->file('file');
        $mime = (string) ($file?->getMimeType() ?? '');
        $allowedMimes = $kind === 'foto' ? self::IMAGE_MIMES : self::DOC_MIMES;

        if (! $file || ! in_array($mime, $allowedMimes, true)) {
            return response()->json([
                'ok' => false,
                'message' => 'Tipe MIME file tidak diizinkan.',
            ], 422);
        }

        if ($kind === 'foto') {
            $realPath = $file->getRealPath();
            $imageInfo = is_string($realPath) && $realPath !== '' ? @getimagesize($realPath) : false;
            if ($imageInfo === false || ! in_array($imageInfo['mime'] ?? '', self::IMAGE_MIMES, true)) {
                return response()->json([
                    'ok' => false,
                    'message' => 'File gambar tidak valid atau rusak.',
                ], 422);
            }
        }

        $ext = strtolower((string) $file->getClientOriginalExtension());
        $uuid = Str::uuid()->toString();
        $ownerPrefix = $kind === 'dokumen' ? sprintf('u%d-', (int) $request->user()->id) : '';
        $safeName = $ownerPrefix.$uuid.($ext !== '' ? '.'.$ext : '');
        $folder = $kind === 'foto' ? 'foto' : 'dokumen';
        $relativePath = "uploads/{$folder}/{$safeName}";

        Storage::disk('local')->putFileAs("uploads/{$folder}", $file, $safeName);

        return response()->json([
            'ok' => true,
            'url' => "/api/{$relativePath}",
            'name' => $file->getClientOriginalName(),
            'message' => 'File berhasil diunggah.',
        ], 201);
    }

    public function show(Request $request, string $folder, string $filename): StreamedResponse|JsonResponse
    {
        if (! in_array($folder, ['foto', 'dokumen'], true)) {
            return response()->json(['ok' => false, 'message' => 'Folder tidak valid.'], 404);
        }

        if (! preg_match('/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|pdf|doc|docx|ppt|pptx|xls|xlsx)$/i', $filename)) {
            return response()->json(['ok' => false, 'message' => 'Nama file tidak valid.'], 404);
        }

        if ($folder === 'dokumen' && preg_match('/^u(\d+)-/', $filename, $matches)) {
            $ownerId = (int) $matches[1];
            $user = $request->user();
            if (! $user || (! $user->isAdmin() && (int) $user->id !== $ownerId)) {
                return response()->json(['ok' => false, 'message' => 'Anda tidak memiliki izin mengakses dokumen ini.'], 403);
            }
        }

        $path = "uploads/{$folder}/{$filename}";
        $disk = Storage::disk('local');
        if (! $disk->exists($path)) {
            return response()->json(['ok' => false, 'message' => 'File tidak ditemukan.'], 404);
        }

        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $inline = in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'pdf'], true);
        $disposition = $inline ? 'inline' : 'attachment';

        return $disk->response($path, $filename, [
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
            'Content-Disposition' => "{$disposition}; filename=\"{$filename}\"",
        ]);
    }
}
