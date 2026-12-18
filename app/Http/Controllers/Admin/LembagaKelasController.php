<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LembagaKelasController extends Controller
{
    public function index(): JsonResponse
    {
        $classes = DB::table('lembaga_kelas')
            ->select(['id', 'tingkat', 'nama', 'nama_alias', 'wali_kelas', 'jurusan', 'jenis', 'kurikulum', 'jenis_nama_kelas', 'kapasitas'])
            ->orderBy('tingkat')
            ->orderBy('nama')
            ->get();

        $studentCounts = [];
        $countRows = DB::table('siswa')
            ->select('kelas', DB::raw('COUNT(*) as jumlah'))
            ->where('tahun_pelajaran', PeriodeAktif::tahun())
            ->groupBy('kelas')
            ->get();
        foreach ($countRows as $row) {
            $studentCounts[strtolower((string) $row->kelas)] = (int) $row->jumlah;
        }

        $items = $classes->map(fn ($row) => [
            'id' => (int) $row->id,
            'tingkat' => in_array($row->tingkat, ['VII', 'VIII', 'IX'], true) ? $row->tingkat : 'VII',
            'nama' => (string) $row->nama,
            'namaAlias' => (string) ($row->nama_alias ?? ''),
            'waliKelas' => (string) ($row->wali_kelas ?? ''),
            'jurusan' => (string) ($row->jurusan ?? 'UMUM'),
            'jenis' => (string) ($row->jenis ?? 'Paket'),
            'kurikulum' => (string) ($row->kurikulum ?? 'Kurmer'),
            'jenisNamaKelas' => (string) ($row->jenis_nama_kelas ?? 'Huruf'),
            'kapasitas' => (int) ($row->kapasitas ?? 32),
            'jumlahSiswa' => $studentCounts[strtolower((string) $row->nama)] ?? 0,
        ])->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        if (DB::table('lembaga_kelas')->whereRaw('LOWER(nama) = LOWER(?)', [$data['nama']])->exists()) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Kelas "%s" sudah ada.', $data['nama']),
            ], 409);
        }

        DB::table('lembaga_kelas')->insert($this->row($data));

        return response()->json([
            'ok' => true,
            'message' => sprintf('Kelas "%s" berhasil ditambahkan.', $data['nama']),
        ], 201);
    }

    public function bulk(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tingkat' => ['required', 'in:VII,VIII,IX'],
            'kurikulum' => ['required', 'string'],
            'jenisNamaKelas' => ['required', 'in:Huruf,Angka'],
            'mulaiDari' => ['required', 'string'],
            'jumlahKelas' => ['required', 'integer', 'min:1', 'max:15'],
        ], [
            'mulaiDari.required' => 'Awal penamaan kelas wajib dipilih.',
            'jumlahKelas.required' => 'Minimal 1 kelas.',
            'jumlahKelas.min' => 'Minimal 1 kelas.',
            'jumlahKelas.max' => 'Maksimal 15 kelas sekaligus.',
        ]);

        $names = [];
        if ($data['jenisNamaKelas'] === 'Angka') {
            $start = max(1, (int) $data['mulaiDari']);
            for ($i = 0; $i < $data['jumlahKelas']; $i++) {
                $names[] = $data['tingkat'].'-'.($start + $i);
            }
        } else {
            $startCode = ord(strtoupper(substr($data['mulaiDari'], 0, 1)) ?: 'A');
            for ($i = 0; $i < $data['jumlahKelas']; $i++) {
                $names[] = $data['tingkat'].'-'.chr($startCode + $i);
            }
        }

        $inserted = 0;
        $skipped = 0;
        DB::transaction(function () use ($names, $data, &$inserted, &$skipped) {
            foreach ($names as $nama) {
                if (DB::table('lembaga_kelas')->whereRaw('LOWER(nama) = LOWER(?)', [$nama])->exists()) {
                    $skipped++;
                    continue;
                }

                DB::table('lembaga_kelas')->insert([
                    'tingkat' => $data['tingkat'],
                    'nama' => $nama,
                    'nama_alias' => '',
                    'wali_kelas' => '',
                    'jurusan' => 'UMUM',
                    'jenis' => 'Paket',
                    'kurikulum' => $data['kurikulum'],
                    'jenis_nama_kelas' => $data['jenisNamaKelas'],
                    'kapasitas' => 32,
                    'created_at' => now(),
                ]);
                $inserted++;
            }
        });

        return response()->json([
            'ok' => true,
            'message' => sprintf(
                'Berhasil menambahkan %d kelas%s.',
                $inserted,
                $skipped > 0 ? sprintf(' (%d sudah ada dan dilewati)', $skipped) : '',
            ),
            'inserted' => $inserted,
            'skipped' => $skipped,
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $kelasId = Api::parseId($id);
        if (! $kelasId) {
            return response()->json(['ok' => false, 'message' => 'ID kelas tidak valid.'], 400);
        }

        $data = $this->validated($request);

        if (DB::table('lembaga_kelas')->whereRaw('LOWER(nama) = LOWER(?)', [$data['nama']])->where('id', '!=', $kelasId)->exists()) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Kelas "%s" sudah ada.', $data['nama']),
            ], 409);
        }

        unset($data['created_at']);
        DB::table('lembaga_kelas')->where('id', $kelasId)->update($this->row($data, false));

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        if (! DB::table('lembaga_kelas')->where('id', $kelasId)->exists()) {
            return response()->json(['ok' => false, 'message' => 'Kelas tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Kelas "%s" berhasil diperbarui.', $data['nama']),
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        $kelasId = Api::parseId($id);
        if (! $kelasId) {
            return response()->json(['ok' => false, 'message' => 'ID kelas tidak valid.'], 400);
        }

        if (DB::table('lembaga_kelas')->where('id', $kelasId)->delete() === 0) {
            return response()->json(['ok' => false, 'message' => 'Kelas tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Kelas berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'tingkat' => ['required', 'in:VII,VIII,IX'],
            'nama' => ['required', 'string'],
            'namaAlias' => ['nullable', 'string'],
            'waliKelas' => ['nullable', 'string'],
            'jurusan' => ['nullable', 'string'],
            'jenis' => ['nullable', 'string'],
            'kurikulum' => ['nullable', 'string'],
            'jenisNamaKelas' => ['nullable', 'string'],
            'kapasitas' => ['nullable', 'integer', 'min:1', 'max:60'],
        ], [
            'nama.required' => 'Nama kelas wajib diisi.',
            'tingkat.in' => 'Tingkat kelas tidak valid.',
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function row(array $data, bool $withCreatedAt = true): array
    {
        $row = [
            'tingkat' => $data['tingkat'],
            'nama' => $data['nama'],
            'nama_alias' => $data['namaAlias'] ?? '',
            'wali_kelas' => $data['waliKelas'] ?? '',
            'jurusan' => ($data['jurusan'] ?? '') ?: 'UMUM',
            'jenis' => ($data['jenis'] ?? '') ?: 'Paket',
            'kurikulum' => ($data['kurikulum'] ?? '') ?: 'Kurmer',
            'jenis_nama_kelas' => ($data['jenisNamaKelas'] ?? '') ?: 'Huruf',
            'kapasitas' => $data['kapasitas'] ?? 32,
        ];
        if ($withCreatedAt) {
            $row['created_at'] = now();
        }

        return $row;
    }
}
