<?php

namespace App\Http\Controllers;

use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PerangkatController extends Controller
{
    private const JENIS = ['atp', 'modul', 'kktp'];

    private const MAX_BYTES = 200000;

    public function index(Request $request): JsonResponse
    {
        $data = $this->identity($request);

        $rows = DB::table('perangkat_dokumen')
            ->where('user_id', $request->user()->id)
            ->where('jenis', $data['jenis'])
            ->where('tahun_pelajaran', $data['tahunPelajaran'])
            ->where('semester', $data['semester'])
            ->where('mapel', $data['mapel'])
            ->where('kelas', $data['kelas'])
            ->orderBy('id')
            ->get();

        return response()->json([
            'ok' => true,
            'items' => $rows->map(fn ($row) => $this->payload($row))->all(),
        ]);
    }

    public function save(Request $request): JsonResponse
    {
        $data = $this->identity($request);
        $data += $request->validate([
            'judul' => ['nullable', 'string', 'max:200'],
            'data' => ['required', 'array'],
        ], [
            'data.required' => 'Isi dokumen wajib diisi.',
        ]);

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
                'fase' => 'D',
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
                    'capaianPembelajaran' => $this->text($item['capaianPembelajaran'] ?? '', 5000),
                    'tujuanPembelajaran' => $this->text($item['tujuanPembelajaran'] ?? '', 5000),
                    'alokasiJp' => $this->int($item['alokasiJp'] ?? 0, 0, 200),
                    'keterangan' => $this->text($item['keterangan'] ?? '', 1000),
                ]),
            ];
        }

        if ($jenis === 'kktp') {
            return [
                'items' => $this->items($data['items'] ?? [], fn (array $item) => [
                    'tujuanPembelajaran' => $this->text($item['tujuanPembelajaran'] ?? '', 5000),
                    'kriteria' => $this->text($item['kriteria'] ?? '', 5000),
                    'perluBimbingan' => $this->text($item['perluBimbingan'] ?? '', 3000),
                    'cukup' => $this->text($item['cukup'] ?? '', 3000),
                    'baik' => $this->text($item['baik'] ?? '', 3000),
                    'sangatBaik' => $this->text($item['sangatBaik'] ?? '', 3000),
                    'tindakLanjut' => $this->text($item['tindakLanjut'] ?? '', 1000),
                ]),
            ];
        }

        $fields = [
            'alokasiWaktu' => 150,
            'jumlahPertemuan' => 150,
            'kompetensiAwal' => 10000,
            'profilPelajar' => 10000,
            'saranaPrasarana' => 10000,
            'targetPesertaDidik' => 10000,
            'modelPembelajaran' => 10000,
            'tujuanPembelajaran' => 10000,
            'pemahamanBermakna' => 10000,
            'pertanyaanPemantik' => 10000,
            'kegiatanPendahuluan' => 10000,
            'kegiatanInti' => 20000,
            'kegiatanPenutup' => 10000,
            'asesmen' => 10000,
            'pengayaan' => 10000,
            'remedial' => 10000,
            'refleksi' => 10000,
            'lampiranLkpd' => 20000,
            'lampiranBahan' => 20000,
            'glosarium' => 10000,
            'daftarPustaka' => 10000,
        ];

        $result = [];
        foreach ($fields as $key => $max) {
            $result[$key] = $this->text($data[$key] ?? '', $max);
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
