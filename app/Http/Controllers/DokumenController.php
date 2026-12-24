<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use App\Support\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DokumenController extends Controller
{
    private const MODULES = [
        'perencanaan' => ['table' => 'perencanaan_pembelajaran', 'label' => 'Perangkat Perencanaan'],
        'penilaian' => ['table' => 'penilaian_asesmen', 'label' => 'Perangkat Penilaian'],
    ];

    public function index(Request $request): JsonResponse
    {
        $module = $this->module($request);
        $user = $request->user();
        $pg = Api::pagination($request);

        $periode = PeriodeAktif::current();
        $baseQuery = DB::table($module['table'])->where('user_id', $user->id);
        $reqTahun = trim((string) ($request->query('tahunPelajaran', '') ?: $request->query('tahun', '')));
        $reqSemester = trim((string) $request->query('semester', ''));
        $tahun = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $semNorm = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];
        $baseQuery->where('tahun', $tahun)->whereIn('semester', [$semNorm, "Semester {$semNorm}"]);

        $total = (clone $baseQuery)->count();

        $rows = $baseQuery
            ->select(['id', 'nama_guru', 'mapel', 'jenis', 'kelas', 'semester', 'tahun', 'tautan', 'keterangan'])
            ->orderBy('kelas')
            ->orderBy('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'namaGuru' => (string) $row->nama_guru,
            'mapel' => (string) $row->mapel,
            'jenis' => (string) $row->jenis,
            'kelas' => (string) $row->kelas,
            'semester' => (string) ($row->semester ?? ''),
            'tahun' => (string) ($row->tahun ?? ''),
            'tautan' => (string) ($row->tautan ?? ''),
            'keterangan' => (string) ($row->keterangan ?? ''),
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
        $module = $this->module($request);
        $data = $this->validated($request);
        $user = $request->user();

        DB::table($module['table'])->insert([
            'user_id' => $user->id,
            'nama_guru' => $user->nama,
            'mapel' => $user->mapel ?: '-',
            'jenis' => $data['jenis'],
            'kelas' => $data['kelas'],
            'semester' => $data['semester'],
            'tahun' => $data['tahun'],
            'tautan' => $data['tautan'] ?? '',
            'keterangan' => RichText::sanitize($data['keterangan'] ?? '', 15000),
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => $module['label'].' berhasil disimpan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $module = $this->module($request);
        $dokumenId = Api::parseId($id);
        if (! $dokumenId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $user = $request->user();

        DB::table($module['table'])
            ->where('id', $dokumenId)
            ->where('user_id', $user->id)
            ->update([
                'nama_guru' => $user->nama,
                'mapel' => $user->mapel ?: '-',
                'jenis' => $data['jenis'],
                'kelas' => $data['kelas'],
                'semester' => $data['semester'],
                'tahun' => $data['tahun'],
                'tautan' => $data['tautan'] ?? '',
                'keterangan' => RichText::sanitize($data['keterangan'] ?? '', 15000),
            ]);

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        if (! DB::table($module['table'])->where('id', $dokumenId)->where('user_id', $user->id)->exists()) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => $module['label'].' berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $module = $this->module($request);
        $dokumenId = Api::parseId($id);
        if (! $dokumenId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        DB::table($module['table'])
            ->where('id', $dokumenId)
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'message' => $module['label'].' berhasil dihapus.',
        ]);
    }

    /**
     * @return array{table: string, label: string}
     */
    private function module(Request $request): array
    {
        $key = (string) $request->route('module');

        return self::MODULES[$key] ?? self::MODULES['perencanaan'];
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'jenis' => ['required', 'string'],
            'kelas' => ['required', 'string'],
            'semester' => ['nullable', 'string'],
            'tahun' => ['nullable', 'string'],
            'tautan' => Api::httpUrlRules(),
            'keterangan' => ['nullable', 'string'],
        ], [
            'jenis.required' => 'Jenis dokumen wajib dipilih.',
            'kelas.required' => 'Kelas / Fase wajib diisi.',
            'tautan.regex' => 'Tautan dokumen harus berupa URL valid (diawali http:// atau https://).',
        ]);

        $data['semester'] = $data['semester'] ?? 'Ganjil';
        $data['tahun'] = $data['tahun'] ?? '2026/2027';

        return $data;
    }
}
