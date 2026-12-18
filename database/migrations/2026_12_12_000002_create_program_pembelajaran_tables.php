<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('program_pembelajaran')) {
            Schema::create('program_pembelajaran', function (Blueprint $table) {
                $table->increments('id');
                $table->integer('user_id');
                $table->string('nama_guru', 150);
                // prota = Program Tahunan, prosem = Program Semester.
                $table->string('jenis', 20);
                $table->string('tahun_pelajaran', 30);
                // Kosong untuk Prota; Ganjil/Genap untuk Prosem.
                $table->string('semester', 10)->default('');
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->timestamp('created_at')->useCurrent();
                $table->unique(
                    ['user_id', 'jenis', 'tahun_pelajaran', 'semester', 'mapel', 'kelas'],
                    'program_pembelajaran_unique',
                );
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('program_pembelajaran_item')) {
            Schema::create('program_pembelajaran_item', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('program_id');
                $table->integer('urutan');
                $table->string('elemen', 150)->default('');
                $table->text('tujuan_pembelajaran');
                $table->text('materi_pokok')->nullable();
                $table->integer('alokasi_jp')->default(0);
                // Penempatan semester pada Prota; kosong untuk Prosem.
                $table->string('semester', 10)->default('');
                // JSON: { "Juli": [1, 2], ... } untuk matriks Prosem.
                $table->text('distribusi')->nullable();
                $table->text('keterangan')->nullable();
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('program_id')->references('id')->on('program_pembelajaran')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('program_pembelajaran_item');
        Schema::dropIfExists('program_pembelajaran');
    }
};
