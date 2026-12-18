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

        Schema::table('lembaga_profil', function (Blueprint $table) {
            if (! Schema::hasColumn('lembaga_profil', 'logo_url')) {
                $table->string('logo_url', 512)->default('')->after('nama_madrasah');
            }
            if (! Schema::hasColumn('lembaga_profil', 'kecamatan')) {
                $table->string('kecamatan', 150)->default('')->after('alamat');
            }
            if (! Schema::hasColumn('lembaga_profil', 'kabupaten_kota')) {
                $table->string('kabupaten_kota', 150)->default('')->after('kecamatan');
            }
            if (! Schema::hasColumn('lembaga_profil', 'provinsi')) {
                $table->string('provinsi', 150)->default('')->after('kabupaten_kota');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('lembaga_profil')) {
            return;
        }

        Schema::table('lembaga_profil', function (Blueprint $table) {
            foreach (['logo_url', 'kecamatan', 'kabupaten_kota', 'provinsi'] as $column) {
                if (Schema::hasColumn('lembaga_profil', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }
};
