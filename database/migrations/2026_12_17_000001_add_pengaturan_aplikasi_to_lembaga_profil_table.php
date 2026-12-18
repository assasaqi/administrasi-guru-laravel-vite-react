<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('lembaga_profil')) {
            return;
        }

        if (! Schema::hasColumn('lembaga_profil', 'sistem_penilaian')) {
            Schema::table('lembaga_profil', function (Blueprint $table) {
                $table->string('sistem_penilaian', 20)->default('paket');
            });
        }

        if (! Schema::hasColumn('lembaga_profil', 'fitur_mobile')) {
            Schema::table('lembaga_profil', function (Blueprint $table) {
                $table->boolean('fitur_mobile')->default(false);
            });
        }

        if (! Schema::hasColumn('lembaga_profil', 'recaptcha_aktif')) {
            Schema::table('lembaga_profil', function (Blueprint $table) {
                $table->boolean('recaptcha_aktif')->default(false);
            });
        }

        if (! Schema::hasColumn('lembaga_profil', 'recaptcha_site_key')) {
            Schema::table('lembaga_profil', function (Blueprint $table) {
                $table->string('recaptcha_site_key', 255)->default('');
            });
        }

        if (! Schema::hasColumn('lembaga_profil', 'recaptcha_secret_key')) {
            Schema::table('lembaga_profil', function (Blueprint $table) {
                $table->string('recaptcha_secret_key', 255)->default('');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('lembaga_profil')) {
            return;
        }

        foreach ([
            'recaptcha_secret_key',
            'recaptcha_site_key',
            'recaptcha_aktif',
            'fitur_mobile',
            'sistem_penilaian',
        ] as $column) {
            if (Schema::hasColumn('lembaga_profil', $column)) {
                Schema::table('lembaga_profil', function (Blueprint $table) use ($column) {
                    $table->dropColumn($column);
                });
            }
        }
    }
};
