<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class RpeController extends Controller
{
    /** Ejaan mapel lama → nama master mapel saat ini. */
    private const MAPEL_ALIAS = [
        'al-quran hadits' => "Al-Qur'an Hadis",
        'al-quran hadis' => "Al-Qur'an Hadis",
        'fikih' => 'Fiqih',
        'sejarah kebudayaan islam' => 'Sejarah Kebudayaan Islam (SKI)',
        'pendidikan pancasila' => 'PKn',
        'ilmu pengetahuan alam' => 'IPA',
        'ilmu pengetahuan sosial' => 'IPS',
        'pendidikan jasmani, olahraga dan kesehatan' => 'PJOK',
        'seni dan budaya' => 'Seni Budaya',
    ];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $rows = DB::table('rincian_pekan_efektif')
            ->select(['id', 'tahun_pelajaran', 'semester', 'bulan', 'jumlah_pekan', 'pekan_tidak_efektif', 'pekan_efektif', 'keterangan'])
            ->where('user_id', $user->id)
            ->orderBy('tahun_pelajaran')
            ->orderByRaw("CASE semester WHEN 'Ganjil' THEN 1 WHEN 'Genap' THEN 2 ELSE 3 END")
            ->orderByRaw("CASE bulan WHEN 'Juli' THEN 1 WHEN 'Agustus' THEN 2 WHEN 'September' THEN 3 WHEN 'Oktober' THEN 4 WHEN 'November' THEN 5 WHEN 'Desember' THEN 6 WHEN 'Januari' THEN 7 WHEN 'Februari' THEN 8 WHEN 'Maret' THEN 9 WHEN 'April' THEN 10 WHEN 'Mei' THEN 11 WHEN 'Juni' THEN 12 ELSE 13 END")
            ->orderBy('id')
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'tahunPelajaran' => (string) $row->tahun_pelajaran,
            'semester' => $row->semester === 'Genap' ? 'Genap' : 'Ganjil',
            'bulan' => (string) $row->bulan,
            'jumlahPekan' => (int) $row->jumlah_pekan,
            'pekanTidakEfektif' => (int) $row->pekan_tidak_efektif,
            'pekanEfektif' => (int) $row->pekan_efektif,
            'keterangan' => (string) ($row->keterangan ?? ''),
        ])->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        if ($this->monthExists($request, $data['tahunPelajaran'], $data['semester'], $data['bulan'])) {
            return response()->json([
                'ok' => false,
                'message' => sprintf(
                    'Data bulan %s untuk %s Semester %s sudah ada. Silakan edit data tersebut.',
                    $data['bulan'],
                    $data['tahunPelajaran'],
                    $data['semester'],
                ),
            ], 400);
        }

        $efektif = $data['jumlahPekan'] - $data['pekanTidakEfektif'];

        DB::table('rincian_pekan_efektif')->insert([
            'user_id' => $request->user()->id,
            'tahun_pelajaran' => $data['tahunPelajaran'],
            'semester' => $data['semester'],
            'bulan' => $data['bulan'],
            'jumlah_pekan' => $data['jumlahPekan'],
            'pekan_tidak_efektif' => $data['pekanTidakEfektif'],
            'pekan_efektif' => $efektif,
            'keterangan' => $data['keterangan'] ?? '',
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Rincian pekan efektif berhasil ditambahkan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $rpeId = Api::parseId($id);
        if (! $rpeId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        $efektif = $data['jumlahPekan'] - $data['pekanTidakEfektif'];

        if ($this->monthExists($request, $data['tahunPelajaran'], $data['semester'], $data['bulan'], $rpeId)) {
            return response()->json([
                'ok' => false,
                'message' => sprintf(
                    'Data bulan %s untuk %s Semester %s sudah ada.',
                    $data['bulan'],
                    $data['tahunPelajaran'],
                    $data['semester'],
                ),
            ], 400);
        }

        $affected = DB::table('rincian_pekan_efektif')
            ->where('id', $rpeId)
            ->where('user_id', $request->user()->id)
            ->update([
                'tahun_pelajaran' => $data['tahunPelajaran'],
                'semester' => $data['semester'],
                'bulan' => $data['bulan'],
                'jumlah_pekan' => $data['jumlahPekan'],
                'pekan_tidak_efektif' => $data['pekanTidakEfektif'],
                'pekan_efektif' => $efektif,
                'keterangan' => $data['keterangan'] ?? '',
            ]);

        if ($affected === 0) {
            $exists = DB::table('rincian_pekan_efektif')
                ->where('id', $rpeId)
                ->where('user_id', $request->user()->id)
                ->exists();

            if (! $exists) {
                return response()->json(['ok' => false, 'message' => 'Data tidak ditemukan.'], 404);
            }
        }

        return response()->json([
            'ok' => true,
            'message' => 'Rincian pekan efektif berhasil diperbarui.',
        ]);
    }

    /**
     * Pratinjau hitungan pekan dari kalender pendidikan (tanpa menyimpan).
     */
    public function preview(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'bulan' => ['nullable', 'string'],
        ], [
            'tahunPelajaran.required' => 'Tahun Pelajaran dan Semester wajib dipilih.',
            'semester.required' => 'Tahun Pelajaran dan Semester wajib dipilih.',
        ]);

        $items = $this->monthlyPlan(
            $request->user(),
            $data['tahunPelajaran'],
            $data['semester'],
            $data['bulan'] ?? null,
        );

        return response()->json([
            'ok' => true,
            'items' => $items,
            'totalPekan' => array_sum(array_column($items, 'jumlahPekan')),
            'totalTidakEfektif' => array_sum(array_column($items, 'pekanTidakEfektif')),
            'totalEfektif' => array_sum(array_column($items, 'pekanEfektif')),
        ]);
    }

    public function generate(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'timpa' => ['sometimes', 'boolean'],
        ], [
            'tahunPelajaran.required' => 'Tahun Pelajaran dan Semester wajib dipilih.',
            'semester.required' => 'Tahun Pelajaran dan Semester wajib dipilih.',
        ]);

        $overwrite = (bool) ($data['timpa'] ?? false);
        $user = $request->user();
        $plan = $this->monthlyPlan($user, $data['tahunPelajaran'], $data['semester']);

        $existing = DB::table('rincian_pekan_efektif')
            ->where('user_id', $user->id)
            ->where('tahun_pelajaran', $data['tahunPelajaran'])
            ->where('semester', $data['semester'])
            ->pluck('bulan')
            ->map(fn ($bulan) => strtolower((string) $bulan))
            ->all();
        $existingSet = array_flip($existing);

        $created = 0;
        $updated = 0;
        DB::transaction(function () use ($plan, $existingSet, $overwrite, $user, $data, &$created, &$updated) {
            foreach ($plan as $item) {
                $key = strtolower($item['bulan']);
                $exists = isset($existingSet[$key]);

                if ($exists && ! $overwrite) {
                    continue;
                }

                $values = [
                    'jumlah_pekan' => $item['jumlahPekan'],
                    'pekan_tidak_efektif' => $item['pekanTidakEfektif'],
                    'pekan_efektif' => $item['pekanEfektif'],
                    'keterangan' => $item['keterangan'],
                ];

                if ($exists) {
                    DB::table('rincian_pekan_efektif')
                        ->where('user_id', $user->id)
                        ->where('tahun_pelajaran', $data['tahunPelajaran'])
                        ->where('semester', $data['semester'])
                        ->whereRaw('lower(bulan) = ?', [$key])
                        ->update($values);
                    $updated++;
                } else {
                    DB::table('rincian_pekan_efektif')->insert([
                        'user_id' => $user->id,
                        'tahun_pelajaran' => $data['tahunPelajaran'],
                        'semester' => $data['semester'],
                        'bulan' => $item['bulan'],
                        ...$values,
                        'created_at' => now(),
                    ]);
                    $created++;
                }
            }
        });

        if ($created + $updated === 0) {
            return response()->json([
                'ok' => false,
                'message' => sprintf(
                    'Semua 6 bulan untuk %s Semester %s sudah ada.',
                    $data['tahunPelajaran'],
                    $data['semester'],
                ),
            ], 400);
        }

        $message = $updated > 0
            ? sprintf('%d bulan berhasil dihitung ulang dari Kalender Pendidikan.', $updated)
            : sprintf('%d bulan untuk Semester %s berhasil dibuat.', $created, $data['semester']);

        return response()->json([
            'ok' => true,
            'message' => $message,
        ], 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $rpeId = Api::parseId($id);
        if (! $rpeId) {
            return response()->json(['ok' => false, 'message' => 'ID tidak valid.'], 400);
        }

        DB::table('rincian_pekan_efektif')
            ->where('id', $rpeId)
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Data pekan efektif berhasil dihapus.',
        ]);
    }

    public function settings(Request $request): JsonResponse
    {
        $tahunPelajaran = trim((string) $request->query('tahunPelajaran', ''));
        $tahunPelajaran = $tahunPelajaran !== '' ? $tahunPelajaran : PeriodeAktif::tahun();
        $semester = $request->query('semester') === 'Genap' ? 'Genap' : 'Ganjil';

        $row = DB::table('rpe_pengaturan')
            ->where('user_id', $request->user()->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->first();

        $manual = (int) ($row->jp_per_pekan ?? 2);
        $jadwal = $this->scheduleSummary($request->user(), $tahunPelajaran, $semester);
        $mapel = $this->mapelJjm($request->user());

        if ($mapel !== null && $mapel['jjm'] > 0) {
            $jp = $mapel['jjm'];
            $sumber = 'mapel';
        } elseif ($jadwal['jp'] > 0) {
            $jp = $jadwal['jp'];
            $sumber = 'jadwal';
        } else {
            $jp = $manual;
            $sumber = 'manual';
        }

        return response()->json([
            'ok' => true,
            // JP aktual: JJM mapel, lalu jadwal mengajar, lalu JP manual.
            'jpPerPekan' => $jp,
            'jpManual' => $manual,
            'sumber' => $sumber,
            'mapel' => $mapel,
            'jadwal' => $jadwal,
            // Peringatan bila JJM standar tidak sama dengan total JP di jadwal.
            'selisihJadwal' => $sumber === 'mapel'
                && $jadwal['jp'] > 0
                && $jadwal['jp'] !== $mapel['jjm'],
        ]);
    }

    /**
     * JJM standar mapel yang tercatat di akun guru.
     *
     * @return array{nama:string, jjm:int}|null
     */
    private function mapelJjm($user): ?array
    {
        $nama = trim((string) ($user->mapel ?? ''));
        if ($nama === '' || $nama === '-') {
            return null;
        }

        $row = DB::table('lembaga_mapel')
            ->select(['nama', 'jjm'])
            ->whereRaw('LOWER(nama) = LOWER(?)', [$nama])
            ->orderBy('urutan')
            ->orderBy('id')
            ->first();

        // Data lama bisa memakai ejaan berbeda dari master mapel.
        if (! $row) {
            $alias = self::MAPEL_ALIAS[strtolower($nama)] ?? null;
            if ($alias !== null) {
                $row = DB::table('lembaga_mapel')
                    ->select(['nama', 'jjm'])
                    ->whereRaw('LOWER(nama) = LOWER(?)', [$alias])
                    ->orderBy('urutan')
                    ->orderBy('id')
                    ->first();
            }
        }

        if (! $row) {
            return null;
        }

        return [
            'nama' => (string) $row->nama,
            'jjm' => (int) ($row->jjm ?? 0),
        ];
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'jpPerPekan' => ['required', 'integer', 'min:1', 'max:40'],
        ], [
            'jpPerPekan.required' => 'Alokasi JP per pekan wajib diisi.',
            'jpPerPekan.min' => 'Alokasi JP per pekan minimal 1.',
            'jpPerPekan.max' => 'Alokasi JP per pekan maksimal 40.',
        ]);

        DB::table('rpe_pengaturan')->updateOrInsert(
            [
                'user_id' => $request->user()->id,
                'tahun_pelajaran' => $data['tahunPelajaran'],
                'semester' => $data['semester'],
            ],
            [
                'jp_per_pekan' => $data['jpPerPekan'],
                'updated_at' => now(),
            ],
        );

        return response()->json([
            'ok' => true,
            'message' => 'Pengaturan JP per pekan berhasil disimpan.',
        ]);
    }

    /**
     * Susun rencana pekan per bulan. Jumlah pekan dihitung dari banyaknya hari
     * Senin dalam bulan tersebut, sedangkan pekan tidak efektif dihitung dari
     * agenda Kalender Pendidikan yang menutup minimal 3 hari sekolah (Senin–Sabtu).
     *
     * @return list<array<string, mixed>>
     */
    private function monthlyPlan($user, string $tahunPelajaran, string $semester, ?string $onlyBulan = null): array
    {
        $months = $this->semesterMonths($semester);

        if ($onlyBulan !== null && $onlyBulan !== '') {
            $months = array_values(array_filter(
                $months,
                fn (string $bulan) => mb_strtolower($bulan) === mb_strtolower($onlyBulan),
            ));
        }

        $year = $this->periodYear($tahunPelajaran, $semester);
        $calendar = $this->calendarEvents($user);

        $items = [];
        foreach ($months as $bulan) {
            $monthNumber = $this->monthNumber($bulan);
            if ($monthNumber === null) {
                continue;
            }

            $weeks = $this->weeksInMonth($year, $monthNumber);
            $ineffective = 0;

            foreach ($weeks as $week) {
                $covered = [];
                foreach ($calendar as $event) {
                    if ($event['end'] < $week['start'] || $event['start'] > $week['end']) {
                        continue;
                    }

                    $day = max($event['start'], $week['start']);
                    $last = min($event['end'], $week['end']);
                    while ($day <= $last) {
                        $covered[$day] = true;
                        $day = (new \DateTimeImmutable($day))->modify('+1 day')->format('Y-m-d');
                    }
                }

                if (count($covered) >= 3) {
                    $ineffective++;
                }
            }

            $monthStart = sprintf('%04d-%02d-01', $year, $monthNumber);
            $monthEnd = (new \DateTimeImmutable($monthStart))->format('Y-m-t');

            $agenda = [];
            $titles = [];
            foreach ($calendar as $event) {
                if ($event['end'] < $monthStart || $event['start'] > $monthEnd) {
                    continue;
                }

                $agenda[] = [
                    'judul' => $event['judul'],
                    'kategori' => $event['kategori'],
                    'tanggalMulai' => $event['start'],
                    'tanggalSelesai' => $event['end'],
                ];
                $titles[$event['judul']] = true;
            }

            $items[] = [
                'bulan' => $bulan,
                'jumlahPekan' => count($weeks),
                'pekanTidakEfektif' => $ineffective,
                'pekanEfektif' => max(0, count($weeks) - $ineffective),
                'keterangan' => implode('; ', array_keys($titles)),
                'agenda' => $agenda,
            ];
        }

        return $items;
    }

    /**
     * @return list<array{start: string, end: string, judul: string, kategori: string}>
     */
    private function calendarEvents($user): array
    {
        $rows = DB::table('kalender_pendidikan as k')
            ->leftJoin('users as u', 'u.id', '=', 'k.user_id')
            ->where('k.kategori', '<>', 'Hari Efektif')
            ->when(! $user->isAdmin(), function ($query) use ($user) {
                $query->where(function ($q) use ($user) {
                    $q->where('k.user_id', $user->id)->orWhere('u.role', 'admin');
                });
            })
            ->orderBy('k.tanggal_mulai')
            ->get(['k.tanggal_mulai', 'k.tanggal_selesai', 'k.judul', 'k.kategori']);

        return $rows->map(fn ($row) => [
            'start' => (string) $row->tanggal_mulai,
            'end' => (string) ($row->tanggal_selesai ?: $row->tanggal_mulai),
            'judul' => (string) $row->judul,
            'kategori' => (string) $row->kategori,
        ])->all();
    }

    /**
     * Rekap JP per pekan dari jadwal mengajar guru (jumlah slot jam).
     * Dicocokkan lewat user_id, atau nama guru untuk data lama yang user_id-nya kosong.
     *
     * @return array{jp:int, entri:int, mapel:int, kelas:int}
     */
    private function scheduleSummary($user, ?string $tahunPelajaran = null, ?string $semester = null): array
    {
        $tahun = trim((string) $tahunPelajaran) !== '' ? trim((string) $tahunPelajaran) : PeriodeAktif::tahun();
        $sem = trim((string) $semester) === 'Genap' ? 'Genap' : 'Ganjil';

        $rows = DB::table('jadwal_mengajar')
            ->where(function ($query) use ($user) {
                $query->where('user_id', $user->id)
                    ->orWhereRaw('LOWER(guru_nama) = LOWER(?)', [$user->nama]);
            })
            ->where('tahun_pelajaran', $tahun)
            ->where('semester', $sem)
            ->get(['jam_ke', 'mapel', 'kelas']);

        $jp = 0;
        $mapel = [];
        $kelas = [];

        foreach ($rows as $row) {
            $jp += $this->countJp((string) $row->jam_ke);

            $namaMapel = trim((string) $row->mapel);
            if ($namaMapel !== '' && $namaMapel !== '-') {
                $mapel[mb_strtolower($namaMapel)] = true;
            }

            $namaKelas = trim((string) $row->kelas);
            if ($namaKelas !== '') {
                $kelas[mb_strtolower($namaKelas)] = true;
            }
        }

        return [
            'jp' => $jp,
            'entri' => $rows->count(),
            'mapel' => count($mapel),
            'kelas' => count($kelas),
        ];
    }

    /**
     * Hitung JP dari teks jam ke-, mis. "Jam ke-1, Jam ke-2" = 2 JP
     * atau "1-3" = 3 JP. Meniru parseJamSlots di frontend.
     */
    private function countJp(string $jamKe): int
    {
        $cleaned = preg_replace('/\([^)]*\)/', ' ', $jamKe) ?? $jamKe;
        $cleaned = preg_replace('/\b\d{1,2}[.:]\d{2}(?:\s*-\s*\d{1,2}[.:]\d{2})?\b/', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/jam\s*(?:ke)?\s*-?/i', ' ', $cleaned) ?? $cleaned;

        $total = 0;
        $withRanges = preg_replace_callback(
            '/\b(\d{1,2})\s*-\s*(\d{1,2})\b/',
            function (array $match) use (&$total) {
                $start = (int) $match[1];
                $end = (int) $match[2];
                if ($start >= 1 && $end <= 12 && $start <= $end) {
                    $total += $end - $start + 1;
                }

                return ' ';
            },
            $cleaned,
        ) ?? $cleaned;

        preg_match_all('/\b(\d{1,2})\b/', $withRanges, $matches);
        $total += count($matches[1]);

        return $total;
    }

    /**
     * @return list<string>
     */
    private function semesterMonths(string $semester): array
    {
        return $semester === 'Genap'
            ? ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni']
            : ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    }

    private function periodYear(string $tahunPelajaran, string $semester): int
    {
        $start = (int) substr(trim($tahunPelajaran), 0, 4);
        if ($start < 1900 || $start > 2200) {
            $start = (int) now()->format('Y');
        }

        return $semester === 'Genap' ? $start + 1 : $start;
    }

    private function monthNumber(string $bulan): ?int
    {
        $map = [
            'Januari' => 1, 'Februari' => 2, 'Maret' => 3, 'April' => 4,
            'Mei' => 5, 'Juni' => 6, 'Juli' => 7, 'Agustus' => 8,
            'September' => 9, 'Oktober' => 10, 'November' => 11, 'Desember' => 12,
        ];

        return $map[$bulan] ?? null;
    }

    /**
     * Satu pekan sekolah dihitung dari hari Senin sampai Sabtu.
     *
     * @return list<array{start: string, end: string}>
     */
    private function weeksInMonth(int $year, int $month): array
    {
        $first = new \DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month));
        $dow = (int) $first->format('N');
        $monday = $dow === 1 ? $first : $first->modify('+'.(8 - $dow).' days');

        $weeks = [];
        while ((int) $monday->format('n') === $month) {
            $weeks[] = [
                'start' => $monday->format('Y-m-d'),
                'end' => $monday->modify('+5 days')->format('Y-m-d'),
            ];
            $monday = $monday->modify('+7 days');
        }

        return $weeks;
    }

    /**
     * Cek duplikat bulan pada periode yang sama; $exceptId dipakai saat update.
     */
    private function monthExists(
        Request $request,
        string $tahunPelajaran,
        string $semester,
        string $bulan,
        ?int $exceptId = null,
    ): bool {
        $query = DB::table('rincian_pekan_efektif')
            ->where('user_id', $request->user()->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->whereRaw('lower(bulan) = ?', [mb_strtolower($bulan)]);

        if ($exceptId !== null) {
            $query->where('id', '<>', $exceptId);
        }

        return $query->exists();
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    private function validated(Request $request): array|JsonResponse
    {
        $data = $request->validate([
            'tahunPelajaran' => ['required', 'string'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'bulan' => ['required', 'string'],
            'jumlahPekan' => ['required', 'integer', 'min:0', 'max:6'],
            'pekanTidakEfektif' => ['required', 'integer', 'min:0', 'max:6'],
            'keterangan' => ['nullable', 'string'],
        ], [
            'tahunPelajaran.required' => 'Tahun pelajaran wajib diisi.',
            'semester.required' => 'Semester wajib dipilih.',
            'bulan.required' => 'Bulan wajib dipilih.',
            'jumlahPekan.max' => 'Jumlah pekan dalam satu bulan maksimal 6.',
            'pekanTidakEfektif.max' => 'Pekan tidak efektif maksimal 6.',
        ]);

        if ($data['pekanTidakEfektif'] > $data['jumlahPekan']) {
            return response()->json([
                'ok' => false,
                'message' => 'Pekan tidak efektif tidak boleh melebihi jumlah pekan.',
            ], 400);
        }

        $allowed = array_map(
            fn (string $bulan) => mb_strtolower($bulan),
            $this->semesterMonths($data['semester']),
        );

        if (! in_array(mb_strtolower($data['bulan']), $allowed, true)) {
            return response()->json([
                'ok' => false,
                'message' => sprintf(
                    'Bulan %s bukan bagian dari Semester %s. Pilih bulan %s sampai %s.',
                    $data['bulan'],
                    $data['semester'],
                    $this->semesterMonths($data['semester'])[0],
                    $this->semesterMonths($data['semester'])[5],
                ),
            ], 400);
        }

        return $data;
    }
}
