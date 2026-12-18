<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $siswaIdUnsigned = $this->isColumnUnsigned('siswa', 'id');
        $usersIdUnsigned = $this->isColumnUnsigned('users', 'id');

        if (DB::getDriverName() === 'mysql' && Schema::hasTable('siswa')) {
            $col = DB::selectOne(
                'SELECT DATA_TYPE, COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
                ['siswa', 'status'],
            );
            $colType = strtolower((string) ($col->COLUMN_TYPE ?? ''));
            if ($col && strtolower((string) $col->DATA_TYPE) === 'enum' && ! str_contains($colType, "'alumni'")) {
                DB::statement("ALTER TABLE `siswa` MODIFY COLUMN `status` ENUM('Aktif','Mutasi','Alumni') NOT NULL DEFAULT 'Aktif'");
            }
        }

        if (! Schema::hasTable('siswa_riwayat')) {
            Schema::create('siswa_riwayat', function (Blueprint $table) use ($siswaIdUnsigned, $usersIdUnsigned) {
                $table->increments('id');
                if ($siswaIdUnsigned) {
                    $table->unsignedInteger('siswa_id')->nullable();
                } else {
                    $table->integer('siswa_id')->nullable();
                }
                $table->string('nis', 40)->default('-');
                $table->string('nama_siswa', 150);
                /** pindah_kelas | naik_kelas | lulus | mutasi | aktif_kembali */
                $table->string('jenis', 30);
                $table->string('kelas_asal', 50)->default('');
                $table->string('kelas_tujuan', 50)->default('');
                $table->string('tahun_pelajaran', 30)->default('');
                $table->string('keterangan', 255)->default('');
                if ($usersIdUnsigned) {
                    $table->unsignedInteger('actor_user_id')->nullable();
                } else {
                    $table->integer('actor_user_id')->nullable();
                }
                $table->timestamp('created_at')->useCurrent();
                $table->index(['siswa_id', 'created_at'], 'idx_siswa_riwayat_siswa');
                $table->foreign('siswa_id')->references('id')->on('siswa')->nullOnDelete();
                $table->foreign('actor_user_id')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('penilaian_nilai')) {
            Schema::create('penilaian_nilai', function (Blueprint $table) use ($usersIdUnsigned) {
                $table->increments('id');
                if ($usersIdUnsigned) {
                    $table->unsignedInteger('user_id');
                } else {
                    $table->integer('user_id');
                }
                $table->string('nama_guru', 150);
                $table->string('tahun_pelajaran', 30);
                $table->string('semester', 10);
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->string('judul', 200);
                $table->string('kategori', 60)->default('Formatif');
                $table->integer('kkm')->default(75);
                $table->string('tanggal', 20)->default('');
                $table->text('keterangan')->nullable();
                $table->timestamp('created_at')->useCurrent();
                $table->timestamp('updated_at')->nullable();
                $table->index(['user_id', 'kelas', 'mapel'], 'idx_nilai_user_kelas');
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('penilaian_nilai_item')) {
            Schema::create('penilaian_nilai_item', function (Blueprint $table) use ($siswaIdUnsigned) {
                $table->increments('id');
                $table->unsignedInteger('penilaian_id');
                if ($siswaIdUnsigned) {
                    $table->unsignedInteger('siswa_id')->nullable();
                } else {
                    $table->integer('siswa_id')->nullable();
                }
                $table->string('nis', 40)->default('-');
                $table->string('nama_siswa', 150);
                $table->integer('nilai')->default(0);
                $table->integer('remedial')->nullable();
                $table->string('pengayaan', 255)->default('');
                $table->string('catatan', 255)->default('');
                $table->timestamp('updated_at')->nullable();
                $table->index(['penilaian_id', 'nama_siswa'], 'idx_nilai_item_penilaian');
                $table->foreign('penilaian_id')->references('id')->on('penilaian_nilai')->cascadeOnDelete();
                $table->foreign('siswa_id')->references('id')->on('siswa')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('penilaian_nilai_item');
        Schema::dropIfExists('penilaian_nilai');
        Schema::dropIfExists('siswa_riwayat');
    }

    private function isColumnUnsigned(string $table, string $column): bool
    {
        if (DB::getDriverName() !== 'mysql') {
            return true;
        }

        $row = DB::selectOne(
            'SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
            [$table, $column],
        );

        return $row ? str_contains(strtolower((string) $row->COLUMN_TYPE), 'unsigned') : true;
    }
};
