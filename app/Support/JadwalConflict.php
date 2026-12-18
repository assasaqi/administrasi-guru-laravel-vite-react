<?php

namespace App\Support;

final class JadwalConflict
{
    /**
     * Ambil nomor jam pelajaran dari teks bebas, mis. "Jam ke-1, Jam ke-2"
     * atau "Jam ke-3 - Jam ke-4".
     */
    public static function parseJamSlots(string $raw): array
    {
        $cleaned = preg_replace('/\([^)]*\)/', ' ', $raw) ?? $raw;
        $cleaned = preg_replace('/\b\d{1,2}[.:]\d{2}(?:\s*-\s*\d{1,2}[.:]\d{2})?\b/', ' ', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/jam\s*(?:ke)?\s*-?/i', ' ', $cleaned) ?? $cleaned;

        $slots = [];
        $cleaned = preg_replace_callback('/\b(\d{1,2})\s*-\s*(\d{1,2})\b/', function (array $m) use (&$slots): string {
            $start = (int) $m[1];
            $end = (int) $m[2];
            if ($start >= 1 && $end <= 12 && $start <= $end) {
                for ($n = $start; $n <= $end; $n++) {
                    $slots[$n] = true;
                }
            }

            return ' ';
        }, $cleaned) ?? $cleaned;

        if (preg_match_all('/\b(\d{1,2})\b/', $cleaned, $matches)) {
            foreach ($matches[1] as $rawNumber) {
                $n = (int) $rawNumber;
                if ($n >= 1 && $n <= 12) {
                    $slots[$n] = true;
                }
            }
        }

        $numbers = array_keys($slots);
        sort($numbers);

        return $numbers;
    }

    /**
     * @param  array{guruNama:string,hari:string,jamKe:string,kelas:string}  $candidate
     * @param  array<int, array{guruNama:string,hari:string,jamKe:string,kelas:string,mapel:string,id:int}>  $existing
     * @return array<int, string>
     */
    public static function find(array $candidate, array $existing, ?int $ignoreId = null): array
    {
        $norm = static fn (mixed $value): string => strtolower(trim((string) $value));

        $candHari = $norm($candidate['hari'] ?? '');
        $candGuru = $norm($candidate['guruNama'] ?? '');
        $candKelas = $norm($candidate['kelas'] ?? '');
        $candSlots = self::parseJamSlots((string) ($candidate['jamKe'] ?? ''));
        $conflicts = [];

        foreach ($existing as $item) {
            if ($ignoreId !== null && (int) $item['id'] === $ignoreId) {
                continue;
            }
            if ($norm($item['hari'] ?? '') !== $candHari) {
                continue;
            }

            $itemSlots = self::parseJamSlots((string) ($item['jamKe'] ?? ''));
            if (count($candSlots) > 0 && count($itemSlots) > 0) {
                if (count(array_intersect($candSlots, $itemSlots)) === 0) {
                    continue;
                }
            } elseif ($norm($candidate['jamKe'] ?? '') !== $norm($item['jamKe'] ?? '')) {
                continue;
            }

            if ($candGuru !== '' && $candGuru !== '-' && $norm($item['guruNama'] ?? '') === $candGuru) {
                $conflicts[] = sprintf(
                    'Bentrok Guru: %s sudah mengajar kelas %s (%s) pada %s (%s).',
                    $item['guruNama'],
                    $item['kelas'],
                    $item['mapel'],
                    $item['hari'],
                    $item['jamKe'],
                );
            }

            if ($candKelas !== '' && $norm($item['kelas'] ?? '') === $candKelas) {
                $conflicts[] = sprintf(
                    'Bentrok Kelas: Kelas %s sudah dijadwalkan bersama %s (%s) pada %s (%s).',
                    $item['kelas'],
                    $item['guruNama'],
                    $item['mapel'],
                    $item['hari'],
                    $item['jamKe'],
                );
            }
        }

        return $conflicts;
    }
}
