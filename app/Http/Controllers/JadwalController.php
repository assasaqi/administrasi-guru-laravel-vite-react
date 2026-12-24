<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\JadwalConflict;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class JadwalController extends Controller
{
    private const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $periode = PeriodeAktif::current();
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $reqSemester = trim((string) $request->query('semester', ''));
        $tahun = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $semester = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];

        $query = DB::table('jadwal_mengajar')
            ->select(['id', 'guru_nama', 'hari', 'jam_ke', 'kelas', 'mapel', 'keterangan', 'tahun_pelajaran', 'semester'])
            ->where('tahun_pelajaran', $tahun)
            ->where('semester', $semester)
            ->orderByRaw("CASE hari WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3 WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7 END")
            ->orderBy('jam_ke')
            ->orderBy('kelas')
            ->orderBy('mapel')
            ->orderBy('id');

        if (! $user->isAdmin()) {
            $query->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)->orWhere('guru_nama', $user->nama);
            });
        }

        $rows = $query->get();

        $waliKelas = DB::table('lembaga_kelas')
            ->pluck('wali_kelas', 'nama');

        return response()->json([
            'ok' => true,
            'items' => $rows->map(function ($row) use ($waliKelas) {
                $item = Api::jadwal($row);
                $item['waliKelas'] = (string) ($waliKelas[$row->kelas] ?? '');

                return $item;
            })->all(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user->isAdmin()) {
            return $this->guruReadOnly();
        }

        $data = $this->validated($request);

        $result = $this->save([
            'userId' => $user->id,
            'isAdmin' => $user->isAdmin(),
            'guruNama' => ($data['guruNama'] ?? '') ?: $user->nama,
            'hari' => $data['hari'],
            'jamKe' => $data['jamKe'],
            'kelas' => $data['kelas'],
            'mapel' => ($data['mapel'] ?? '') ?: ($user->mapel ?: '-'),
            'keterangan' => $data['keterangan'] ?? '',
        ]);

        return response()->json(['ok' => $result['ok'], 'message' => $result['message']], $result['status']);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $jadwalId = Api::parseId($id);
        if (! $jadwalId) {
            return response()->json(['ok' => false, 'message' => 'ID jadwal tidak valid.'], 400);
        }

        $user = $request->user();

        if (! $user->isAdmin()) {
            return $this->guruReadOnly();
        }

        $data = $this->validated($request);

        $result = $this->save([
            'id' => $jadwalId,
            'userId' => $user->id,
            'isAdmin' => $user->isAdmin(),
            'guruNama' => ($data['guruNama'] ?? '') ?: $user->nama,
            'hari' => $data['hari'],
            'jamKe' => $data['jamKe'],
            'kelas' => $data['kelas'],
            'mapel' => ($data['mapel'] ?? '') ?: ($user->isAdmin() ? '-' : ($user->mapel ?: '-')),
            'keterangan' => $data['keterangan'] ?? '',
        ]);

        return response()->json(['ok' => $result['ok'], 'message' => $result['message']], $result['status']);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $jadwalId = Api::parseId($id);
        if (! $jadwalId) {
            return response()->json(['ok' => false, 'message' => 'ID jadwal tidak valid.'], 400);
        }

        $user = $request->user();

        if (! $user->isAdmin()) {
            return $this->guruReadOnly();
        }

        $query = DB::table('jadwal_mengajar')->where('id', $jadwalId);
        $query->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Jadwal berhasil dihapus.',
        ]);
    }

    public function storeAdmin(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $result = $this->save([
            'isAdmin' => true,
            'guruNama' => ($data['guruNama'] ?? '') ?: '-',
            'hari' => $data['hari'],
            'jamKe' => $data['jamKe'],
            'kelas' => $data['kelas'],
            'mapel' => ($data['mapel'] ?? '') ?: '-',
            'keterangan' => $data['keterangan'] ?? '',
        ]);

        return response()->json(['ok' => $result['ok'], 'message' => $result['message']], $result['status']);
    }

    public function updateAdmin(Request $request, string $id): JsonResponse
    {
        $jadwalId = Api::parseId($id);
        if (! $jadwalId) {
            return response()->json(['ok' => false, 'message' => 'ID jadwal tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $result = $this->save([
            'id' => $jadwalId,
            'isAdmin' => true,
            'guruNama' => ($data['guruNama'] ?? '') ?: '-',
            'hari' => $data['hari'],
            'jamKe' => $data['jamKe'],
            'kelas' => $data['kelas'],
            'mapel' => ($data['mapel'] ?? '') ?: '-',
            'keterangan' => $data['keterangan'] ?? '',
        ]);

        return response()->json(['ok' => $result['ok'], 'message' => $result['message']], $result['status']);
    }

    public function destroyAdmin(string $id): JsonResponse
    {
        $jadwalId = Api::parseId($id);
        if (! $jadwalId) {
            return response()->json(['ok' => false, 'message' => 'ID jadwal tidak valid.'], 400);
        }

        DB::table('jadwal_mengajar')->where('id', $jadwalId)->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Jadwal berhasil dihapus.',
        ]);
    }

    public function jamBelajar(): JsonResponse
    {
        $rows = DB::table('jam_belajar')->get()->keyBy('hari');

        $items = [];
        foreach (self::HARI as $hari) {
            $row = $rows->get($hari);
            $items[] = [
                'hari' => $hari,
                'jamMasuk' => (string) ($row->jam_masuk ?? '07:00'),
                'jamPulang' => (string) ($row->jam_pulang ?? '13:00'),
            ];
        }

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function updateJamBelajar(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.hari' => ['required', 'string', 'in:Senin,Selasa,Rabu,Kamis,Jumat,Sabtu'],
            'items.*.jamMasuk' => ['required', 'date_format:H:i'],
            'items.*.jamPulang' => ['required', 'date_format:H:i'],
        ], [
            'items.required' => 'Data jam belajar wajib diisi.',
            'items.*.hari.in' => 'Hari tidak valid.',
            'items.*.jamMasuk.date_format' => 'Format jam masuk harus HH:MM.',
            'items.*.jamPulang.date_format' => 'Format jam pulang harus HH:MM.',
        ]);

        foreach ($data['items'] as $item) {
            if ($item['jamPulang'] <= $item['jamMasuk']) {
                return response()->json([
                    'ok' => false,
                    'message' => "Jam pulang hari {$item['hari']} harus lebih dari jam masuk.",
                ], 422);
            }
        }

        $now = now();
        DB::table('jam_belajar')->upsert(
            array_map(fn ($item) => [
                'hari' => $item['hari'],
                'jam_masuk' => $item['jamMasuk'],
                'jam_pulang' => $item['jamPulang'],
                'created_at' => $now,
                'updated_at' => $now,
            ], $data['items']),
            ['hari'],
            ['jam_masuk', 'jam_pulang', 'updated_at'],
        );

        return response()->json([
            'ok' => true,
            'message' => 'Jam belajar berhasil disimpan.',
        ]);
    }

    /**
     * @param  array{id?:int,userId?:int,isAdmin:bool,guruNama:string,hari:string,jamKe:string,kelas:string,mapel:string,keterangan:string}  $options
     * @return array{ok: bool, status: int, message: string}
     */
    private function save(array $options): array
    {
        return DB::transaction(function () use ($options) {
            $periode = PeriodeAktif::current();

            $rows = DB::table('jadwal_mengajar')
                ->select(['id', 'guru_nama', 'hari', 'jam_ke', 'kelas', 'mapel', 'keterangan', 'tahun_pelajaran', 'semester'])
                ->whereRaw('LOWER(hari) = LOWER(?)', [$options['hari']])
                ->where('tahun_pelajaran', $periode['tahun'])
                ->where('semester', $periode['semester'])
                ->lockForUpdate()
                ->get()
                ->map(fn ($row) => Api::jadwal($row))
                ->all();

            $conflicts = JadwalConflict::find([
                'guruNama' => $options['guruNama'],
                'hari' => $options['hari'],
                'jamKe' => $options['jamKe'],
                'kelas' => $options['kelas'],
            ], $rows, $options['id'] ?? null);

            if ($conflicts !== []) {
                return ['ok' => false, 'status' => 409, 'message' => $conflicts[0]];
            }

            if (isset($options['id'])) {
                $existing = DB::table('jadwal_mengajar')->where('id', $options['id']);
                if (! $options['isAdmin']) {
                    $userId = $options['userId'] ?? 0;
                    $existing->where(function ($q) use ($userId) {
                        $q->where('user_id', $userId)->orWhereNull('user_id');
                    });
                }

                if (! $existing->exists()) {
                    return ['ok' => false, 'status' => 404, 'message' => 'Jadwal tidak ditemukan.'];
                }

                DB::table('jadwal_mengajar')->where('id', $options['id'])->update([
                    'user_id' => $this->resolveOwnerId($options),
                    'guru_nama' => $options['guruNama'],
                    'hari' => $options['hari'],
                    'jam_ke' => $options['jamKe'],
                    'kelas' => $options['kelas'],
                    'mapel' => $options['mapel'],
                    'keterangan' => $options['keterangan'],
                ]);

                $this->syncTeacherProfileFromSchedule($options);

                return ['ok' => true, 'status' => 200, 'message' => 'Jadwal mengajar berhasil diperbarui.'];
            }

            $row = [
                'user_id' => $this->resolveOwnerId($options),
                'guru_nama' => $options['guruNama'],
                'hari' => $options['hari'],
                'jam_ke' => $options['jamKe'],
                'kelas' => $options['kelas'],
                'mapel' => $options['mapel'],
                'keterangan' => $options['keterangan'],
                'tahun_pelajaran' => $periode['tahun'],
                'semester' => $periode['semester'],
                'created_at' => now(),
            ];
            DB::table('jadwal_mengajar')->insert($row);

            $this->syncTeacherProfileFromSchedule($options);

            return ['ok' => true, 'status' => 201, 'message' => 'Jadwal mengajar berhasil ditambahkan.'];
        });
    }

    /**
     * Lengkapi mapel & jabatan guru yang masih umum dari mapel jadwal yang
     * baru disimpan. Mapel "-" / kosong diisi mapel jadwal; jabatan
     * "Guru Mata Pelajaran" / "Guru" / kosong menjadi "Guru <mapel>".
     * Jabatan struktural atau khusus tidak ditimpa.
     *
     * @param  array{guruNama:string,mapel:string,isAdmin:bool,userId?:int}  $options
     */
    private function syncTeacherProfileFromSchedule(array $options): void
    {
        $nama = trim((string) ($options['guruNama'] ?? ''));
        $mapel = trim((string) ($options['mapel'] ?? ''));
        if ($nama === '' || $nama === '-' || $mapel === '' || $mapel === '-') {
            return;
        }

        $user = null;
        if (! $options['isAdmin'] && ! empty($options['userId'])) {
            $user = DB::table('users')->where('id', $options['userId'])->first();
        }
        if (! $user) {
            $user = DB::table('users')
                ->whereRaw('LOWER(TRIM(nama)) = LOWER(TRIM(?))', [$nama])
                ->first();
        }
        if (! $user || $user->role === 'admin') {
            return;
        }

        $userUpdates = $this->teacherProfileUpdates($user, $mapel);
        if ($userUpdates !== []) {
            DB::table('users')->where('id', $user->id)->update($userUpdates);
        }

        $guru = DB::table('data_guru')->where('user_id', $user->id)->first();
        if ($guru) {
            $guruUpdates = $this->teacherProfileUpdates($guru, $mapel);
            if ($guruUpdates !== []) {
                DB::table('data_guru')->where('id', $guru->id)->update($guruUpdates);
            }
        }
    }

    /**
     * @return array<string, string>
     */
    private function teacherProfileUpdates(object $row, string $mapel): array
    {
        $updates = [];
        if (Api::isMissingMapel($row->mapel ?? null)) {
            $updates['mapel'] = $mapel;
        }
        if (Api::isGenericJabatan($row->jabatan ?? null)) {
            $updates['jabatan'] = 'Guru '.$mapel;
        }

        return $updates;
    }

    /**
     * Tautkan jadwal ke akun guru berdasarkan nama saat dibuat operator.
     * Data lama yang user_id-nya kosong tetap dikenali lewat nama di RPE.
     *
     * @param  array{guruNama:string,isAdmin:bool,userId?:int}  $options
     */
    private function resolveOwnerId(array $options): ?int
    {
        if (! $options['isAdmin'] && isset($options['userId'])) {
            return (int) $options['userId'];
        }

        $nama = trim($options['guruNama']);
        if ($nama === '' || $nama === '-') {
            return null;
        }

        $id = DB::table('users')
            ->whereRaw('LOWER(nama) = LOWER(?)', [$nama])
            ->value('id');

        return $id ? (int) $id : null;
    }

    private function guruReadOnly(): JsonResponse
    {
        return response()->json([
            'ok' => false,
            'message' => 'Hanya admin yang dapat mengelola jadwal mengajar.',
        ], 403);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'guruNama' => ['nullable', 'string'],
            'hari' => ['required', 'string'],
            'jamKe' => ['required', 'string'],
            'kelas' => ['required', 'string'],
            'mapel' => ['nullable', 'string'],
            'keterangan' => ['nullable', 'string'],
        ], [
            'hari.required' => 'Hari wajib dipilih.',
            'jamKe.required' => 'Jam ke- wajib diisi.',
            'kelas.required' => 'Kelas wajib dipilih.',
        ]);
    }
}
