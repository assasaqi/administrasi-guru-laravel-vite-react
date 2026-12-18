<?php

namespace App\Http\Controllers;

use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LkpdController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $pg = Api::pagination($request);

        $baseQuery = DB::table('lkpd_guru')->where('user_id', $user->id);
        $total = (clone $baseQuery)->count();

        $rows = $baseQuery
            ->select(['id', 'nama_guru', 'mapel', 'kelas', 'judul', 'jenis', 'tautan', 'deskripsi', 'data'])
            ->orderByDesc('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'namaGuru' => (string) $row->nama_guru,
            'mapel' => (string) $row->mapel,
            'kelas' => (string) $row->kelas,
            'judul' => (string) $row->judul,
            'jenis' => (string) $row->jenis,
            'tautan' => (string) ($row->tautan ?? ''),
            'deskripsi' => (string) ($row->deskripsi ?? ''),
            'data' => $this->decodeData($row->data ?? null),
        ])->all();

        return response()->json([
            'ok' => true,
            'items' => $items,
            'total' => $total,
            'page' => $pg['page'],
            'perPage' => $pg['perPage'],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $user = $request->user();

        DB::table('lkpd_guru')->insert([
            'user_id' => $user->id,
            'nama_guru' => $user->nama,
            'mapel' => $user->mapel ?: '-',
            'kelas' => $data['kelas'],
            'judul' => $data['judul'],
            'jenis' => $data['jenis'],
            'tautan' => $data['tautan'] ?? '',
            'deskripsi' => $data['deskripsi'] ?? '',
            'data' => $this->encodeData($data['data'] ?? null),
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Data LKPD berhasil disimpan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $lkpdId = Api::parseId($id);
        if (! $lkpdId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $user = $request->user();

        DB::table('lkpd_guru')
            ->where('id', $lkpdId)
            ->where('user_id', $user->id)
            ->update([
                'nama_guru' => $user->nama,
                'mapel' => $user->mapel ?: '-',
                'kelas' => $data['kelas'],
                'judul' => $data['judul'],
                'jenis' => $data['jenis'],
                'tautan' => $data['tautan'] ?? '',
                'deskripsi' => $data['deskripsi'] ?? '',
                'data' => $this->encodeData($data['data'] ?? null),
            ]);

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        if (! DB::table('lkpd_guru')->where('id', $lkpdId)->where('user_id', $user->id)->exists()) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Data LKPD berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $lkpdId = Api::parseId($id);
        if (! $lkpdId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        DB::table('lkpd_guru')
            ->where('id', $lkpdId)
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Data LKPD berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kelas' => ['required', 'string'],
            'judul' => ['required', 'string', 'min:2'],
            'jenis' => ['required', 'string'],
            'tautan' => Api::httpUrlRules(),
            'deskripsi' => ['nullable', 'string'],
            'data' => ['nullable', 'array'],
        ], [
            'kelas.required' => 'Kelas wajib dipilih.',
            'judul.required' => 'Judul LKPD wajib diisi.',
            'judul.min' => 'Judul LKPD wajib diisi.',
            'jenis.required' => 'Jenis LKPD wajib dipilih.',
            'tautan.regex' => 'Tautan LKPD harus berupa URL valid (diawali http:// atau https://).',
        ]);
    }

    /**
     * Bagian dokumen LKPD yang boleh disimpan.
     *
     * @return array<string, string>
     */
    private function sanitizeData(mixed $input): array
    {
        $keys = ['alokasi', 'tujuan', 'alatBahan', 'langkahKerja', 'pertanyaan', 'kesimpulan'];
        $source = is_array($input) ? $input : [];

        $result = [];
        foreach ($keys as $key) {
            $value = $source[$key] ?? '';
            $result[$key] = is_string($value) ? mb_substr(trim($value), 0, 20000) : '';
        }

        return $result;
    }

    /**
     * @return array<string, string>
     */
    private function decodeData(mixed $raw): array
    {
        $decoded = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;

        return $this->sanitizeData(is_array($decoded) ? $decoded : []);
    }

    private function encodeData(mixed $input): string
    {
        return (string) json_encode($this->sanitizeData($input), JSON_UNESCAPED_UNICODE);
    }
}
