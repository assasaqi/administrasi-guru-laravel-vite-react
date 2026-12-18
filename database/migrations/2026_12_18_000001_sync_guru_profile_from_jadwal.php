<?php

use App\Support\Api;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Sinkronkan mapel & jabatan guru yang masih umum dari jadwal mengajar
     * yang sudah tersimpan. Mapel "-" / kosong diisi mapel jadwal; jabatan
     * "Guru Mata Pelajaran" / "Guru" / kosong menjadi "Guru <mapel>".
     * Jabatan struktural atau khusus tidak diubah.
     */
    public function up(): void
    {
        $schedules = DB::table('jadwal_mengajar')
            ->select(['guru_nama', 'mapel'])
            ->orderBy('id')
            ->get();

        foreach ($schedules as $schedule) {
            $nama = trim((string) ($schedule->guru_nama ?? ''));
            $mapel = trim((string) ($schedule->mapel ?? ''));
            if ($nama === '' || $nama === '-' || $mapel === '' || $mapel === '-') {
                continue;
            }

            $user = DB::table('users')
                ->whereRaw('LOWER(TRIM(nama)) = LOWER(TRIM(?))', [$nama])
                ->first();
            if (! $user || $user->role === 'admin') {
                continue;
            }

            $userUpdates = $this->updatesFor($user, $mapel);
            if ($userUpdates !== []) {
                DB::table('users')->where('id', $user->id)->update($userUpdates);
            }

            $guru = DB::table('data_guru')->where('user_id', $user->id)->first();
            if ($guru) {
                $guruUpdates = $this->updatesFor($guru, $mapel);
                if ($guruUpdates !== []) {
                    DB::table('data_guru')->where('id', $guru->id)->update($guruUpdates);
                }
            }
        }
    }

    public function down(): void
    {
        // Perubahan data mapel/jabatan tidak dikembalikan otomatis.
    }

    /**
     * @return array<string, string>
     */
    private function updatesFor(object $row, string $mapel): array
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
};
