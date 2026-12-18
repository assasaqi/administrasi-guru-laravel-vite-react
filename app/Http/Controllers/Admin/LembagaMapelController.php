<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LembagaMapelController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = DB::table('lembaga_mapel')
            ->select(['id', 'kode', 'nama', 'induk', 'kelompok', 'jurusan', 'kurikulum', 'mapel_pilihan', 'jjm', 'urutan', 'kkm'])
            ->orderBy('urutan')
            ->orderBy('id')
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'kode' => (string) $row->kode,
            'nama' => (string) $row->nama,
            'induk' => (string) ($row->induk ?? ''),
            'kelompok' => (string) ($row->kelompok ?? 'Umum'),
            'jurusan' => (string) ($row->jurusan ?? 'UMUM'),
            'kurikulum' => (string) ($row->kurikulum ?? 'Kurikulum Merdeka'),
            'mapelPilihan' => (bool) $row->mapel_pilihan,
            'jjm' => (int) ($row->jjm ?? 0),
            'urutan' => (int) ($row->urutan ?? 1),
            'kkm' => (int) ($row->kkm ?? 75),
        ])->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        DB::table('lembaga_mapel')->insert([
            'kode' => strtoupper($data['kode']),
            'nama' => $data['nama'],
            'induk' => $data['induk'] ?? '',
            'kelompok' => $data['kelompok'] ?? 'Umum',
            'jurusan' => $data['jurusan'] ?: 'UMUM',
            'kurikulum' => $data['kurikulum'] ?: 'Kurikulum Merdeka',
            'mapel_pilihan' => ! empty($data['mapelPilihan']) ? 1 : 0,
            'jjm' => $data['jjm'] ?? 0,
            'urutan' => $data['urutan'] ?? 1,
            'kkm' => $data['kkm'] ?? 75,
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => sprintf('Mata pelajaran "%s" berhasil ditambahkan.', $data['nama']),
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $mapelId = Api::parseId($id);
        if (! $mapelId) {
            return response()->json(['ok' => false, 'message' => 'ID mata pelajaran tidak valid.'], 400);
        }

        $data = $this->validated($request);

        DB::table('lembaga_mapel')->where('id', $mapelId)->update([
            'kode' => strtoupper($data['kode']),
            'nama' => $data['nama'],
            'induk' => $data['induk'] ?? '',
            'kelompok' => $data['kelompok'] ?? 'Umum',
            'jurusan' => $data['jurusan'] ?: 'UMUM',
            'kurikulum' => $data['kurikulum'] ?: 'Kurikulum Merdeka',
            'mapel_pilihan' => ! empty($data['mapelPilihan']) ? 1 : 0,
            'jjm' => $data['jjm'] ?? 0,
            'urutan' => $data['urutan'] ?? 1,
            'kkm' => $data['kkm'] ?? 75,
        ]);

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        if (! DB::table('lembaga_mapel')->where('id', $mapelId)->exists()) {
            return response()->json(['ok' => false, 'message' => 'Mata pelajaran tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Mata pelajaran "%s" berhasil diperbarui.', $data['nama']),
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $kurikulum = trim((string) $request->input('kurikulum', '')) ?: 'Kurikulum Merdeka';

        $defaults = [
            ['kode' => 'QH', 'nama' => "Al-Qur'an Hadis", 'kelompok' => 'PAI', 'jjm' => 2, 'urutan' => 1],
            ['kode' => 'AA', 'nama' => 'Akidah Akhlak', 'kelompok' => 'PAI', 'jjm' => 2, 'urutan' => 2],
            ['kode' => 'FQH', 'nama' => 'Fiqih', 'kelompok' => 'PAI', 'jjm' => 2, 'urutan' => 3],
            ['kode' => 'SKI', 'nama' => 'Sejarah Kebudayaan Islam (SKI)', 'kelompok' => 'PAI', 'jjm' => 2, 'urutan' => 4],
            ['kode' => 'PKN', 'nama' => 'PKn', 'kelompok' => 'Umum', 'jjm' => 3, 'urutan' => 5],
            ['kode' => 'BIND', 'nama' => 'Bahasa Indonesia', 'kelompok' => 'Umum', 'jjm' => 6, 'urutan' => 6],
            ['kode' => 'ARAB', 'nama' => 'Bahasa Arab', 'kelompok' => 'Bahasa', 'jjm' => 3, 'urutan' => 7],
            ['kode' => 'MTK', 'nama' => 'Matematika', 'kelompok' => 'Umum', 'jjm' => 5, 'urutan' => 8],
            ['kode' => 'IPA', 'nama' => 'IPA', 'kelompok' => 'Umum', 'jjm' => 5, 'urutan' => 9],
            ['kode' => 'IPS', 'nama' => 'IPS', 'kelompok' => 'Umum', 'jjm' => 4, 'urutan' => 10],
            ['kode' => 'BING', 'nama' => 'Bahasa Inggris', 'kelompok' => 'Umum', 'jjm' => 4, 'urutan' => 11],
            ['kode' => 'PJOK', 'nama' => 'PJOK', 'kelompok' => 'Umum', 'jjm' => 3, 'urutan' => 12],
            ['kode' => 'INFO', 'nama' => 'Informatika', 'kelompok' => 'Umum', 'jjm' => 2, 'urutan' => 13],
            ['kode' => 'SBP', 'nama' => 'Seni Budaya', 'kelompok' => 'Umum', 'jjm' => 3, 'urutan' => 14],
            ['kode' => 'MULOK', 'nama' => 'Muatan Lokal', 'kelompok' => 'Muatan Lokal', 'jjm' => 0, 'urutan' => 15],
        ];

        $inserted = 0;
        DB::transaction(function () use ($defaults, $kurikulum, &$inserted) {
            foreach ($defaults as $item) {
                $exists = DB::table('lembaga_mapel')
                    ->where('kurikulum', $kurikulum)
                    ->where(function ($query) use ($item) {
                        $query->whereRaw('LOWER(kode) = LOWER(?)', [$item['kode']])
                            ->orWhereRaw('LOWER(nama) = LOWER(?)', [$item['nama']]);
                    })
                    ->exists();

                if ($exists) {
                    continue;
                }

                DB::table('lembaga_mapel')->insert([
                    'kode' => $item['kode'],
                    'nama' => $item['nama'],
                    'induk' => '',
                    'kelompok' => $item['kelompok'],
                    'jurusan' => 'UMUM',
                    'kurikulum' => $kurikulum,
                    'mapel_pilihan' => 0,
                    'jjm' => $item['jjm'],
                    'urutan' => $item['urutan'],
                    'kkm' => 75,
                    'created_at' => now(),
                ]);
                $inserted++;
            }
        });

        return response()->json([
            'ok' => true,
            'message' => $inserted > 0
                ? sprintf('Sinkronisasi selesai: %d mata pelajaran standar ditambahkan untuk %s.', $inserted, $kurikulum)
                : sprintf('Semua mata pelajaran standar untuk %s sudah tersedia.', $kurikulum),
        ]);
    }

    public function reorder(Request $request, string $id): JsonResponse
    {
        $mapelId = Api::parseId($id);
        if (! $mapelId) {
            return response()->json(['ok' => false, 'message' => 'ID mata pelajaran tidak valid.'], 400);
        }

        $direction = $request->input('direction') === 'down' ? 'down' : 'up';

        $found = DB::transaction(function () use ($mapelId, $direction) {
            $current = DB::table('lembaga_mapel')->select(['id', 'kurikulum', 'urutan'])->where('id', $mapelId)->lockForUpdate()->first();
            if (! $current) {
                return false;
            }

            $list = DB::table('lembaga_mapel')
                ->select(['id', 'urutan'])
                ->where('kurikulum', (string) $current->kurikulum)
                ->orderBy('urutan')
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->values();

            $index = $list->search(fn ($row) => (int) $row->id === $mapelId);
            $swapIndex = $direction === 'up' ? $index - 1 : $index + 1;

            if ($index !== false && $swapIndex >= 0 && $swapIndex < $list->count()) {
                $target = $list[$swapIndex];
                DB::table('lembaga_mapel')->where('id', $mapelId)->update(['urutan' => (int) $target->urutan]);
                DB::table('lembaga_mapel')->where('id', (int) $target->id)->update(['urutan' => (int) $current->urutan]);
            }

            return true;
        });

        if (! $found) {
            return response()->json(['ok' => false, 'message' => 'Mata pelajaran tidak ditemukan.'], 404);
        }

        return response()->json(['ok' => true]);
    }

    public function destroy(string $id): JsonResponse
    {
        $mapelId = Api::parseId($id);
        if (! $mapelId) {
            return response()->json(['ok' => false, 'message' => 'ID mata pelajaran tidak valid.'], 400);
        }

        if (DB::table('lembaga_mapel')->where('id', $mapelId)->delete() === 0) {
            return response()->json(['ok' => false, 'message' => 'Mata pelajaran tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Mata pelajaran berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kode' => ['required', 'string', 'max:5'],
            'nama' => ['required', 'string', 'min:2'],
            'induk' => ['nullable', 'string'],
            'kelompok' => ['required', 'string'],
            'jurusan' => ['nullable', 'string'],
            'kurikulum' => ['nullable', 'string'],
            'mapelPilihan' => ['nullable', 'boolean'],
            'jjm' => ['nullable', 'integer', 'min:0', 'max:40'],
            'urutan' => ['nullable', 'integer', 'min:1', 'max:999'],
            'kkm' => ['nullable', 'integer', 'min:0', 'max:100'],
        ], [
            'kode.required' => 'Nama singkat / kode mapel wajib diisi.',
            'kode.max' => 'Nama singkat maksimal 5 karakter.',
            'nama.required' => 'Nama mata pelajaran wajib diisi.',
            'nama.min' => 'Nama mata pelajaran wajib diisi.',
            'kelompok.required' => 'Kelompok wajib dipilih.',
        ]);
    }
}
