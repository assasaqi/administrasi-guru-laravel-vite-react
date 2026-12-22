<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Menghitung pekan efektif, pekan tidak efektif (libur, ujian/ASAS, kegiatan),
 * dan kuota JP per semester/tahun dari Kalender Pendidikan & RPE agar Prota dan
 * Prosem konsisten dengan Kalender Pendidikan Madrasah.
 */
class KalenderPekan
{
    private const MONTHS = [
        'Ganjil' => ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
        'Genap' => ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'],
    ];

    private const MONTH_NUMBERS = [
        'Januari' => 1, 'Februari' => 2, 'Maret' => 3, 'April' => 4,
        'Mei' => 5, 'Juni' => 6, 'Juli' => 7, 'Agustus' => 8,
        'September' => 9, 'Oktober' => 10, 'November' => 11, 'Desember' => 12,
    ];

    /**
     * Ringkasan kalender & kuota JP untuk Program Tahunan / Program Semester.
     *
     * @return array<string, mixed>
     */
    public static function forProgram(
        object $user,
        string $jenis,
        string $tahunPelajaran,
        string $semester,
        string $mapel,
        string $kelas,
    ): array {
        $jpPerPekan = self::resolveJpPerPekan($user, $tahunPelajaran, $semester ?: 'Ganjil', $mapel, $kelas);
        $events = self::calendarEvents($user);
        $isFinalGrade = self::isFinalGrade($kelas);

        if ($jenis === 'prosem') {
            $sem = $semester === 'Genap' ? 'Genap' : 'Ganjil';
            $detail = self::semesterDetail($user, $events, $tahunPelajaran, $sem, $jpPerPekan, $isFinalGrade);

            return [
                'jpPerPekan' => $jpPerPekan,
                'semester' => $sem,
                'summary' => $detail['summary'],
                'months' => $detail['months'],
                'agendas' => $detail['agendas'],
            ];
        }

        $ganjil = self::semesterDetail($user, $events, $tahunPelajaran, 'Ganjil', $jpPerPekan, $isFinalGrade);
        $genap = self::semesterDetail($user, $events, $tahunPelajaran, 'Genap', $jpPerPekan, $isFinalGrade);

        $totalPekan = $ganjil['summary']['jumlahPekan'] + $genap['summary']['jumlahPekan'];
        $totalTidakEfektif = $ganjil['summary']['pekanTidakEfektif'] + $genap['summary']['pekanTidakEfektif'];
        $totalEfektif = $ganjil['summary']['pekanEfektif'] + $genap['summary']['pekanEfektif'];

        return [
            'jpPerPekan' => $jpPerPekan,
            'ganjil' => $ganjil['summary'],
            'genap' => $genap['summary'],
            'summary' => [
                'jumlahPekan' => $totalPekan,
                'pekanTidakEfektif' => $totalTidakEfektif,
                'pekanEfektif' => $totalEfektif,
                'kuotaJp' => $totalEfektif * $jpPerPekan,
                'sumber' => ($ganjil['summary']['sumber'] === 'rpe' && $genap['summary']['sumber'] === 'rpe')
                    ? 'rpe'
                    : (($ganjil['summary']['sumber'] === 'rpe' || $genap['summary']['sumber'] === 'rpe') ? 'campuran' : 'kalender'),
            ],
        ];
    }

