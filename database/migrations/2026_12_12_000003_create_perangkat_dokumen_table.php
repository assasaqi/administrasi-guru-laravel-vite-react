<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Dokumen perangkat pembelajaran terstruktur: CP & ATP, Modul Ajar/RPP,
     * dan KKTP. Isi dokumen disimpan sebagai JSON karena tiap jenis punya
     * bentuk berbeda (daftar tujuan vs. formulir modul).
     */
    public function up(): void
    {
        if (Schema::hasTable('perangkat_dokumen')) {
            return;
        }

        Schema::create('perangkat_dokumen', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id');
            $table->string('nama_guru', 150);
            /** atp | modul | kktp */
            $table->string('jenis', 20);
            $table->string('tahun_pelajaran', 30);
            $table->string('semester', 10);
            $table->string('mapel', 120);
            $table->string('kelas', 50);
            $table->string('fase', 10)->default('D');
            /** Topik modul; kosong untuk ATP/KKTP. */
            $table->string('judul', 200)->default('');
            $table->json('data');
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('updated_at')->nullable();
            $table->unique(
                ['user_id', 'jenis', 'tahun_pelajaran', 'semester', 'mapel', 'kelas', 'judul'],
                'perangkat_dokumen_unique',
            );
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('perangkat_dokumen');
    }
};
