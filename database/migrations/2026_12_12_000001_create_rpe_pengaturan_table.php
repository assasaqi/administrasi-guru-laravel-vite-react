<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Menyimpan alokasi JP per pekan untuk RPE, per guru + tahun pelajaran +
     * semester, agar nilai pengaturan tidak hilang saat halaman dimuat ulang.
     */
    public function up(): void
    {
        if (Schema::hasTable('rpe_pengaturan')) {
            return;
        }

        Schema::create('rpe_pengaturan', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id');
            $table->string('tahun_pelajaran', 30);
            $table->string('semester', 10);
            $table->integer('jp_per_pekan')->default(2);
            $table->timestamp('updated_at')->useCurrent();
            $table->unique(['user_id', 'tahun_pelajaran', 'semester']);
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rpe_pengaturan');
    }
};
