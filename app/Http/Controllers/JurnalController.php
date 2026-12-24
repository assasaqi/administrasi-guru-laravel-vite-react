<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\JurnalText;
use App\Support\PeriodeAktif;
use App\Support\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class JurnalController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $showAll = $user->isAdmin() && $request->query('scope') === 'all';
        $pg = Api::pagination($request);

        $baseQuery = DB::table('jurnal_kbm')
            ->when(! $showAll, fn ($q) => $q->where('user_id', $user->id));

        $periode = PeriodeAktif::current();
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $reqSemester = trim((string) $request->query('semester', ''));
        $tahun = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $semester = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];
        $range = PeriodeAktif::dateRange($tahun, $semester);
        if ($range) {
            $baseQuery->whereBetween('tanggal', [$range['start'], $range['end']]);
        }

        $total = (clone $baseQuery)->count();
        $rows = $baseQuery
            ->orderBy('tanggal')
            ->orderBy('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        return response()->json([
            'ok' => true,
            'items' => $rows->map(fn ($row) => Api::jurnal($row))->all(),
            'total' => $total,
            'page' => $pg['page'],
            'perPage' => $pg['perPage'],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        $user = $request->user();
        $bahan = array_map(
            static fn ($item): string => JurnalText::rapikan((string) $item),
            $data['bahanAjar'] ?? []
        );
        if (! empty($data['bahanAjarLainnya'])) {
            $bahan[] = JurnalText::rapikan((string) $data['bahanAjarLainnya']);
        }

        $tidakHadir = Api::computeTidakHadir((int) ($data['totalSiswa'] ?? 0), (int) ($data['siswaHadir'] ?? 0));

        $id = DB::table('jurnal_kbm')->insertGetId([
            'user_id' => $user->id,
            'username' => $user->username,
            'nama_guru' => $user->nama,
            'tanggal' => $data['tanggal'],
            'mapel' => $data['mapel'] ?? '',
            'kelas' => $data['kelas'],
            'jam_ke' => implode(', ', $data['jamKe']),
            'tujuan_pembelajaran' => JurnalText::rapikan(RichText::sanitize($data['tujuanPembelajaran'], 10000)),
            'bahan_ajar' => implode(', ', $bahan),
            'lkpd' => JurnalText::rapikan((string) ($data['lkpd'] ?? '')),
            'tautan' => $data['tautan'] ?? '',
            'total_siswa' => (int) ($data['totalSiswa'] ?? 0),
            'siswa_hadir' => (int) ($data['siswaHadir'] ?? 0),
            'siswa_tidak_hadir' => $tidakHadir,
            'daftar_tidak_hadir' => JurnalText::rapikan((string) $data['daftarTidakHadir']),
            'status_keterlaksanaan' => $data['statusKeterlaksanaan'],
            'catatan_khusus' => JurnalText::rapikan((string) ($data['catatanKhusus'] ?? '')),
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'id' => $id,
            'message' => 'Jurnal mengajar harian berhasil disimpan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $jurnalId = Api::parseId($id);
        if (! $jurnalId) {
            return response()->json(['ok' => false, 'message' => 'ID jurnal tidak valid.'], 400);
        }

        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        $user = $request->user();
        $bahan = array_map(
            static fn ($item): string => JurnalText::rapikan((string) $item),
            $data['bahanAjar'] ?? []
        );
        if (! empty($data['bahanAjarLainnya'])) {
            $bahan[] = JurnalText::rapikan((string) $data['bahanAjarLainnya']);
        }

        $tidakHadir = Api::computeTidakHadir((int) ($data['totalSiswa'] ?? 0), (int) ($data['siswaHadir'] ?? 0));

        DB::table('jurnal_kbm')
            ->where('id', $jurnalId)
            ->where('user_id', $user->id)
            ->update([
                'tanggal' => $data['tanggal'],
                'mapel' => ($data['mapel'] ?? '') ?: ($user->isAdmin() ? '-' : ($user->mapel ?: '-')),
                'kelas' => $data['kelas'],
                'jam_ke' => implode(', ', $data['jamKe']),
                'tujuan_pembelajaran' => JurnalText::rapikan(RichText::sanitize($data['tujuanPembelajaran'], 10000)),
                'bahan_ajar' => implode(', ', $bahan),
                'lkpd' => JurnalText::rapikan((string) ($data['lkpd'] ?? '')),
                'tautan' => $data['tautan'] ?? '',
                'total_siswa' => (int) ($data['totalSiswa'] ?? 0),
                'siswa_hadir' => (int) ($data['siswaHadir'] ?? 0),
                'siswa_tidak_hadir' => $tidakHadir,
                'daftar_tidak_hadir' => JurnalText::rapikan((string) $data['daftarTidakHadir']),
                'status_keterlaksanaan' => $data['statusKeterlaksanaan'],
                'catatan_khusus' => JurnalText::rapikan((string) ($data['catatanKhusus'] ?? '')),
            ]);

        // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
        // Pastikan data benar-benar tidak ada sebelum mengembalikan 404.
        $exists = DB::table('jurnal_kbm')
            ->where('id', $jurnalId)
            ->where('user_id', $user->id)
            ->exists();

        if (! $exists) {
            return response()->json([
                'ok' => false,
                'message' => 'Data jurnal tidak ditemukan atau tidak memiliki izin.',
            ], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Jurnal mengajar berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $jurnalId = Api::parseId($id);
        if (! $jurnalId) {
            return response()->json(['ok' => false, 'message' => 'ID jurnal tidak valid.'], 400);
        }

        $user = $request->user();
        $query = DB::table('jurnal_kbm')->where('id', $jurnalId);
        if (! $user->isAdmin()) {
            $query->where('user_id', $user->id);
        }

        if ($query->delete() === 0) {
            return response()->json([
                'ok' => false,
                'message' => 'Data jurnal tidak ditemukan atau tidak memiliki izin.',
            ], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Entri jurnal berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    private function validated(Request $request): array|JsonResponse
    {
        $data = $request->validate([
            'tanggal' => ['required', 'string'],
            'mapel' => ['nullable', 'string'],
            'kelas' => ['required', 'string'],
            'jamKe' => ['required', 'array', 'min:1'],
            'jamKe.*' => ['required', 'string'],
            'tujuanPembelajaran' => ['required', 'string', 'min:2'],
            'bahanAjar' => ['nullable', 'array'],
            'bahanAjar.*' => ['string'],
            'bahanAjarLainnya' => ['nullable', 'string'],
            'lkpd' => ['nullable', 'string'],
            'tautan' => Api::httpUrlRules(),
            'totalSiswa' => ['nullable', 'integer', 'min:0'],
            'siswaHadir' => ['nullable', 'integer', 'min:0'],
            'daftarTidakHadir' => ['required', 'string'],
            'statusKeterlaksanaan' => ['required', 'string'],
            'catatanKhusus' => ['nullable', 'string'],
        ], [
            'tanggal.required' => 'Tanggal Pelaksanaan wajib diisi.',
            'kelas.required' => 'Kelas / Rombel wajib dipilih.',
            'jamKe.required' => 'Pilih minimal 1 Jam Pelajaran Ke-.',
            'jamKe.min' => 'Pilih minimal 1 Jam Pelajaran Ke-.',
            'tujuanPembelajaran.required' => 'Materi / TP yang diajarkan wajib diisi.',
            'tujuanPembelajaran.min' => 'Materi / TP yang diajarkan wajib diisi.',
            'tautan.regex' => 'Tautan dokumen harus berupa URL valid (diawali http:// atau https://).',
            'daftarTidakHadir.required' => 'Siswa Tidak Hadir wajib diisi (tulis "Nihil" jika hadir semua).',
            'statusKeterlaksanaan.required' => 'Status KBM wajib dipilih.',
        ]);

        $total = (int) ($data['totalSiswa'] ?? 0);
        $hadir = (int) ($data['siswaHadir'] ?? 0);
        if ($total !== 0 && $hadir > $total) {
            return response()->json([
                'ok' => false,
                'message' => 'Jumlah Siswa Hadir tidak boleh melebihi Jumlah Total Siswa.',
            ], 400);
        }

        return $data;
    }
}
