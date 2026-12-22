<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

class PeriodeAktif
{
    public const DEFAULT_TAHUN = '2026/2027';

    public const DEFAULT_SEMESTER = 'Ganjil';

    /**
     * Tahun pelajaran & semester aktif yang diatur admin di menu Pengaturan.
     *
     * @return array{tahun:string, semester:string}
     */
    public static function current(): array
    {
        $row = null;

        try {
            $row = DB::table('lembaga_profil')
                ->where('id', 1)
                ->first(['tahun_pelajaran_aktif', 'semester_aktif']);
        } catch (\Throwable) {
            $row = null;
        }

        return [
            'tahun' => self::normalizeTahun((string) ($row->tahun_pelajaran_aktif ?? '')),
            'semester' => self::normalizeSemester((string) ($row->semester_aktif ?? '')),
        ];
    }

    public static function tahun(): string
    {
        return self::current()['tahun'];
    }

    public static function semester(): string
    {
        return self::current()['semester'];
    }

    public static function normalizeTahun(string $tahun): string
    {
        $tahun = trim($tahun);

        return $tahun !== '' ? $tahun : self::DEFAULT_TAHUN;
    }

    public static function normalizeSemester(string $semester): string
    {
        $clean = strtolower(trim($semester));

        return str_contains($clean, 'genap') ? 'Genap' : self::DEFAULT_SEMESTER;
    }

    /**
     * Menghitung rentang tanggal kalender (YYYY-MM-DD) untuk tahun pelajaran & semester.
     * Ganjil: Jul–Des tahun pertama; Genap: Jan–Jun tahun kedua.
     *
     * @return array{start:string, end:string}|null
     */
    public static function dateRange(string $tahun, string $semester = ''): ?array
    {
        if (! preg_match('/^(\d{4})\s*\/\s*(\d{4})$/', trim($tahun), $matches)) {
            return null;
        }

        $startYear = (int) $matches[1];
        $endYear = (int) $matches[2];
        $sem = strtolower(trim($semester));

        if ($sem !== '' && str_contains($sem, 'genap')) {
            return ['start' => sprintf('%04d-01-01', $endYear), 'end' => sprintf('%04d-06-30', $endYear)];
        }

        if ($sem !== '' && str_contains($sem, 'ganjil')) {
            return ['start' => sprintf('%04d-07-01', $startYear), 'end' => sprintf('%04d-12-31', $startYear)];
        }

        return ['start' => sprintf('%04d-07-01', $startYear), 'end' => sprintf('%04d-06-30', $endYear)];
    }
}
