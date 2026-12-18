<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('catatan_wali_kelas')) {
            return;
        }

        $siswaIdUnsigned = $this->isColumnUnsigned('siswa', 'id');
        $usersIdUnsigned = $this->isColumnUnsigned('users', 'id');

        Schema::create('catatan_wali_kelas', function (Blueprint $table) use ($siswaIdUnsigned, $usersIdUnsigned) {
            $table->increments('id');
            if ($usersIdUnsigned) {
                $table->unsignedInteger('user_id');
            } else {
                $table->integer('user_id');
            }
            $table->string('nama_guru', 150);
            $table->string('kelas', 50);
            if ($siswaIdUnsigned) {
                $table->unsignedInteger('siswa_id')->nullable();
            } else {
                $table->integer('siswa_id')->nullable();
            }
            $table->string('nis', 40)->default('-');
            $table->string('nama_siswa', 150)->default('');
            $table->date('tanggal');
            $table->string('kategori', 40)->default('Akademik');
            $table->text('catatan');
            $table->string('tindak_lanjut', 255)->default('');
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('updated_at')->nullable();
            $table->index(['kelas', 'tanggal'], 'idx_catatan_wali_kelas');
            $table->index(['user_id', 'kelas'], 'idx_catatan_wali_user');
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('siswa_id')->references('id')->on('siswa')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('catatan_wali_kelas');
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
