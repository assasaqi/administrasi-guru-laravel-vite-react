<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PerangkatController extends Controller
{
    private const JENIS = ['atp', 'modul', 'kktp'];

    private const MAX_BYTES = 300000;

    public function index(Request $request): JsonResponse
    {
        $data = $this->identity($request);
        $user = $request->user();

        $rows = DB::table('perangkat_dokumen')
            ->where('user_id', $user->id)
            ->where('jenis', $data['jenis'])
            ->where('tahun_pelajaran', $data['tahunPelajaran'])
            ->where('semester', $data['semester'])
            ->where('mapel', $data['mapel'])
            ->where('kelas', $data['kelas'])
            ->orderBy('id')
            ->get();

        if ($rows->isEmpty() && ($user->role ?? '') !== 'admin') {
            $rows = $this->cloneFromMaster(
                $user,
                $data['jenis'],
                $data['tahunPelajaran'],
                $data['semester'],
                $data['mapel'],
                $data['kelas'],
            );
        }

        return response()->json([
            'ok' => true,
            'items' => $rows->map(fn ($row) => $this->payload($row))->all(),
        ]);
    }

    public function save(Request $request): JsonResponse
    {
        $data = $this->identity($request);
        $data += $request->validate([
            'id' => ['nullable', 'integer', 'min:1'],
            'judul' => ['nullable', 'string', 'max:200'],
            'data' => ['required', 'array'],
        ], [
            'data.required' => 'Isi dokumen wajib diisi.',
        ]);

        $docId = isset($data['id']) ? (int) $data['id'] : null;
        $judul = $data['jenis'] === 'modul' ? trim((string) ($data['judul'] ?? '')) : '';
        if ($data['jenis'] === 'modul' && $judul === '') {
            return response()->json([
                'ok' => false,
                'message' => 'Topik / judul modul wajib diisi.',
            ], 422);
        }

        $payload = $this->sanitize($data['jenis'], $data['data']);
        $encoded = json_encode($payload);
        if ($encoded === false || strlen($encoded) > self::MAX_BYTES) {
            return response()->json([
                'ok' => false,
                'message' => 'Isi dokumen terlalu besar. Ringkas teks lalu simpan kembali.',
            ], 400);
        }

        $user = $request->user();

        if ($docId !== null) {
            $existing = DB::table('perangkat_dokumen')
                ->where('id', $docId)
                ->where('user_id', $user->id)
                ->where('jenis', $data['jenis'])
                ->first();

            if (! $existing) {
                return response()->json([
                    'ok' => false,
                    'message' => 'Dokumen tidak ditemukan.',
                ], 404);
            }

            if ($data['jenis'] === 'modul') {
                $duplicate = DB::table('perangkat_dokumen')
                    ->where('user_id', $user->id)
                    ->where('jenis', $data['jenis'])
                    ->where('tahun_pelajaran', $data['tahunPelajaran'])
                    ->where('semester', $data['semester'])
                    ->where('mapel', $data['mapel'])
                    ->where('kelas', $data['kelas'])
                    ->where('judul', $judul)
                    ->where('id', '!=', $docId)
                    ->exists();

                if ($duplicate) {
                    return response()->json([
                        'ok' => false,
                        'message' => 'Topik / judul modul sudah digunakan oleh modul lain.',
                    ], 422);
                }
            }

            DB::table('perangkat_dokumen')->where('id', $existing->id)->update([
                'nama_guru' => (string) $user->nama,
                'tahun_pelajaran' => $data['tahunPelajaran'],
                'semester' => $data['semester'],
                'mapel' => $data['mapel'],
                'kelas' => $data['kelas'],
                'fase' => (string) ($existing->fase ?: 'D'),
                'judul' => $judul,
                'data' => $encoded,
                'updated_at' => now(),
            ]);
            $id = (int) $existing->id;
        } else {
            $existing = DB::table('perangkat_dokumen')
                ->where('user_id', $user->id)
                ->where('jenis', $data['jenis'])
                ->where('tahun_pelajaran', $data['tahunPelajaran'])
                ->where('semester', $data['semester'])
                ->where('mapel', $data['mapel'])
                ->where('kelas', $data['kelas'])
                ->where('judul', $judul)
                ->first();

            if ($existing) {
                DB::table('perangkat_dokumen')->where('id', $existing->id)->update([
                    'nama_guru' => (string) $user->nama,
                    'fase' => (string) ($existing->fase ?: 'D'),
                    'data' => $encoded,
                    'updated_at' => now(),
                ]);
                $id = (int) $existing->id;
            } else {
                $id = DB::table('perangkat_dokumen')->insertGetId([
                    'user_id' => $user->id,
                    'nama_guru' => (string) $user->nama,
                    'jenis' => $data['jenis'],
                    'tahun_pelajaran' => $data['tahunPelajaran'],
                    'semester' => $data['semester'],
                    'mapel' => $data['mapel'],
                    'kelas' => $data['kelas'],
                    'fase' => 'D',
                    'judul' => $judul,
                    'data' => $encoded,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }

        return response()->json([
            'ok' => true,
            'id' => $id,
            'message' => match ($data['jenis']) {
                'atp' => 'CP & ATP berhasil disimpan.',
                'kktp' => 'KKTP berhasil disimpan.',
                default => 'Modul Ajar berhasil disimpan.',
            },
        ], $existing ? 200 : 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $docId = Api::parseId($id);
        if (! $docId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $affected = DB::table('perangkat_dokumen')
            ->where('id', $docId)
            ->where('user_id', $request->user()->id)
            ->delete();

        if ($affected === 0) {
            return response()->json(['ok' => false, 'message' => 'Dokumen tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Dokumen berhasil dihapus.',
        ]);
    }

    /**
     * @return array{jenis:string, tahunPelajaran:string, semester:string, mapel:string, kelas:string}
     */
    private function identity(Request $request): array
    {
        return $request->validate([
            'jenis' => ['required', 'in:atp,modul,kktp'],
            'tahunPelajaran' => ['required', 'string', 'max:30'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'mapel' => ['required', 'string', 'max:120'],
            'kelas' => ['required', 'string', 'max:50'],
        ], [
            'jenis.required' => 'Jenis dokumen tidak dikenali.',
            'tahunPelajaran.required' => 'Tahun pelajaran wajib dipilih.',
            'semester.required' => 'Semester wajib dipilih.',
            'mapel.required' => 'Mata pelajaran wajib dipilih.',
            'kelas.required' => 'Kelas wajib dipilih.',
        ]);
    }

    /**
     * Hanya kolom yang dikenal yang disimpan, agar data lama/asing tidak
     * ikut masuk dan merusak tampilan dokumen.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function sanitize(string $jenis, array $data): array
    {
        if ($jenis === 'atp') {
            return [
                'items' => $this->items($data['items'] ?? [], fn (array $item) => [
                    'elemen' => $this->text($item['elemen'] ?? '', 150),
                    'capaianPembelajaran' => RichText::sanitize($item['capaianPembelajaran'] ?? '', 10000),
                    'tujuanPembelajaran' => RichText::sanitize($item['tujuanPembelajaran'] ?? '', 10000),
                    'alokasiJp' => $this->int($item['alokasiJp'] ?? 0, 0, 200),
                    'keterangan' => $this->text($item['keterangan'] ?? '', 1000),
                ]),
            ];
        }

        if ($jenis === 'kktp') {
            return [
                'items' => $this->items($data['items'] ?? [], fn (array $item) => [
                    'tujuanPembelajaran' => RichText::sanitize($item['tujuanPembelajaran'] ?? '', 10000),
                    'kriteria' => RichText::sanitize($item['kriteria'] ?? '', 10000),
                    'perluBimbingan' => RichText::sanitize($item['perluBimbingan'] ?? '', 6000),
                    'cukup' => RichText::sanitize($item['cukup'] ?? '', 6000),
                    'baik' => RichText::sanitize($item['baik'] ?? '', 6000),
                    'sangatBaik' => RichText::sanitize($item['sangatBaik'] ?? '', 6000),
                    'tindakLanjut' => $this->text($item['tindakLanjut'] ?? '', 1000),
                ]),
            ];
        }

        $plainFields = [
            'alokasiWaktu' => 150,
            'jumlahPertemuan' => 150,
        ];

        $richFields = [
            'kompetensiAwal' => 15000,
            'profilPelajar' => 15000,
            'saranaPrasarana' => 15000,
            'targetPesertaDidik' => 15000,
            'modelPembelajaran' => 15000,
            'tujuanPembelajaran' => 15000,
            'pemahamanBermakna' => 15000,
            'pertanyaanPemantik' => 15000,
            'kegiatanPendahuluan' => 15000,
            'kegiatanInti' => 30000,
            'kegiatanPenutup' => 15000,
            'asesmen' => 15000,
            'pengayaan' => 15000,
            'remedial' => 15000,
            'refleksi' => 15000,
            'lampiranLkpd' => 30000,
            'lampiranBahan' => 30000,
            'glosarium' => 15000,
            'daftarPustaka' => 15000,
        ];

        $result = [];
        foreach ($plainFields as $key => $max) {
            $result[$key] = $this->text($data[$key] ?? '', $max);
        }
        foreach ($richFields as $key => $max) {
            $result[$key] = RichText::sanitize($data[$key] ?? '', $max);
        }

        return $result;
    }

    /**
     * @param  list<array<string, mixed>>|mixed  $raw
     * @return list<array<string, mixed>>
     */
    private function items(mixed $raw, callable $map): array
    {
        if (! is_array($raw)) {
            return [];
        }

        $items = array_values(array_filter($raw, 'is_array'));

        return array_map($map, array_slice($items, 0, 200));
    }

    private function text(mixed $value, int $max): string
    {
        $text = is_scalar($value) ? (string) $value : '';
        $text = trim($text);

        return mb_substr($text, 0, $max);
    }

    private function int(mixed $value, int $min, int $max): int
    {
        $number = is_numeric($value) ? (int) $value : 0;

        return max($min, min($max, $number));
    }

    /**
     * Salin perangkat master madrasah (milik akun admin) ke akun guru saat guru
     * pertama kali membuka CP & ATP, KKTP, atau Modul Ajar mapel yang diampunya.
     *
     * @return \Illuminate\Support\Collection<int, object>
     */
    private function cloneFromMaster(
        object $user,
        string $jenis,
        string $tahunPelajaran,
        string $semester,
        string $mapel,
        string $kelas,
    ) {
        $masterRows = DB::table('perangkat_dokumen as d')
            ->join('users as u', 'u.id', '=', 'd.user_id')
            ->where('u.role', 'admin')
            ->where('d.jenis', $jenis)
            ->where('d.tahun_pelajaran', $tahunPelajaran)
            ->where('d.semester', $semester)
            ->where('d.mapel', $mapel)
            ->where('d.kelas', $kelas)
            ->select('d.*')
            ->orderBy('d.id')
            ->get();

        if ($masterRows->isEmpty()) {
            return collect();
        }

        return DB::transaction(function () use ($user, $jenis, $tahunPelajaran, $semester, $mapel, $kelas, $masterRows) {
            $existing = DB::table('perangkat_dokumen')
                ->where('user_id', $user->id)
                ->where('jenis', $jenis)
                ->where('tahun_pelajaran', $tahunPelajaran)
                ->where('semester', $semester)
                ->where('mapel', $mapel)
                ->where('kelas', $kelas)
                ->orderBy('id')
                ->get();

            if ($existing->isNotEmpty()) {
                return $existing;
            }

            $now = now();
            foreach ($masterRows as $row) {
                DB::table('perangkat_dokumen')->insert([
                    'user_id' => $user->id,
                    'nama_guru' => (string) $user->nama,
                    'jenis' => (string) $row->jenis,
                    'tahun_pelajaran' => (string) $row->tahun_pelajaran,
                    'semester' => (string) $row->semester,
                    'mapel' => (string) $row->mapel,
                    'kelas' => (string) $row->kelas,
                    'fase' => (string) ($row->fase ?: 'D'),
                    'judul' => (string) ($row->judul ?? ''),
                    'data' => (string) $row->data,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            return DB::table('perangkat_dokumen')
                ->where('user_id', $user->id)
                ->where('jenis', $jenis)
                ->where('tahun_pelajaran', $tahunPelajaran)
                ->where('semester', $semester)
                ->where('mapel', $mapel)
                ->where('kelas', $kelas)
                ->orderBy('id')
                ->get();
        });
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(object $row): array
    {
        $data = json_decode((string) $row->data, true);

        return [
            'id' => (int) $row->id,
            'jenis' => (string) $row->jenis,
            'judul' => (string) $row->judul,
            'tahunPelajaran' => (string) $row->tahun_pelajaran,
            'semester' => (string) $row->semester,
            'mapel' => (string) $row->mapel,
            'kelas' => (string) $row->kelas,
            'fase' => (string) $row->fase,
            'data' => is_array($data) ? $data : [],
            'updatedAt' => (string) ($row->updated_at ?? ''),
        ];
    }
}
