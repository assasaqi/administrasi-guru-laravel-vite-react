<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Akun guru/operator. Kolom password memakai nama `password_hash`
     * agar tetap kompatibel dengan data hasil migrasi dari aplikasi lama.
     */
    public function up(): void
    {
        if (Schema::hasTable('users')) {
            return;
        }

        Schema::create('users', function (Blueprint $table) {
            $table->increments('id');
            $table->string('username', 64)->unique();
            $table->string('password_hash');
            $table->string('nama', 150);
            $table->string('mapel', 120)->default('');
            $table->string('role', 20)->default('guru');
            $table->string('jabatan', 120)->default('Guru Mata Pelajaran');
            $table->string('status', 20)->default('Aktif');
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