    /**
     * @param  list<array{start: string, end: string, judul: string, kategori: string}>  $events
     * @return array{summary: array<string, mixed>, months: list<array<string, mixed>>, agendas: list<array<string, string>>}
     */
    private static function semesterDetail(
        object $user,
        array $events,
        string $tahunPelajaran,
        string $semester,
        int $jpPerPekan,
        bool $isFinalGrade,
    ): array {
        $year = self::periodYear($tahunPelajaran, $semester);
        $monthNames = self::MONTHS[$semester] ?? self::MONTHS['Ganjil'];
        $awalMasuk = self::findAwalMasuk($user, $year, $semester);

        $months = [];
        $calTotalPekan = 0;
        $calTidakEfektif = 0;
        $semesterAgendas = [];

        foreach ($monthNames as $bulan) {
            $monthNumber = self::MONTH_NUMBERS[$bulan];
            $weeks = self::weeksInMonth($year, $monthNumber);
            $monthStart = sprintf('%04d-%02d-01', $year, $monthNumber);
            $monthEnd = (new \DateTimeImmutable($monthStart))->format('Y-m-t');

            $weekSlots = [];
            $monthTidakEfektif = 0;

            for ($pekan = 1; $pekan <= 5; $pekan++) {
                $week = $weeks[$pekan - 1] ?? null;
                if (! $week) {
                    $weekSlots[] = [
                        'pekan' => $pekan,
                        'exists' => false,
                        'start' => null,
                        'end' => null,
                        'status' => 'none',
                        'efektif' => false,
                        'label' => 'Tidak ada pekan ke-5 pada bulan ini',
                        'agendas' => [],
                    ];
                    continue;
                }

                // Pekan penuh sebelum tanggal Awal Masuk Tahun Ajaran / Semester (mis. awal Juli).
                if ($awalMasuk !== null && $week['end'] < $awalMasuk) {
                    $monthTidakEfektif++;
                    $weekSlots[] = [
                        'pekan' => $pekan,
                        'exists' => true,
                        'start' => $week['start'],
                        'end' => $week['end'],
                        'status' => 'libur',
                        'efektif' => false,
                        'label' => 'Libur sebelum awal masuk semester',
                        'agendas' => ['Libur sebelum awal masuk semester'],
                    ];
                    continue;
                }

                $coveredDays = [];
                $catCounts = ['libur' => 0, 'ujian' => 0, 'kegiatan' => 0];
                $agendaTitles = [];

                foreach ($events as $ev) {
                    if ($ev['end'] < $week['start'] || $ev['start'] > $week['end']) {
                        continue;
                    }

                    // Ujian Madrasah hanya menutup pekan KBM kelas akhir (VI/IX/XII).
                    if (! $isFinalGrade && self::isUjianMadrasahEvent($ev['judul'])) {
                        continue;
                    }

                    $cat = self::classifyCategory($ev['kategori']);
                    $agendaTitles[$ev['judul']] = true;

                    $day = max($ev['start'], $week['start']);
                    $last = min($ev['end'], $week['end']);
                    while ($day <= $last) {
                        $coveredDays[$day] = true;
                        $catCounts[$cat]++;
                        $day = (new \DateTimeImmutable($day))->modify('+1 day')->format('Y-m-d');
                    }
                }

                $titles = array_keys($agendaTitles);
                $isNonEffective = count($coveredDays) >= 3;

                if ($isNonEffective) {
                    $monthTidakEfektif++;
                    $status = self::dominantCategory($catCounts);
                    $label = implode('; ', $titles);
                } else {
                    $status = 'efektif';
                    $label = count($titles) > 0 ? implode('; ', $titles) : 'Pekan efektif KBM';
                }

                $weekSlots[] = [
                    'pekan' => $pekan,
                    'exists' => true,
                    'start' => $week['start'],
                    'end' => $week['end'],
                    'status' => $status,
                    'efektif' => ! $isNonEffective,
                    'label' => $label,
                    'agendas' => $titles,
                ];
            }

            $calTotalPekan += count($weeks);
            $calTidakEfektif += $monthTidakEfektif;

            foreach ($events as $ev) {
                if ($ev['end'] < $monthStart || $ev['start'] > $monthEnd) {
                    continue;
                }
                $key = $ev['start'].'|'.$ev['end'].'|'.$ev['judul'];
                $semesterAgendas[$key] = [
                    'judul' => $ev['judul'],
                    'kategori' => $ev['kategori'],
                    'tanggalMulai' => $ev['start'],
                    'tanggalSelesai' => $ev['end'],
                ];
            }

            $months[] = [
                'bulan' => $bulan,
                'jumlahPekan' => count($weeks),
                'pekanTidakEfektif' => $monthTidakEfektif,
                'pekanEfektif' => max(0, count($weeks) - $monthTidakEfektif),
                'weeks' => $weekSlots,
            ];
        }

        // Jika guru sudah menyimpan RPE semester ini, pakai total pekan efektif dari RPE.
        $rpeRows = DB::table('rincian_pekan_efektif')
            ->where('user_id', $user->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->get(['jumlah_pekan', 'pekan_tidak_efektif', 'pekan_efektif']);

        $hasRpe = $rpeRows->isNotEmpty();
        $jumlahPekan = $hasRpe ? (int) $rpeRows->sum('jumlah_pekan') : $calTotalPekan;
        $pekanTidakEfektif = $hasRpe ? (int) $rpeRows->sum('pekan_tidak_efektif') : $calTidakEfektif;
        $pekanEfektif = $hasRpe
            ? (int) $rpeRows->sum('pekan_efektif')
            : max(0, $calTotalPekan - $calTidakEfektif);

        return [
            'summary' => [
                'jumlahPekan' => $jumlahPekan,
                'pekanTidakEfektif' => $pekanTidakEfektif,
                'pekanEfektif' => $pekanEfektif,
                'kuotaJp' => $pekanEfektif * $jpPerPekan,
                'sumber' => $hasRpe ? 'rpe' : 'kalender',
            ],
            'months' => $months,
            'agendas' => array_values($semesterAgendas),
        ];
    }

    /**
     * Urutan prioritas JP/pekan per mapel & kelas:
     * 1) JJM resmi di master lembaga_mapel
     * 2) Total jam slot di jadwal_mengajar untuk mapel + kelas tersebut
     * 3) Pengaturan RPE guru / default 2 JP
     */
    private static function resolveJpPerPekan(
        object $user,
        string $tahunPelajaran,
        string $semester,
        string $mapel,
        string $kelas,
    ): int {
        $namaMapel = trim($mapel);
        if ($namaMapel !== '' && $namaMapel !== '-') {
            $jjm = (int) (DB::table('lembaga_mapel')
                ->whereRaw('LOWER(nama) = LOWER(?)', [$namaMapel])
                ->value('jjm') ?? 0);
            if ($jjm > 0) {
                return $jjm;
            }
        }

        $jadwalRows = DB::table('jadwal_mengajar')
            ->where(function ($query) use ($user) {
                $query->where('user_id', $user->id)
                    ->orWhereRaw('LOWER(guru_nama) = LOWER(?)', [$user->nama]);
            })
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->when($namaMapel !== '', fn ($q) => $q->whereRaw('LOWER(mapel) = LOWER(?)', [$namaMapel]))
            ->when(trim($kelas) !== '', fn ($q) => $q->whereRaw('LOWER(kelas) = LOWER(?)', [trim($kelas)]))
            ->get(['jam_ke']);

        $jadwalJp = 0;
        foreach ($jadwalRows as $row) {
            $jadwalJp += self::countJp((string) $row->jam_ke);
        }
        if ($jadwalJp > 0) {
            return $jadwalJp;
        }

        $manual = (int) (DB::table('rpe_pengaturan')
            ->where('user_id', $user->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester)
            ->value('jp_per_pekan') ?? 0);

        return $manual > 0 ? $manual : 2;
    }

    /**
     * @return list<array{start: string, end: string, judul: string, kategori: string}>
     */
    private static function calendarEvents(object $user): array
    {
        $isAdmin = method_exists($user, 'isAdmin') ? $user->isAdmin() : (($user->role ?? '') === 'admin');

        $rows = DB::table('kalender_pendidikan as k')
            ->leftJoin('users as u', 'u.id', '=', 'k.user_id')
            ->where('k.kategori', '<>', 'Hari Efektif')
            ->when(! $isAdmin, function ($query) use ($user) {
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

    private static function classifyCategory(string $kategori): string
    {
        $low = mb_strtolower($kategori);
        if (str_contains($low, 'libur') || str_contains($low, 'cuti')) {
            return 'libur';
        }
        if (str_contains($low, 'ujian') || str_contains($low, 'asesmen')) {
            return 'ujian';
        }

        return 'kegiatan';
    }

    private static function isFinalGrade(string $kelas): bool
    {
        $upper = strtoupper(trim($kelas));

        return (bool) preg_match('/^(?:IX|VI|XII|9|6|12)(?:\b|[-.\s])/', $upper);
    }

    private static function isUjianMadrasahEvent(string $judul): bool
    {
        $low = mb_strtolower($judul);

        return str_contains($low, 'ujian madrasah') || str_contains($low, 'asesmen madrasah');
    }

    private static function findAwalMasuk(object $user, int $year, string $semester): ?string
    {
        $isAdmin = method_exists($user, 'isAdmin') ? $user->isAdmin() : (($user->role ?? '') === 'admin');
        $rangeStart = $semester === 'Genap' ? sprintf('%04d-01-01', $year) : sprintf('%04d-07-01', $year);
        $rangeEnd = $semester === 'Genap' ? sprintf('%04d-01-31', $year) : sprintf('%04d-07-31', $year);

        $date = DB::table('kalender_pendidikan as k')
            ->leftJoin('users as u', 'u.id', '=', 'k.user_id')
            ->where('k.kategori', 'Hari Efektif')
            ->whereBetween('k.tanggal_mulai', [$rangeStart, $rangeEnd])
            ->whereRaw('LOWER(k.judul) LIKE ?', ['%awal%'])
            ->when(! $isAdmin, function ($query) use ($user) {
                $query->where(function ($q) use ($user) {
                    $q->where('k.user_id', $user->id)->orWhere('u.role', 'admin');
                });
            })
            ->orderBy('k.tanggal_mulai')
            ->value('k.tanggal_mulai');

        return $date ? (string) $date : null;
    }

    /**
     * @param  array{libur: int, ujian: int, kegiatan: int}  $counts
     */
    private static function dominantCategory(array $counts): string
    {
        if ($counts['libur'] >= $counts['ujian'] && $counts['libur'] >= $counts['kegiatan'] && $counts['libur'] > 0) {
            return 'libur';
        }
        if ($counts['ujian'] >= $counts['kegiatan'] && $counts['ujian'] > 0) {
            return 'ujian';
        }

        return 'kegiatan';
    }

    private static function periodYear(string $tahunPelajaran, string $semester): int
    {
        $start = (int) substr(trim($tahunPelajaran), 0, 4);
        if ($start < 1900 || $start > 2200) {
            $start = (int) now()->format('Y');
        }

        return $semester === 'Genap' ? $start + 1 : $start;
    }

    /**
     * Satu pekan sekolah dihitung dari hari Senin sampai Sabtu.
     *
     * @return list<array{start: string, end: string}>
     */
    private static function weeksInMonth(int $year, int $month): array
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

    private static function countJp(string $jamKe): int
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
}
