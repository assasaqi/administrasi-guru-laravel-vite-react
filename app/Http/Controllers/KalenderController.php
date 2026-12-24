<?php

namespace App\Http\Controllers;

use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class KalenderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $rows = DB::table('kalender_pendidikan as k')
            ->leftJoin('users as u', 'u.id', '=', 'k.user_id')
            ->select([
                'k.id', 'k.user_id', 'k.tanggal_mulai', 'k.tanggal_selesai',
                'k.judul', 'k.kategori', 'k.keterangan',
            ])
            // Admin melihat seluruh agenda madrasah; guru melihat agenda sendiri
            // ditambah agenda resmi yang dibuat admin.
            ->when(! $user->isAdmin(), function ($query) use ($user) {
                $query->where(function ($q) use ($user) {
                    $q->where('k.user_id', $user->id)->orWhere('u.role', 'admin');
                });
            })
            ->orderBy('k.tanggal_mulai')
            ->orderBy('k.id')
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'tanggalMulai' => (string) $row->tanggal_mulai,
            'tanggalSelesai' => (string) $row->tanggal_selesai,
            'judul' => (string) $row->judul,
            'kategori' => (string) $row->kategori,
            'keterangan' => (string) ($row->keterangan ?? ''),
            // Admin boleh mengubah semua agenda; guru hanya agenda miliknya sendiri.
            'bisaEdit' => $user->isAdmin() || (int) $row->user_id === (int) $user->id,
        ])->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        DB::table('kalender_pendidikan')->insert([
            'user_id' => $request->user()->id,
            'tanggal_mulai' => $data['tanggalMulai'],
            'tanggal_selesai' => ($data['tanggalSelesai'] ?? '') ?: $data['tanggalMulai'],
            'judul' => $data['judul'],
            'kategori' => $data['kategori'],
            'keterangan' => $data['keterangan'] ?? '',
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Agenda kalender pendidikan berhasil ditambahkan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $kalenderId = Api::parseId($id);
        if (! $kalenderId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $row = DB::table('kalender_pendidikan')->where('id', $kalenderId)->first();
        if (! $row) {
            return response()->json(['ok' => false, 'message' => 'Agenda tidak ditemukan.'], 404);
        }

        if (! $this->canManage($request, (int) $row->user_id)) {
            return $this->forbidden();
        }

        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        DB::table('kalender_pendidikan')
            ->where('id', $kalenderId)
            ->update([
                'tanggal_mulai' => $data['tanggalMulai'],
                'tanggal_selesai' => ($data['tanggalSelesai'] ?? '') ?: $data['tanggalMulai'],
                'judul' => $data['judul'],
                'kategori' => $data['kategori'],
                'keterangan' => $data['keterangan'] ?? '',
            ]);

        return response()->json([
            'ok' => true,
            'message' => 'Agenda kalender pendidikan berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $kalenderId = Api::parseId($id);
        if (! $kalenderId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $row = DB::table('kalender_pendidikan')->where('id', $kalenderId)->first();
        if (! $row) {
            return response()->json(['ok' => false, 'message' => 'Agenda tidak ditemukan.'], 404);
        }

        if (! $this->canManage($request, (int) $row->user_id)) {
            return $this->forbidden();
        }

        DB::table('kalender_pendidikan')->where('id', $kalenderId)->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Agenda kalender berhasil dihapus.',
        ]);
    }

    private function canManage(Request $request, int $ownerId): bool
    {
        $user = $request->user();

        return $user->isAdmin() || (int) $user->id === $ownerId;
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'ok' => false,
            'message' => 'Anda hanya dapat mengubah agenda yang Anda buat sendiri.',
        ], 403);
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    private function validated(Request $request): array|JsonResponse
    {
        $data = $request->validate([
            'tanggalMulai' => ['required', 'date_format:Y-m-d'],
            'tanggalSelesai' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:tanggalMulai'],
            'judul' => ['required', 'string', 'min:2', 'max:200'],
            'kategori' => ['required', 'string', 'max:100'],
            'keterangan' => ['nullable', 'string', 'max:1000'],
        ], [
            'tanggalMulai.required' => 'Tanggal mulai wajib diisi.',
            'tanggalMulai.date_format' => 'Format tanggal mulai tidak valid.',
            'tanggalSelesai.date_format' => 'Format tanggal selesai tidak valid.',
            'tanggalSelesai.after_or_equal' => 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
            'judul.required' => 'Judul kegiatan wajib diisi.',
            'judul.min' => 'Judul kegiatan wajib diisi.',
            'judul.max' => 'Judul kegiatan maksimal 200 karakter.',
            'kategori.required' => 'Kategori wajib dipilih.',
            'kategori.max' => 'Kategori maksimal 100 karakter.',
            'keterangan.max' => 'Keterangan maksimal 1000 karakter.',
        ]);

        return $data;
    }
}
