<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class SiswaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $kelas = trim((string) $request->query('kelas', ''));
        $statusParam = trim((string) $request->query('status', ''));
        $isAdminEndpoint = $request->is('api/admin/*');

        $query = DB::table('siswa')->select([
            'id', 'kelas', 'nis', 'nisn', 'nama', 'jk',
            'tempat_lahir', 'tanggal_lahir', 'status', 'foto_url', 'tahun_pelajaran',
        ]);

        // Data siswa mengikuti tahun pelajaran yang dipilih, default periode aktif admin.
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $query->where('tahun_pelajaran', $reqTahun !== '' ? $reqTahun : PeriodeAktif::tahun());

        if ($kelas !== '') {
            $query->where('kelas', $kelas);
        }

        if ($isAdminEndpoint) {
            if ($statusParam !== '' && in_array($statusParam, Api::SISWA_STATUSES, true)) {
                $query->where('status', $statusParam);
            }
        } else {
            // Endpoint non-admin hanya boleh menampilkan siswa berstatus Aktif.
            $query->where('status', 'Aktif');
        }

        $rows = $kelas !== ''
            ? $query->orderBy('nama')->get()
            : $query->orderBy('kelas')->orderBy('nama')->get();

        return response()->json([
            'ok' => true,
            'items' => $rows->map(fn ($row) => Api::siswa($row))->all(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $user = $request->user();

        if (! $user->isAdmin() && ! $this->isWaliKelas($user, $data['kelas'])) {
            return response()->json([
                'ok' => false,
                'message' => 'Hanya admin atau wali kelas terkait yang dapat menambahkan data siswa.',
            ], 403);
        }

        $id = DB::table('siswa')->insertGetId([
            'kelas' => $data['kelas'],
            'nis' => ($data['nis'] ?? '') ?: '-',
            'nisn' => $data['nisn'] ?? '',
            'nama' => $data['nama'],
            'jk' => $data['jk'] ?? 'L',
            'tempat_lahir' => $data['tempatLahir'] ?? '',
            'tanggal_lahir' => $data['tanggalLahir'] ?? '',
            'status' => $data['status'] ?? 'Aktif',
            'foto_url' => $data['fotoUrl'] ?? '',
            'tahun_pelajaran' => PeriodeAktif::tahun(),
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'id' => $id,
            'message' => sprintf('Siswa "%s" berhasil ditambahkan ke kelas %s.', $data['nama'], $data['kelas']),
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json([
                'ok' => false,
                'message' => 'Hanya admin yang dapat mengubah data siswa.',
            ], 403);
        }

        $siswaId = Api::parseId($id);
        if (! $siswaId) {
            return response()->json(['ok' => false, 'message' => 'ID siswa tidak valid.'], 400);
        }

        $data = $this->validated($request);

        $affected = DB::table('siswa')->where('id', $siswaId)->update([
            'kelas' => $data['kelas'],
            'nis' => ($data['nis'] ?? '') ?: '-',
            'nisn' => $data['nisn'] ?? '',
            'nama' => $data['nama'],
            'jk' => $data['jk'] ?? 'L',
            'tempat_lahir' => $data['tempatLahir'] ?? '',
            'tanggal_lahir' => $data['tanggalLahir'] ?? '',
            'status' => $data['status'] ?? 'Aktif',
            'foto_url' => $data['fotoUrl'] ?? '',
        ]);

        if ($affected === 0) {
            return response()->json(['ok' => false, 'message' => 'Data siswa tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Data siswa "%s" berhasil diperbarui.', $data['nama']),
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        if (! $request->user()->isAdmin()) {
            return response()->json([
                'ok' => false,
                'message' => 'Hanya admin yang dapat menghapus data siswa.',
            ], 403);
        }

        $siswaId = Api::parseId($id);
        if (! $siswaId) {
            return response()->json(['ok' => false, 'message' => 'ID siswa tidak valid.'], 400);
        }

        if (DB::table('siswa')->where('id', $siswaId)->delete() === 0) {
            return response()->json(['ok' => false, 'message' => 'Data siswa tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Data siswa berhasil dihapus.',
        ]);
    }

    public function riwayat(Request $request): JsonResponse
    {
        $pg = Api::pagination($request);
        $jenis = trim((string) $request->query('jenis', ''));
        $search = trim((string) $request->query('q', ''));
        $siswaId = Api::parseId($request->query('siswaId'));

        $baseQuery = DB::table('siswa_riwayat as r')
            ->leftJoin('users as u', 'u.id', '=', 'r.actor_user_id');

        if ($jenis !== '') {
            $baseQuery->where('r.jenis', $jenis);
        }
        if ($siswaId) {
            $baseQuery->where('r.siswa_id', $siswaId);
        }
        if ($search !== '') {
            $like = '%'.$search.'%';
            $baseQuery->where(function ($q) use ($like) {
                $q->where('r.nama_siswa', 'like', $like)
                    ->orWhere('r.nis', 'like', $like)
                    ->orWhere('r.kelas_asal', 'like', $like)
                    ->orWhere('r.kelas_tujuan', 'like', $like);
            });
        }

        $total = (clone $baseQuery)->count();

        $rows = $baseQuery
            ->select([
                'r.id',
                'r.siswa_id',
                'r.nis',
                'r.nama_siswa',
                'r.jenis',
                'r.kelas_asal',
                'r.kelas_tujuan',
                'r.tahun_pelajaran',
                'r.keterangan',
                'r.created_at',
                'u.nama as actor_nama',
            ])
            ->orderByDesc('r.id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'siswaId' => $row->siswa_id ? (int) $row->siswa_id : null,
            'nis' => (string) ($row->nis ?? '-'),
            'namaSiswa' => (string) $row->nama_siswa,
            'jenis' => (string) $row->jenis,
            'kelasAsal' => (string) ($row->kelas_asal ?? ''),
            'kelasTujuan' => (string) ($row->kelas_tujuan ?? ''),
            'tahunPelajaran' => (string) ($row->tahun_pelajaran ?? ''),
            'keterangan' => (string) ($row->keterangan ?? ''),
            'actorNama' => (string) ($row->actor_nama ?? 'Admin'),
            'createdAt' => (string) ($row->created_at ?? ''),
        ])->all();

        return response()->json([
            'ok' => true,
            'items' => $items,
            'total' => $total,
            'page' => $pg['page'],
            'perPage' => $pg['perPage'],
        ]);
    }

    public function pindahKelas(Request $request): JsonResponse
    {
        $data = $request->validate([
            'siswaId' => ['required', 'integer', 'min:1'],
            'kelasTujuan' => ['required', 'string', 'max:50'],
            'tahunPelajaran' => ['nullable', 'string', 'max:30'],
            'keterangan' => ['nullable', 'string', 'max:255'],
        ], [
            'siswaId.required' => 'Siswa wajib dipilih.',
            'kelasTujuan.required' => 'Kelas tujuan wajib dipilih.',
        ]);

        $siswaId = (int) $data['siswaId'];
        $kelasTujuan = trim((string) $data['kelasTujuan']);
        $tahunPelajaran = trim((string) ($data['tahunPelajaran'] ?? ''));
        $keterangan = trim((string) ($data['keterangan'] ?? ''));
        $actorId = $request->user()?->id;

        $outcome = DB::transaction(function () use ($siswaId, $kelasTujuan, $tahunPelajaran, $keterangan, $actorId) {
            $student = DB::table('siswa')->where('id', $siswaId)->lockForUpdate()->first();
            if (! $student) {
                return ['error' => 'Data siswa tidak ditemukan.', 'code' => 404];
            }
            if (($student->status ?? 'Aktif') !== 'Aktif') {
                return ['error' => 'Hanya siswa berstatus Aktif yang dapat dipindahkan kelas.', 'code' => 400];
            }
            if ((string) $student->kelas === $kelasTujuan) {
                return ['error' => 'Kelas tujuan tidak boleh sama dengan kelas asal.', 'code' => 400];
            }

            DB::table('siswa')->where('id', $siswaId)->update(['kelas' => $kelasTujuan]);

            DB::table('siswa_riwayat')->insert([
                'siswa_id' => $siswaId,
                'nis' => (string) ($student->nis ?? '-'),
                'nama_siswa' => (string) $student->nama,
                'jenis' => 'pindah_kelas',
                'kelas_asal' => (string) $student->kelas,
                'kelas_tujuan' => $kelasTujuan,
                'tahun_pelajaran' => $tahunPelajaran,
                'keterangan' => $keterangan,
                'actor_user_id' => $actorId,
                'created_at' => now(),
            ]);

            return [
                'nama' => (string) $student->nama,
                'kelasAsal' => (string) $student->kelas,
            ];
        });

        if (isset($outcome['error'])) {
            return response()->json(['ok' => false, 'message' => $outcome['error']], $outcome['code']);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf(
                'Siswa "%s" berhasil dipindahkan dari %s ke %s.',
                $outcome['nama'],
                $outcome['kelasAsal'],
                $kelasTujuan,
            ),
        ]);
    }

    public function naikKelas(Request $request): JsonResponse
    {
        $data = $request->validate([
            'siswaIds' => ['required', 'array', 'min:1'],
            'siswaIds.*' => ['integer', 'min:1', 'distinct'],
            'mode' => ['required', 'in:naik_kelas,lulus'],
            'kelasTujuan' => ['nullable', 'string', 'max:50'],
            'tahunPelajaran' => ['nullable', 'string', 'max:30'],
            'keterangan' => ['nullable', 'string', 'max:255'],
        ], [
            'siswaIds.required' => 'Pilih minimal 1 siswa terlebih dahulu.',
            'siswaIds.min' => 'Pilih minimal 1 siswa terlebih dahulu.',
            'mode.required' => 'Mode proses kenaikan/kelulusan wajib dipilih.',
        ]);

        $mode = (string) $data['mode'];
        $kelasTujuan = trim((string) ($data['kelasTujuan'] ?? ''));
        if ($mode === 'naik_kelas' && $kelasTujuan === '') {
            return response()->json(['ok' => false, 'message' => 'Kelas tujuan wajib dipilih untuk kenaikan kelas.'], 422);
        }

        $siswaIds = array_map('intval', $data['siswaIds']);
        $tahunPelajaran = trim((string) ($data['tahunPelajaran'] ?? ''));
        $keterangan = trim((string) ($data['keterangan'] ?? ''));
        $actorId = $request->user()?->id;

        $result = DB::transaction(function () use ($siswaIds, $mode, $kelasTujuan, $tahunPelajaran, $keterangan, $actorId) {
            $students = DB::table('siswa')
                ->whereIn('id', $siswaIds)
                ->lockForUpdate()
                ->get();

            $updatedCount = 0;
            $skippedCount = 0;

            foreach ($students as $student) {
                if (($student->status ?? 'Aktif') !== 'Aktif') {
                    $skippedCount++;
                    continue;
                }
                if ($mode === 'naik_kelas' && (string) $student->kelas === $kelasTujuan) {
                    $skippedCount++;
                    continue;
                }

                if ($mode === 'lulus') {
                    DB::table('siswa')->where('id', $student->id)->update(['status' => 'Alumni']);
                } else {
                    DB::table('siswa')->where('id', $student->id)->update(['kelas' => $kelasTujuan]);
                }

                DB::table('siswa_riwayat')->insert([
                    'siswa_id' => (int) $student->id,
                    'nis' => (string) ($student->nis ?? '-'),
                    'nama_siswa' => (string) $student->nama,
                    'jenis' => $mode,
                    'kelas_asal' => (string) $student->kelas,
                    'kelas_tujuan' => $mode === 'lulus' ? 'Alumni' : $kelasTujuan,
                    'tahun_pelajaran' => $tahunPelajaran,
                    'keterangan' => $keterangan,
                    'actor_user_id' => $actorId,
                    'created_at' => now(),
                ]);

                $updatedCount++;
            }

            return ['updatedCount' => $updatedCount, 'skippedCount' => $skippedCount];
        });

        if ($result['updatedCount'] === 0) {
            return response()->json([
                'ok' => false,
                'message' => 'Tidak ada siswa aktif yang memenuhi syarat untuk diproses.',
            ], 400);
        }

        $actionLabel = $mode === 'lulus'
            ? 'diluluskan menjadi Alumni'
            : sprintf('dinaikkan ke kelas %s', $kelasTujuan);

        return response()->json([
            'ok' => true,
            'updatedCount' => $result['updatedCount'],
            'skippedCount' => $result['skippedCount'],
            'message' => sprintf('%d siswa berhasil %s.', $result['updatedCount'], $actionLabel),
        ]);
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $siswaId = Api::parseId($id);
        if (! $siswaId) {
            return response()->json(['ok' => false, 'message' => 'ID siswa tidak valid.'], 400);
        }

        $data = $request->validate([
            'status' => ['required', 'in:Aktif,Mutasi,Alumni'],
            'kelas' => ['nullable', 'string', 'max:50'],
            'tahunPelajaran' => ['nullable', 'string', 'max:30'],
            'keterangan' => ['nullable', 'string', 'max:255'],
        ], [
            'status.required' => 'Status siswa wajib dipilih.',
            'status.in' => 'Status siswa tidak valid.',
        ]);

        $nextStatus = (string) $data['status'];
        $nextKelas = trim((string) ($data['kelas'] ?? ''));
        $tahunPelajaran = trim((string) ($data['tahunPelajaran'] ?? ''));
        $keterangan = trim((string) ($data['keterangan'] ?? ''));
        $actorId = $request->user()?->id;

        $outcome = DB::transaction(function () use ($siswaId, $nextStatus, $nextKelas, $tahunPelajaran, $keterangan, $actorId) {
            $student = DB::table('siswa')->where('id', $siswaId)->lockForUpdate()->first();
            if (! $student) {
                return ['error' => 'Data siswa tidak ditemukan.', 'code' => 404];
            }

            $targetKelas = ($nextStatus === 'Aktif' && $nextKelas !== '') ? $nextKelas : (string) $student->kelas;
            DB::table('siswa')->where('id', $siswaId)->update([
                'status' => $nextStatus,
                'kelas' => $targetKelas,
            ]);

            $jenis = match ($nextStatus) {
                'Alumni' => 'lulus',
                'Mutasi' => 'mutasi',
                default => 'aktif_kembali',
            };

            DB::table('siswa_riwayat')->insert([
                'siswa_id' => $siswaId,
                'nis' => (string) ($student->nis ?? '-'),
                'nama_siswa' => (string) $student->nama,
                'jenis' => $jenis,
                'kelas_asal' => (string) $student->kelas,
                'kelas_tujuan' => $nextStatus === 'Aktif' ? $targetKelas : $nextStatus,
                'tahun_pelajaran' => $tahunPelajaran,
                'keterangan' => $keterangan,
                'actor_user_id' => $actorId,
                'created_at' => now(),
            ]);

            return ['nama' => (string) $student->nama];
        });

        if (isset($outcome['error'])) {
            return response()->json(['ok' => false, 'message' => $outcome['error']], $outcome['code']);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Status siswa "%s" berhasil diubah menjadi %s.', $outcome['nama'], $nextStatus),
        ]);
    }

    public function import(Request $request): JsonResponse
    {
        $rawRows = $request->input('rows');
        if (! is_array($rawRows) || $rawRows === []) {
            return response()->json([
                'ok' => false,
                'message' => 'Tidak ada baris data siswa yang dikirim.',
            ], 400);
        }
        if (count($rawRows) > 500) {
            return response()->json([
                'ok' => false,
                'message' => 'Maksimal 500 data siswa per unggahan.',
            ], 400);
        }

        $inserted = 0;
        $skipped = 0;
        $rules = $this->validationRules();

        DB::transaction(function () use ($rawRows, $rules, &$inserted, &$skipped) {
            $existingNis = DB::table('siswa')
                ->where('nis', '!=', '')
                ->where('nis', '!=', '-')
                ->pluck('nis')
                ->map(fn ($v) => strtolower(trim((string) $v)))
                ->flip()
                ->all();
            $existingNisn = DB::table('siswa')
                ->where('nisn', '!=', '')
                ->pluck('nisn')
                ->map(fn ($v) => strtolower(trim((string) $v)))
                ->flip()
                ->all();

            foreach ($rawRows as $raw) {
                $validator = Validator::make(is_array($raw) ? $raw : [], $rules);
                if ($validator->fails()) {
                    $skipped++;
                    continue;
                }

                $data = $validator->validated();
                $nis = trim((string) ($data['nis'] ?? ''));
                $nisn = trim((string) ($data['nisn'] ?? ''));
                $nisKey = strtolower($nis);
                $nisnKey = strtolower($nisn);

                if (($nisKey !== '' && $nisKey !== '-' && isset($existingNis[$nisKey]))
                    || ($nisnKey !== '' && isset($existingNisn[$nisnKey]))) {
                    $skipped++;
                    continue;
                }

                DB::table('siswa')->insert([
                    'kelas' => trim((string) $data['kelas']),
                    'nis' => $nis !== '' ? $nis : '-',
                    'nisn' => $nisn,
                    'nama' => trim((string) $data['nama']),
                    'jk' => $data['jk'] ?? 'L',
                    'tempat_lahir' => trim((string) ($data['tempatLahir'] ?? '')),
                    'tanggal_lahir' => trim((string) ($data['tanggalLahir'] ?? '')),
                    'status' => $data['status'] ?? 'Aktif',
                    'foto_url' => trim((string) ($data['fotoUrl'] ?? '')),
                    'tahun_pelajaran' => PeriodeAktif::tahun(),
                    'created_at' => now(),
                ]);

                if ($nisKey !== '' && $nisKey !== '-') {
                    $existingNis[$nisKey] = true;
                }
                if ($nisnKey !== '') {
                    $existingNisn[$nisnKey] = true;
                }
                $inserted++;
            }
        });

        $msg = sprintf('%d data siswa berhasil diimpor', $inserted);
        if ($skipped > 0) {
            $msg .= sprintf(', %d baris dilewati (tidak valid atau NIS/NISN sudah terdaftar)', $skipped);
        }

        return response()->json([
            'ok' => true,
            'message' => $msg.'.',
            'inserted' => $inserted,
            'skipped' => $skipped,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate($this->validationRules(), [
            'kelas.required' => 'Kelas wajib diisi.',
            'nama.required' => 'Nama siswa wajib diisi.',
            'nama.min' => 'Nama siswa wajib diisi.',
            'fotoUrl.regex' => 'Foto siswa harus berupa URL http(s):// atau path lokal berawalan /.',
        ]);
    }

    private function isWaliKelas(object $user, string $kelas): bool
    {
        $target = mb_strtolower(trim($kelas));
        if ($target === '') {
            return false;
        }

        foreach (Api::kelasBinaanNames($user) as $binaan) {
            if (mb_strtolower(trim($binaan)) === $target) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array<string, array<int, string>>
     */
    private function validationRules(): array
    {
        return [
            'kelas' => ['required', 'string', 'max:50'],
            'nis' => ['nullable', 'string', 'max:40'],
            'nisn' => ['nullable', 'string', 'max:40'],
            'nama' => ['required', 'string', 'min:2', 'max:150'],
            'jk' => ['nullable', 'in:L,P'],
            'tempatLahir' => ['nullable', 'string', 'max:100'],
            'tanggalLahir' => ['nullable', 'string', 'max:30'],
            'status' => ['nullable', 'in:Aktif,Mutasi,Alumni'],
            'fotoUrl' => Api::safePhotoUrlRules(),
        ];
    }
}
