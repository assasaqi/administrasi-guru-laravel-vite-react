<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('jurnal_kbm')) {
            Schema::create('jurnal_kbm', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('username', 64);
                $table->string('nama_guru', 150);
                $table->date('tanggal');
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->string('jam_ke', 120);
                $table->text('tujuan_pembelajaran');
                $table->text('bahan_ajar');
                $table->string('lkpd');
                $table->string('tautan', 512)->default('');
                $table->integer('total_siswa');
                $table->integer('siswa_hadir');
                $table->integer('siswa_tidak_hadir');
                $table->text('daftar_tidak_hadir');
                $table->string('status_keterlaksanaan', 150);
                $table->text('catatan_khusus');
                $table->timestamp('created_at')->useCurrent();
                $table->index(['user_id', 'tanggal'], 'idx_jurnal_user_tanggal');
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('siswa')) {
            Schema::create('siswa', function (Blueprint $table) {
                $table->increments('id');
                $table->string('kelas', 50);
                $table->string('nis', 40)->default('-');
                $table->string('nisn', 40)->default('');
                $table->string('nama', 150);
                $table->string('jk', 2)->default('L');
                $table->string('tempat_lahir', 100)->default('');
                $table->string('tanggal_lahir', 20)->default('');
                $table->string('status', 20)->default('Aktif');
                $table->string('foto_url', 512)->default('');
                $table->timestamp('created_at')->useCurrent();
                $table->index('kelas', 'idx_siswa_kelas');
            });
        }

        if (! Schema::hasTable('jadwal_mengajar')) {
            Schema::create('jadwal_mengajar', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id')->nullable();
                $table->string('guru_nama', 150);
                $table->string('hari', 30);
                $table->string('jam_ke', 60);
                $table->string('kelas', 50);
                $table->string('mapel', 120);
                $table->string('keterangan', 255)->default('');
                $table->timestamp('created_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('presensi_siswa')) {
            Schema::create('presensi_siswa', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('username', 64);
                $table->string('nama_guru', 150);
                $table->date('tanggal');
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->string('jam_ke', 60);
                $table->integer('total');
                $table->integer('hadir');
                $table->integer('sakit');
                $table->integer('izin');
                $table->integer('alpa');
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('detail_presensi_siswa')) {
            Schema::create('detail_presensi_siswa', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('presensi_id');
                $table->unsignedInteger('user_id');
                $table->date('tanggal');
                $table->string('kelas', 50);
                $table->string('jam_ke', 60);
                $table->string('nis', 40);
                $table->string('nama_siswa', 150);
                $table->string('status', 2)->default('H');
                $table->string('catatan', 255)->default('');
                $table->foreign('presensi_id')->references('id')->on('presensi_siswa')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('bahan_ajar')) {
            Schema::create('bahan_ajar', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('nama_guru', 150);
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->string('judul', 200);
                $table->string('jenis', 100);
                $table->string('tautan', 512)->default('');
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('lkpd_guru')) {
            Schema::create('lkpd_guru', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('nama_guru', 150);
                $table->string('mapel', 120);
                $table->string('kelas', 50);
                $table->string('judul', 200);
                $table->string('jenis', 100);
                $table->string('tautan', 512)->default('');
                $table->text('deskripsi');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('perencanaan_pembelajaran')) {
            Schema::create('perencanaan_pembelajaran', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('nama_guru', 150);
                $table->string('mapel', 120);
                $table->string('jenis', 120);
                $table->string('kelas', 50);
                $table->string('semester', 30);
                $table->string('tahun', 30);
                $table->string('tautan', 512)->default('');
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('penilaian_asesmen')) {
            Schema::create('penilaian_asesmen', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('nama_guru', 150);
                $table->string('mapel', 120);
                $table->string('jenis', 120);
                $table->string('kelas', 50);
                $table->string('semester', 30);
                $table->string('tahun', 30);
                $table->string('tautan', 512)->default('');
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('kalender_pendidikan')) {
            Schema::create('kalender_pendidikan', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->date('tanggal_mulai');
                $table->date('tanggal_selesai');
                $table->string('judul', 200);
                $table->string('kategori', 100);
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('rincian_pekan_efektif')) {
            Schema::create('rincian_pekan_efektif', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('tahun_pelajaran', 30);
                $table->string('semester', 10);
                $table->string('bulan', 30);
                $table->integer('jumlah_pekan');
                $table->integer('pekan_tidak_efektif');
                $table->integer('pekan_efektif');
                $table->text('keterangan');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }

        if (! Schema::hasTable('data_guru')) {
            Schema::create('data_guru', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id')->nullable();
                $table->string('nuptk_nik', 40)->default('');
                $table->string('nip', 40)->default('');
                $table->string('nama', 150);
                $table->string('jk', 2)->default('');
                $table->string('pendidikan', 30)->default('');
                $table->string('tempat_lahir', 100)->default('');
                $table->string('tanggal_lahir', 20)->default('');
                $table->string('wali_kelas', 30)->default('');
                $table->string('foto_url', 512)->default('');
                $table->string('password_hash', 255)->default('');
                $table->text('password_enc');
                $table->string('mapel', 120)->default('-');
                $table->string('jabatan', 120)->default('Guru Mata Pelajaran');
                $table->string('status', 20)->default('Aktif');
                $table->timestamp('created_at')->useCurrent();
                $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('lembaga_profil')) {
            Schema::create('lembaga_profil', function (Blueprint $table) {
                $table->unsignedInteger('id')->primary();
                $table->string('nama_madrasah', 150);
                $table->string('nsm', 50)->default('');
                $table->string('npsn', 50)->default('');
                $table->text('alamat');
                $table->string('telepon', 40)->default('');
                $table->string('email', 120)->default('');
                $table->string('kepala_madrasah', 150)->default('');
                $table->string('nip_kepala', 50)->default('');
                $table->string('tahun_pelajaran_aktif', 30)->default('2026/2027');
                $table->string('semester_aktif', 10)->default('Ganjil');
                $table->timestamp('updated_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('lembaga_mapel')) {
            Schema::create('lembaga_mapel', function (Blueprint $table) {
                $table->increments('id');
                $table->string('kode', 30);
                $table->string('nama', 120);
                $table->string('induk', 120)->default('');
                $table->string('kelompok', 60)->default('Umum');
                $table->string('jurusan', 40)->default('UMUM');
                $table->string('kurikulum', 60)->default('Kurikulum Merdeka');
                $table->boolean('mapel_pilihan')->default(false);
                $table->integer('jjm')->default(0);
                $table->integer('urutan')->default(1);
                $table->integer('kkm')->default(75);
                $table->timestamp('created_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('lembaga_kelas')) {
            Schema::create('lembaga_kelas', function (Blueprint $table) {
                $table->increments('id');
                $table->string('tingkat', 10)->default('VII');
                $table->string('nama', 40)->unique();
                $table->string('nama_alias', 60)->default('');
                $table->string('wali_kelas', 150)->default('');
                $table->string('jurusan', 40)->default('UMUM');
                $table->string('jenis', 40)->default('Paket');
                $table->string('kurikulum', 40)->default('Kurmer');
                $table->string('jenis_nama_kelas', 20)->default('Huruf');
                $table->integer('kapasitas')->default(32);
                $table->timestamp('created_at')->useCurrent();
            });
        }

        if (! Schema::hasTable('checklist_supervisi')) {
            Schema::create('checklist_supervisi', function (Blueprint $table) {
                $table->increments('id');
                $table->string('username_guru', 64);
                $table->string('nama_guru', 150);
                $table->string('kategori', 100);
                $table->string('nama_dokumen', 200);
                $table->string('status', 30)->default('Lengkap');
                $table->text('catatan_operator');
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        foreach ([
            'checklist_supervisi',
            'lembaga_kelas',
            'lembaga_mapel',
            'lembaga_profil',
            'data_guru',
            'rincian_pekan_efektif',
            'kalender_pendidikan',
            'penilaian_asesmen',
            'perencanaan_pembelajaran',
            'lkpd_guru',
            'bahan_ajar',
            'detail_presensi_siswa',
            'presensi_siswa',
            'jadwal_mengajar',
            'siswa',
            'jurnal_kbm',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
