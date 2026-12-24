<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use App\Support\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BahanAjarController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $pg = Api::pagination($request);

        $periode = PeriodeAktif::current();
        $baseQuery = DB::table('bahan_ajar')->where('user_id', $user->id);
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $reqSemester = trim((string) $request->query('semester', ''));
        $tahun = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $semester = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];
        $baseQuery->where('tahun_pelajaran', $tahun)->where('semester', $semester);

        $total = (clone $baseQuery)->count();

        $rows = $baseQuery
            ->select(['id', 'nama_guru', 'mapel', 'kelas', 'tahun_pelajaran', 'semester', 'judul', 'jenis', 'tautan', 'keterangan', 'data'])
            ->orderBy('kelas')
            ->orderBy('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'namaGuru' => (string) $row->nama_guru,
            'mapel' => (string) $row->mapel,
            'kelas' => (string) $row->kelas,
            'tahunPelajaran' => (string) ($row->tahun_pelajaran ?? PeriodeAktif::DEFAULT_TAHUN),
            'semester' => (string) ($row->semester ?? PeriodeAktif::DEFAULT_SEMESTER),
            'judul' => (string) $row->judul,
            'jenis' => (string) $row->jenis,
            'tautan' => (string) ($row->tautan ?? ''),
            'keterangan' => (string) ($row->keterangan ?? ''),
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

        $periode = PeriodeAktif::current();
        $tahun = trim((string) ($data['tahunPelajaran'] ?? '')) ?: $periode['tahun'];
        $semester = trim((string) ($data['semester'] ?? '')) !== ''
            ? PeriodeAktif::normalizeSemester((string) $data['semester'])
            : $periode['semester'];

        DB::table('bahan_ajar')->insert([
            'user_id' => $user->id,
            'nama_guru' => $user->nama,
            'mapel' => $user->mapel ?: '-',
            'kelas' => $data['kelas'],
            'tahun_pelajaran' => $tahun,
            'semester' => $semester,
            'judul' => $data['judul'],
            'jenis' => $data['jenis'],
            'tautan' => $data['tautan'] ?? '',
            'keterangan' => $data['keterangan'] ?? '',
            'data' => $this->encodeData($data['data'] ?? null),
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Bahan ajar / materi pembelajaran berhasil disimpan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $bahanId = Api::parseId($id);
        if (! $bahanId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $user = $request->user();

        $periode = PeriodeAktif::current();
        $tahun = trim((string) ($data['tahunPelajaran'] ?? '')) ?: $periode['tahun'];
        $semester = trim((string) ($data['semester'] ?? '')) !== ''
            ? PeriodeAktif::normalizeSemester((string) $data['semester'])
            : $periode['semester'];

        DB::table('bahan_ajar')
            ->where('id', $bahanId)
            ->where('user_id', $user->id)
            ->update([
                'nama_guru' => $user->nama,
                'mapel' => $user->mapel ?: '-',
                'kelas' => $data['kelas'],
                'tahun_pelajaran' => $tahun,
                'semester' => $semester,
                'judul' => $data['judul'],
                'jenis' => $data['jenis'],
                'tautan' => $data['tautan'] ?? '',
                'keterangan' => $data['keterangan'] ?? '',
                'data' => $this->encodeData($data['data'] ?? null),
            ]);

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        if (! DB::table('bahan_ajar')->where('id', $bahanId)->where('user_id', $user->id)->exists()) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Bahan ajar berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $bahanId = Api::parseId($id);
        if (! $bahanId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        DB::table('bahan_ajar')
            ->where('id', $bahanId)
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Bahan ajar berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'kelas' => ['required', 'string'],
            'tahunPelajaran' => ['nullable', 'string', 'max:30'],
            'semester' => ['nullable', 'string', 'max:20'],
            'judul' => ['required', 'string', 'min:2'],
            'jenis' => ['required', 'string'],
            'tautan' => Api::httpUrlRules(),
            'keterangan' => ['nullable', 'string'],
            'data' => ['nullable', 'array'],
        ], [
            'kelas.required' => 'Kelas wajib dipilih.',
            'judul.required' => 'Judul materi wajib diisi.',
            'judul.min' => 'Judul materi wajib diisi.',
            'jenis.required' => 'Jenis bahan ajar wajib dipilih.',
            'tautan.regex' => 'Tautan dokumen harus berupa URL valid (diawali http:// atau https://).',
        ]);
    }

    /**
     * Bagian dokumen bahan ajar yang boleh disimpan.
     *
     * @return array<string, string>
     */
    private function sanitizeData(mixed $input): array
    {
        $keys = ['alokasi', 'tujuan', 'uraian', 'rangkuman', 'sumber'];
        $source = is_array($input) ? $input : [];

        $result = [];
        foreach ($keys as $key) {
            $value = $source[$key] ?? '';
            if ($key === 'alokasi') {
                $result[$key] = is_string($value) ? mb_substr(trim($value), 0, 200) : '';
            } else {
                $result[$key] = RichText::sanitize($value, 25000);
            }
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
