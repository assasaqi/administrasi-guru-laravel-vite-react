<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PresensiController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $pg = Api::pagination($request);

        $baseQuery = DB::table('presensi_siswa')->where('user_id', $user->id);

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
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'tanggal' => (string) $row->tanggal,
            'mapel' => (string) $row->mapel,
            'kelas' => (string) $row->kelas,
            'jamKe' => (string) $row->jam_ke,
            'total' => (int) $row->total,
            'hadir' => (int) $row->hadir,
            'sakit' => (int) $row->sakit,
            'izin' => (int) $row->izin,
            'alpa' => (int) $row->alpa,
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
        $data = $this->validated($request);
        $user = $request->user();
        [$summary, $detailRows] = $this->summarize($data);

        $presensiId = DB::transaction(function () use ($data, $user, $summary, $detailRows) {
            $id = DB::table('presensi_siswa')->insertGetId([
                'user_id' => $user->id,
                'username' => $user->username,
                'nama_guru' => $user->nama,
                'tanggal' => $data['tanggal'],
                'mapel' => $user->mapel ?: '-',
                'kelas' => $data['kelas'],
                'jam_ke' => $data['jamKe'],
                'total' => $summary['total'],
                'hadir' => $summary['hadir'],
                'sakit' => $summary['sakit'],
                'izin' => $summary['izin'],
                'alpa' => $summary['alpa'],
                'keterangan' => $summary['ringkasan'],
                'created_at' => now(),
            ]);

            $this->insertDetails($id, $user->id, $data, $detailRows);

            return $id;
        });

        return response()->json([
            'ok' => true,
            'message' => sprintf(
                'Presensi %s berhasil disimpan (%d/%d hadir).',
                $data['kelas'],
                $summary['hadir'],
                $summary['total'],
            ),
        ], 201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $presensiId = Api::parseId($id);
        if (! $presensiId) {
            return response()->json(['ok' => false, 'message' => 'ID presensi tidak valid.'], 400);
        }

        $user = $request->user();
        $sum = DB::table('presensi_siswa')
            ->select(['id', 'tanggal', 'kelas', 'jam_ke'])
            ->where('id', $presensiId)
            ->where('user_id', $user->id)
            ->first();

        if (! $sum) {
            return response()->json(['ok' => false, 'message' => 'Data presensi tidak ditemukan.'], 404);
        }

        $kelas = (string) $sum->kelas;
        $students = DB::table('siswa')
            ->select(['id', 'kelas', 'nis', 'nama', 'jk', 'status'])
            ->where('kelas', $kelas)
            ->where('tahun_pelajaran', PeriodeAktif::tahun())
            ->orderBy('nama')
            ->get();

        $details = DB::table('detail_presensi_siswa')
            ->select(['nis', 'nama_siswa', 'status', 'catatan'])
            ->where('presensi_id', $presensiId)
            ->get();

        $detailMap = [];
        foreach ($details as $detail) {
            $code = in_array($detail->status, ['S', 'I', 'A'], true) ? $detail->status : 'H';
            $detailMap[$detail->nis.'|'.$detail->nama_siswa] = [
                'status' => $code,
                'catatan' => (string) ($detail->catatan ?? ''),
            ];
        }

        $studentsPayload = $students
            ->filter(function ($student) use ($detailMap) {
                $status = (string) ($student->status ?? 'Aktif');
                $key = $student->nis.'|'.$student->nama;

                return $status === 'Aktif' || isset($detailMap[$key]);
            })
            ->map(function ($student) use ($detailMap) {
                $saved = $detailMap[$student->nis.'|'.$student->nama] ?? null;

                return [
                    'id' => (int) $student->id,
                    'kelas' => (string) $student->kelas,
                    'nis' => (string) $student->nis,
                    'nama' => (string) $student->nama,
                    'jk' => $student->jk === 'P' ? 'P' : 'L',
                    'status' => $saved['status'] ?? 'H',
                    'catatan' => $saved['catatan'] ?? '',
                ];
            })
            ->values()
            ->all();

        return response()->json([
            'ok' => true,
            'id' => (int) $sum->id,
            'tanggal' => (string) $sum->tanggal,
            'kelas' => $kelas,
            'jamKe' => (string) $sum->jam_ke,
            'students' => $studentsPayload,
        ]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $presensiId = Api::parseId($id);
        if (! $presensiId) {
            return response()->json(['ok' => false, 'message' => 'ID presensi tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $user = $request->user();
        [$summary, $detailRows] = $this->summarize($data);

        $updated = DB::transaction(function () use ($presensiId, $user, $data, $summary, $detailRows) {
            DB::table('presensi_siswa')
                ->where('id', $presensiId)
                ->where('user_id', $user->id)
                ->update([
                    'tanggal' => $data['tanggal'],
                    'nama_guru' => $user->nama,
                    'mapel' => $user->mapel ?: '-',
                    'kelas' => $data['kelas'],
                    'jam_ke' => $data['jamKe'],
                    'total' => $summary['total'],
                    'hadir' => $summary['hadir'],
                    'sakit' => $summary['sakit'],
                    'izin' => $summary['izin'],
                    'alpa' => $summary['alpa'],
                    'keterangan' => $summary['ringkasan'],
                ]);

            // MySQL mengembalikan 0 baris terdampak bila nilainya sama persis.
            if (! DB::table('presensi_siswa')->where('id', $presensiId)->where('user_id', $user->id)->exists()) {
                return false;
            }

            DB::table('detail_presensi_siswa')->where('presensi_id', $presensiId)->delete();
            $this->insertDetails($presensiId, $user->id, $data, $detailRows);

            return true;
        });

        if (! $updated) {
            return response()->json(['ok' => false, 'message' => 'Data presensi tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf(
                'Presensi %s berhasil diperbarui (%d/%d hadir).',
                $data['kelas'],
                $summary['hadir'],
                $summary['total'],
            ),
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $presensiId = Api::parseId($id);
        if (! $presensiId) {
            return response()->json(['ok' => false, 'message' => 'ID presensi tidak valid.'], 400);
        }

        $user = $request->user();
        if (DB::table('presensi_siswa')->where('id', $presensiId)->where('user_id', $user->id)->delete() === 0) {
            return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Data presensi berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'tanggal' => ['required', 'string', 'max:20'],
            'kelas' => ['required', 'string', 'max:50'],
            'jamKe' => ['required', 'string', 'max:80'],
            'entries' => ['required', 'array', 'min:1', 'max:200'],
            'entries.*.nis' => ['nullable', 'string', 'max:40'],
            'entries.*.nama' => ['required', 'string', 'max:150'],
            'entries.*.status' => ['required', 'in:H,S,I,A'],
            'entries.*.catatan' => ['nullable', 'string', 'max:255'],
        ], [
            'tanggal.required' => 'Tanggal wajib diisi.',
            'kelas.required' => 'Kelas wajib dipilih.',
            'jamKe.required' => 'Jam ke- wajib diisi.',
            'entries.required' => 'Daftar siswa kelas tidak boleh kosong.',
            'entries.min' => 'Daftar siswa kelas tidak boleh kosong.',
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: array<string, int|string>, 1: array<int, array<string, string>>}
     */
    private function summarize(array $data): array
    {
        $hadir = 0;
        $sakit = 0;
        $izin = 0;
        $alpa = 0;
        $notes = [];
        $detailRows = [];

        foreach ($data['entries'] as $entry) {
            $status = $entry['status'] ?? 'H';
            $nama = (string) $entry['nama'];
            $catatan = (string) ($entry['catatan'] ?? '');

            if ($status === 'S') {
                $sakit++;
                $notes[] = $nama.' (S'.($catatan !== '' ? ': '.$catatan : '').')';
            } elseif ($status === 'I') {
                $izin++;
                $notes[] = $nama.' (I'.($catatan !== '' ? ': '.$catatan : '').')';
            } elseif ($status === 'A') {
                $alpa++;
                $notes[] = $nama.' (A'.($catatan !== '' ? ': '.$catatan : '').')';
            } else {
                $hadir++;
            }

            $detailRows[] = [
                'nis' => (string) (($entry['nis'] ?? '') ?: '-'),
                'nama' => $nama,
                'status' => $status,
                'catatan' => $catatan,
            ];
        }

        return [
            [
                'hadir' => $hadir,
                'sakit' => $sakit,
                'izin' => $izin,
                'alpa' => $alpa,
                'total' => $hadir + $sakit + $izin + $alpa,
                'ringkasan' => count($notes) > 0 ? implode(', ', $notes) : 'Nihil',
            ],
            $detailRows,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  array<int, array<string, string>>  $detailRows
     */
    private function insertDetails(int $presensiId, int $userId, array $data, array $detailRows): void
    {
        $now = now();
        $rows = array_map(fn (array $row) => [
            'presensi_id' => $presensiId,
            'user_id' => $userId,
            'tanggal' => $data['tanggal'],
            'kelas' => $data['kelas'],
            'jam_ke' => $data['jamKe'],
            'nis' => $row['nis'],
            'nama_siswa' => $row['nama'],
            'status' => $row['status'],
            'catatan' => $row['catatan'],
        ], $detailRows);

        if ($rows !== []) {
            DB::table('detail_presensi_siswa')->insert($rows);
        }
    }
}
