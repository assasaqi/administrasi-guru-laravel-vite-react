<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $profil = Schema::hasTable('lembaga_profil')
            ? DB::table('lembaga_profil')->where('id', 1)->first(['tahun_pelajaran_aktif', 'semester_aktif'])
            : null;
        $tahun = trim((string) ($profil->tahun_pelajaran_aktif ?? ''));
        $tahun = $tahun !== '' ? $tahun : '2026/2027';
        $semester = (string) ($profil->semester_aktif ?? '') === 'Genap' ? 'Genap' : 'Ganjil';

        foreach (['bahan_ajar', 'lkpd_guru'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            $addedTahun = false;
            $addedSemester = false;

            if (! Schema::hasColumn($tableName, 'tahun_pelajaran')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    $table->string('tahun_pelajaran', 30)->default('2026/2027')->after('kelas');
                    $table->index('tahun_pelajaran', "idx_{$tableName}_tahun_pelajaran");
                });
                $addedTahun = true;
            }

            if (! Schema::hasColumn($tableName, 'semester')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    $table->string('semester', 10)->default('Ganjil')->after('tahun_pelajaran');
                    $table->index('semester', "idx_{$tableName}_semester");
                });
                $addedSemester = true;
            }

            if ($addedTahun) {
                DB::table($tableName)->update(['tahun_pelajaran' => $tahun]);
            }
            if ($addedSemester) {
                DB::table($tableName)->update(['semester' => $semester]);
            }
        }
    }

    public function down(): void
    {
        foreach (['bahan_ajar', 'lkpd_guru'] as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            if (Schema::hasColumn($tableName, 'semester')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    $table->dropIndex("idx_{$tableName}_semester");
                    $table->dropColumn('semester');
                });
            }

            if (Schema::hasColumn($tableName, 'tahun_pelajaran')) {
                Schema::table($tableName, function (Blueprint $table) use ($tableName) {
                    $table->dropIndex("idx_{$tableName}_tahun_pelajaran");
                    $table->dropColumn('tahun_pelajaran');
                });
            }
        }
    }
};
