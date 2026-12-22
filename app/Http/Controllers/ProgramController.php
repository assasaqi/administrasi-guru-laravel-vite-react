<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\KalenderPekan;
use App\Support\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProgramController extends Controller
{
    public const JENIS = ['prota', 'prosem'];

    /** Bulan yang dipakai matriks Program Semester. */
    private const MONTHS = [
        'Ganjil' => ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
        'Genap' => ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'],
    ];

    private const MAX_PEKAN = 5;

    public function show(Request $request): JsonResponse
    {
        $data = $request->validate([
            'jenis' => ['required', 'in:prota,prosem'],
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['nullable', 'in:Ganjil,Genap'],
            'mapel' => ['required', 'string'],
            'kelas' => ['required', 'string'],
        ], [
            'jenis.required' => 'Jenis program wajib dipilih.',
            'tahunPelajaran.required' => 'Tahun pelajaran wajib dipilih.',
            'mapel.required' => 'Mata pelajaran wajib dipilih.',
            'kelas.required' => 'Kelas wajib dipilih.',
        ]);

        $semester = $this->programSemester($data['jenis'], $data['semester'] ?? null);
        $user = $request->user();
        $program = $this->findProgram(
            $user->id,
            $data['jenis'],
            $data['tahunPelajaran'],
            $semester,
            $data['mapel'],
            $data['kelas'],
        );

        if (! $program && ($user->role ?? '') !== 'admin') {
            $program = $this->cloneFromMaster(
                $user,
                $data['jenis'],
                $data['tahunPelajaran'],
                $semester,
                $data['mapel'],
                $data['kelas'],
            );
        }

        $kalender = KalenderPekan::forProgram(
            $user,
            $data['jenis'],
            $data['tahunPelajaran'],
            $semester,
            $data['mapel'],
            $data['kelas'],
        );

        return response()->json([
            'ok' => true,
            'program' => [
                'id' => $program ? (int) $program->id : null,
                'jenis' => $data['jenis'],
                'tahunPelajaran' => $data['tahunPelajaran'],
                'semester' => $semester,
                'mapel' => $data['mapel'],
                'kelas' => $data['kelas'],
            ],
            'items' => $program ? $this->items((int) $program->id) : [],
            'kalender' => $kalender,
        ]);
    }

    public function storeItem(Request $request): JsonResponse
    {
        $data = $request->validate([
            'jenis' => ['required', 'in:prota,prosem'],
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['nullable', 'in:Ganjil,Genap'],
            'mapel' => ['required', 'string'],
            'kelas' => ['required', 'string'],
        ], [
            'jenis.required' => 'Jenis program wajib dipilih.',
            'tahunPelajaran.required' => 'Tahun pelajaran wajib dipilih.',
            'mapel.required' => 'Mata pelajaran wajib dipilih.',
            'kelas.required' => 'Kelas wajib dipilih.',
        ]);

        $semester = $this->programSemester($data['jenis'], $data['semester'] ?? null);

        $item = $this->validatedItem($request, $data['jenis'], $semester);
        if ($item instanceof JsonResponse) {
            return $item;
        }

        $user = $request->user();

        $result = DB::transaction(function () use ($user, $data, $semester, $item) {
            $program = $this->findProgram(
                $user->id,
                $data['jenis'],
                $data['tahunPelajaran'],
                $semester,
                $data['mapel'],
                $data['kelas'],
            );

            $programId = $program
                ? (int) $program->id
                : DB::table('program_pembelajaran')->insertGetId([
                    'user_id' => $user->id,
                    'nama_guru' => (string) $user->nama,
                    'jenis' => $data['jenis'],
                    'tahun_pelajaran' => $data['tahunPelajaran'],
                    'semester' => $semester,
                    'mapel' => $data['mapel'],
                    'kelas' => $data['kelas'],
                    'created_at' => now(),
                ]);

            $urutan = (int) DB::table('program_pembelajaran_item')
                ->where('program_id', $programId)
                ->max('urutan') + 1;

            $itemId = DB::table('program_pembelajaran_item')->insertGetId([
                'program_id' => $programId,
                ...$item,
                'urutan' => $urutan,
                'created_at' => now(),
            ]);

            return ['programId' => $programId, 'itemId' => $itemId];
        });

        return response()->json([
            'ok' => true,
            'message' => $data['jenis'] === 'prota'
                ? 'Tujuan pembelajaran berhasil ditambahkan ke Program Tahunan.'
                : 'Tujuan pembelajaran berhasil ditambahkan ke Program Semester.',
            'programId' => $result['programId'],
            'id' => $result['itemId'],
        ], 201);
    }

    public function updateItem(Request $request, string $id): JsonResponse
    {
        $itemId = Api::parseId($id);
        if (! $itemId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $owned = $this->findOwnedItem($request->user()->id, $itemId);
        if (! $owned) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        $item = $this->validatedItem($request, (string) $owned->jenis, (string) $owned->program_semester);
        if ($item instanceof JsonResponse) {
            return $item;
        }

        DB::table('program_pembelajaran_item')
            ->where('id', $itemId)
            ->update($item);

        return response()->json([
            'ok' => true,
            'message' => 'Tujuan pembelajaran berhasil diperbarui.',
        ]);
    }

    public function destroyItem(Request $request, string $id): JsonResponse
    {
        $itemId = Api::parseId($id);
        if (! $itemId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $owned = $this->findOwnedItem($request->user()->id, $itemId);
        if (! $owned) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        DB::table('program_pembelajaran_item')->where('id', $itemId)->delete();

        // Program tanpa isi tidak perlu disimpan agar daftar tetap bersih.
        $remaining = DB::table('program_pembelajaran_item')
            ->where('program_id', $owned->program_id)
            ->count();
        if ($remaining === 0) {
            DB::table('program_pembelajaran')->where('id', $owned->program_id)->delete();
        }

        return response()->json([
            'ok' => true,
            'message' => 'Tujuan pembelajaran berhasil dihapus.',
        ]);
    }

    private function programSemester(string $jenis, ?string $raw): string
    {
        if ($jenis !== 'prosem') {
            return '';
        }

        return $raw === 'Genap' ? 'Genap' : 'Ganjil';
    }

    /**
     * @return object|null
     */
    private function findProgram(
        int $userId,
        string $jenis,
        string $tahunPelajaran,
        string $semester,
        string $mapel,
        string $kelas,
    ) {
        return DB::table('program_pembelajaran')
            ->where('user_id', $userId)
            ->where('jenis', $jenis)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->where('mapel', $mapel)
            ->where('kelas', $kelas)
            ->first();
    }

    /**
     * Salin perangkat master madrasah (milik akun admin) ke akun guru saat guru
     * pertama kali membuka Prota/Prosem untuk mapel & kelas yang diampunya.
     *
     * @return object|null
     */
    private function cloneFromMaster(
        object $user,
        string $jenis,
        string $tahunPelajaran,
        string $semester,
        string $mapel,
        string $kelas,
    ) {
        $master = DB::table('program_pembelajaran as p')
            ->join('users as u', 'u.id', '=', 'p.user_id')
            ->where('u.role', 'admin')
            ->where('p.jenis', $jenis)
            ->where('p.tahun_pelajaran', $tahunPelajaran)
            ->where('p.semester', $semester)
            ->where('p.mapel', $mapel)
            ->where('p.kelas', $kelas)
            ->select('p.*')
            ->orderBy('p.id')
            ->first();

        if (! $master) {
            return null;
        }

        $masterItems = DB::table('program_pembelajaran_item')
            ->where('program_id', $master->id)
            ->orderBy('urutan')
            ->orderBy('id')
            ->get();

        if ($masterItems->isEmpty()) {
            return null;
        }

        return DB::transaction(function () use ($user, $jenis, $tahunPelajaran, $semester, $mapel, $kelas, $masterItems) {
            $existing = $this->findProgram($user->id, $jenis, $tahunPelajaran, $semester, $mapel, $kelas);
            if ($existing) {
                return $existing;
            }

            $now = now();
            $programId = DB::table('program_pembelajaran')->insertGetId([
                'user_id' => $user->id,
                'nama_guru' => (string) $user->nama,
                'jenis' => $jenis,
                'tahun_pelajaran' => $tahunPelajaran,
                'semester' => $semester,
                'mapel' => $mapel,
                'kelas' => $kelas,
                'created_at' => $now,
            ]);

            foreach ($masterItems as $item) {
                DB::table('program_pembelajaran_item')->insert([
                    'program_id' => $programId,
                    'urutan' => (int) $item->urutan,
                    'elemen' => (string) ($item->elemen ?? ''),
                    'tujuan_pembelajaran' => (string) $item->tujuan_pembelajaran,
                    'materi_pokok' => (string) ($item->materi_pokok ?? ''),
                    'alokasi_jp' => (int) $item->alokasi_jp,
                    'semester' => (string) ($item->semester ?? ''),
                    'distribusi' => $item->distribusi,
                    'keterangan' => (string) ($item->keterangan ?? ''),
                    'created_at' => $now,
                ]);
            }

            return DB::table('program_pembelajaran')->where('id', $programId)->first();
        });
    }

    /**
     * @return object|null
     */
    private function findOwnedItem(int $userId, int $itemId)
    {
        return DB::table('program_pembelajaran_item as i')
            ->join('program_pembelajaran as p', 'p.id', '=', 'i.program_id')
            ->where('i.id', $itemId)
            ->where('p.user_id', $userId)
            ->select([
                'i.id',
                'i.program_id',
                'p.jenis',
                'p.semester as program_semester',
            ])
            ->first();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function items(int $programId): array
    {
        return DB::table('program_pembelajaran_item')
            ->where('program_id', $programId)
            ->orderBy('urutan')
            ->orderBy('id')
            ->get()
            ->map(function ($row) {
                $distribusi = json_decode((string) ($row->distribusi ?? ''), true);

                return [
                    'id' => (int) $row->id,
                    'urutan' => (int) $row->urutan,
                    'elemen' => (string) ($row->elemen ?? ''),
                    'tujuanPembelajaran' => (string) $row->tujuan_pembelajaran,
                    'materiPokok' => (string) ($row->materi_pokok ?? ''),
                    'alokasiJp' => (int) $row->alokasi_jp,
                    'semesterItem' => (string) ($row->semester ?? ''),
                    'distribusi' => is_array($distribusi) && $distribusi !== []
                        ? $distribusi
                        : new \stdClass(),
                    'keterangan' => (string) ($row->keterangan ?? ''),
                ];
            })
            ->all();
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    private function validatedItem(Request $request, string $jenis, string $programSemester): array|JsonResponse
    {
        $data = $request->validate([
            'elemen' => ['nullable', 'string', 'max:150'],
            'tujuanPembelajaran' => ['required', 'string', 'max:5000'],
            'materiPokok' => ['nullable', 'string', 'max:1000'],
            'alokasiJp' => ['required', 'integer', 'min:0', 'max:200'],
            'semesterItem' => ['nullable', 'in:Ganjil,Genap'],
            'distribusi' => ['nullable', 'array'],
            'distribusi.*' => ['array'],
            'distribusi.*.*' => ['integer'],
            'keterangan' => ['nullable', 'string', 'max:1000'],
        ], [
            'tujuanPembelajaran.required' => 'Tujuan pembelajaran wajib diisi.',
            'alokasiJp.required' => 'Alokasi JP wajib diisi.',
            'alokasiJp.min' => 'Alokasi JP tidak boleh negatif.',
            'alokasiJp.max' => 'Alokasi JP maksimal 200.',
        ]);

        $isProsem = $jenis === 'prosem';

        return [
            'elemen' => trim((string) ($data['elemen'] ?? '')),
            'tujuan_pembelajaran' => RichText::sanitize($data['tujuanPembelajaran'], 5000),
            'materi_pokok' => trim((string) ($data['materiPokok'] ?? '')),
            'alokasi_jp' => (int) $data['alokasiJp'],
            'semester' => $isProsem
                ? ''
                : (($data['semesterItem'] ?? '') === 'Genap' ? 'Genap' : (($data['semesterItem'] ?? '') === 'Ganjil' ? 'Ganjil' : '')),
            'distribusi' => $isProsem
                ? json_encode($this->distribusi($data['distribusi'] ?? [], $programSemester))
                : null,
            'keterangan' => trim((string) ($data['keterangan'] ?? '')),
        ];
    }

    /**
     * Rapikan centang pekan per bulan agar hanya bulan pada semester terpilih
     * dan pekan 1..5 yang unik serta terurut.
     *
     * @param  array<string, mixed>  $raw
     * @return array<string, list<int>>
     */
    private function distribusi(array $raw, string $semester): array
    {
        $months = self::MONTHS[$semester] ?? self::MONTHS['Ganjil'];
        $result = [];

        foreach ($months as $bulan) {
            $weeks = array_map('intval', (array) ($raw[$bulan] ?? []));
            $weeks = array_values(array_unique(array_filter(
                $weeks,
                fn (int $week) => $week >= 1 && $week <= self::MAX_PEKAN,
            )));
            sort($weeks);
            $result[$bulan] = $weeks;
        }

        return $result;
    }
}
