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
        return trim($semester) === 'Genap' ? 'Genap' : self::DEFAULT_SEMESTER;
    }
}
