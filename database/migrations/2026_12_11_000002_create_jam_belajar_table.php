<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('jam_belajar')) {
            return;
        }

        Schema::create('jam_belajar', function (Blueprint $table) {
            $table->id();
            $table->string('hari', 12)->unique();
            $table->string('jam_masuk', 5)->default('07:00');
            $table->string('jam_pulang', 5)->default('13:00');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('jam_belajar');
    }
};
