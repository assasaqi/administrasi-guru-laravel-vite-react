<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('bahan_ajar') && ! Schema::hasColumn('bahan_ajar', 'data')) {
            Schema::table('bahan_ajar', function (Blueprint $table) {
                $table->json('data')->nullable();
            });
        }

        if (Schema::hasTable('lkpd_guru') && ! Schema::hasColumn('lkpd_guru', 'data')) {
            Schema::table('lkpd_guru', function (Blueprint $table) {
                $table->json('data')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('bahan_ajar') && Schema::hasColumn('bahan_ajar', 'data')) {
            Schema::table('bahan_ajar', function (Blueprint $table) {
                $table->dropColumn('data');
            });
        }

        if (Schema::hasTable('lkpd_guru') && Schema::hasColumn('lkpd_guru', 'data')) {
            Schema::table('lkpd_guru', function (Blueprint $table) {
                $table->dropColumn('data');
            });
        }
    }
};
