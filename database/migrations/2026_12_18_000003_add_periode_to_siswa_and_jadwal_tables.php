<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $siswaBaru = false;
        if (Schema::hasTable('siswa') && ! Schema::hasColumn('siswa', 'tahun_pelajaran')) {
            Schema::table('siswa', function (Blueprint $table) {
                $table->string('tahun_pelajaran', 30)->default('2026/2027')->after('status');
                $table->index('tahun_pelajaran', 'idx_siswa_tahun_pelajaran');
            });
            $siswaBaru = true;
        }

        $jadwalTahunBaru = false;
        $jadwalSemesterBaru = false;
        if (Schema::hasTable('jadwal_mengajar')) {
            if (! Schema::hasColumn('jadwal_mengajar', 'tahun_pelajaran')) {
                Schema::table('jadwal_mengajar', function (Blueprint $table) {
                    $table->string('tahun_pelajaran', 30)->default('2026/2027')->after('mapel');
                    $table->index('tahun_pelajaran', 'idx_jadwal_tahun_pelajaran');
                });
                $jadwalTahunBaru = true;
            }
            if (! Schema::hasColumn('jadwal_mengajar', 'semester')) {
                Schema::table('jadwal_mengajar', function (Blueprint $table) {
                    $table->string('semester', 10)->default('Ganjil')->after('tahun_pelajaran');
                    $table->index('semester', 'idx_jadwal_semester');
                });
                $jadwalSemesterBaru = true;
            }
        }

        // Data siswa lama tercatat sebagai angkatan tahun pelajaran 2026/2027.
        if ($siswaBaru && Schema::hasTable('siswa')) {
            DB::table('siswa')->update(['tahun_pelajaran' => '2026/2027']);
        }

        // Jadwal lama mengikuti periode aktif saat migrasi dijalankan.
        if (($jadwalTahunBaru || $jadwalSemesterBaru) && Schema::hasTable('jadwal_mengajar')) {
            $profil = Schema::hasTable('lembaga_profil')
                ? DB::table('lembaga_profil')->where('id', 1)->first(['tahun_pelajaran_aktif', 'semester_aktif'])
                : null;
            $tahun = trim((string) ($profil->tahun_pelajaran_aktif ?? ''));
            $tahun = $tahun !== '' ? $tahun : '2026/2027';
            $semester = (string) ($profil->semester_aktif ?? '') === 'Genap' ? 'Genap' : 'Ganjil';

            if ($jadwalTahunBaru) {
                DB::table('jadwal_mengajar')->update(['tahun_pelajaran' => $tahun]);
            }
            if ($jadwalSemesterBaru) {
                DB::table('jadwal_mengajar')->update(['semester' => $semester]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('siswa') && Schema::hasColumn('siswa', 'tahun_pelajaran')) {
            Schema::table('siswa', function (Blueprint $table) {
                $table->dropIndex('idx_siswa_tahun_pelajaran');
                $table->dropColumn('tahun_pelajaran');
            });
        }

        if (Schema::hasTable('jadwal_mengajar')) {
            if (Schema::hasColumn('jadwal_mengajar', 'semester')) {
                Schema::table('jadwal_mengajar', function (Blueprint $table) {
                    $table->dropIndex('idx_jadwal_semester');
                    $table->dropColumn('semester');
                });
            }
            if (Schema::hasColumn('jadwal_mengajar', 'tahun_pelajaran')) {
                Schema::table('jadwal_mengajar', function (Blueprint $table) {
                    $table->dropIndex('idx_jadwal_tahun_pelajaran');
                    $table->dropColumn('tahun_pelajaran');
                });
            }
        }
    }
};
