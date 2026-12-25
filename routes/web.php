<?php

use App\Http\Controllers\Admin\BackupController;
use App\Http\Controllers\Admin\DaftarGuruController;
use App\Http\Controllers\Admin\DashboardController as AdminDashboardController;
use App\Http\Controllers\Admin\GuruAccountController;
use App\Http\Controllers\Admin\LembagaKelasController;
use App\Http\Controllers\Admin\LembagaMapelController;
use App\Http\Controllers\Admin\LembagaProfilController;
use App\Http\Controllers\Admin\LoginLogController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BahanAjarController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DokumenController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\JadwalController;
use App\Http\Controllers\JurnalController;
use App\Http\Controllers\KalenderController;
use App\Http\Controllers\LaporanCetakController;
use App\Http\Controllers\LkpdController;
use App\Http\Controllers\NilaiController;
use App\Http\Controllers\PerangkatController;
use App\Http\Controllers\PresensiController;
use App\Http\Controllers\ProfilGuruController;
use App\Http\Controllers\ProgramController;
use App\Http\Controllers\RpeController;
use App\Http\Controllers\SiswaController;
use App\Http\Controllers\SpaController;
use App\Http\Controllers\UploadController;
use App\Http\Controllers\WaliKelasController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API
|--------------------------------------------------------------------------
| Semua route di bawah memakai middleware grup "web" (session + cookie +
| proteksi CSRF), sehingga SPA React dapat login memakai session Laravel.
*/

Route::get('/api/health', HealthController::class);

Route::post('/api/auth/login', [AuthController::class, 'login'])->middleware('throttle:15,1');
Route::post('/api/auth/logout', [AuthController::class, 'logout']);
Route::get('/api/auth/me', [AuthController::class, 'me']);
Route::get('/api/auth/config', [AuthController::class, 'config']);

Route::prefix('api')->middleware(['auth', 'active'])->group(function () {
    Route::post('/auth/change-password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1');
    Route::get('/profil-guru', [ProfilGuruController::class, 'show']);

    Route::get('/dashboard', [DashboardController::class, 'index']);

    Route::get('/jurnal', [JurnalController::class, 'index']);
    Route::post('/jurnal', [JurnalController::class, 'store']);
    Route::put('/jurnal/{id}', [JurnalController::class, 'update']);
    Route::delete('/jurnal/{id}', [JurnalController::class, 'destroy']);

    Route::get('/jadwal', [JadwalController::class, 'index']);
    Route::get('/jam-belajar', [JadwalController::class, 'jamBelajar']);
    Route::post('/jadwal', [JadwalController::class, 'store']);
    Route::put('/jadwal/{id}', [JadwalController::class, 'update']);
    Route::delete('/jadwal/{id}', [JadwalController::class, 'destroy']);

    Route::get('/siswa', [SiswaController::class, 'index']);
    Route::post('/siswa', [SiswaController::class, 'store']);
    Route::put('/siswa/{id}', [SiswaController::class, 'update'])->middleware('admin');
    Route::delete('/siswa/{id}', [SiswaController::class, 'destroy'])->middleware('admin');

    Route::get('/presensi', [PresensiController::class, 'index']);
    Route::post('/presensi', [PresensiController::class, 'store']);
    Route::get('/presensi/{id}', [PresensiController::class, 'show']);
    Route::put('/presensi/{id}', [PresensiController::class, 'update']);
    Route::delete('/presensi/{id}', [PresensiController::class, 'destroy']);

    Route::get('/bahan-ajar', [BahanAjarController::class, 'index']);
    Route::post('/bahan-ajar', [BahanAjarController::class, 'store']);
    Route::put('/bahan-ajar/{id}', [BahanAjarController::class, 'update']);
    Route::delete('/bahan-ajar/{id}', [BahanAjarController::class, 'destroy']);

    Route::get('/lkpd', [LkpdController::class, 'index']);
    Route::post('/lkpd', [LkpdController::class, 'store']);
    Route::put('/lkpd/{id}', [LkpdController::class, 'update']);
    Route::delete('/lkpd/{id}', [LkpdController::class, 'destroy']);

    foreach (['perencanaan', 'penilaian'] as $module) {
        Route::get('/'.$module, [DokumenController::class, 'index'])->defaults('module', $module);
        Route::post('/'.$module, [DokumenController::class, 'store'])->defaults('module', $module);
        Route::put('/'.$module.'/{id}', [DokumenController::class, 'update'])->defaults('module', $module);
        Route::delete('/'.$module.'/{id}', [DokumenController::class, 'destroy'])->defaults('module', $module);
    }

    Route::post('/uploads', [UploadController::class, 'store'])->middleware('throttle:20,1');
    Route::get('/uploads/{folder}/{filename}', [UploadController::class, 'show']);

    Route::get('/nilai', [NilaiController::class, 'index']);
    Route::get('/nilai/rekap', [NilaiController::class, 'rekap']);
    Route::post('/nilai', [NilaiController::class, 'store']);
    Route::get('/nilai/{id}', [NilaiController::class, 'show']);
    Route::put('/nilai/{id}', [NilaiController::class, 'update']);
    Route::delete('/nilai/{id}', [NilaiController::class, 'destroy']);

    Route::get('/kalender', [KalenderController::class, 'index']);
    Route::post('/kalender', [KalenderController::class, 'store']);
    Route::put('/kalender/{id}', [KalenderController::class, 'update']);
    Route::delete('/kalender/{id}', [KalenderController::class, 'destroy']);

    Route::get('/program', [ProgramController::class, 'show']);
    Route::post('/program/item', [ProgramController::class, 'storeItem']);
    Route::put('/program/item/{id}', [ProgramController::class, 'updateItem']);
    Route::delete('/program/item/{id}', [ProgramController::class, 'destroyItem']);

    Route::get('/perangkat', [PerangkatController::class, 'index']);
    Route::put('/perangkat', [PerangkatController::class, 'save']);
    Route::delete('/perangkat/{id}', [PerangkatController::class, 'destroy']);

    Route::get('/rpe', [RpeController::class, 'index']);
    Route::post('/rpe', [RpeController::class, 'store']);
    Route::post('/rpe/generate', [RpeController::class, 'generate']);
    Route::post('/rpe/hitung', [RpeController::class, 'preview']);
    Route::get('/rpe/pengaturan', [RpeController::class, 'settings']);
    Route::put('/rpe/pengaturan', [RpeController::class, 'saveSettings']);
    Route::put('/rpe/{id}', [RpeController::class, 'update']);
    Route::delete('/rpe/{id}', [RpeController::class, 'destroy']);

    Route::get('/laporan-cetak', LaporanCetakController::class);

    Route::get('/wali-kelas/kelas', [WaliKelasController::class, 'kelas']);
    Route::get('/wali-kelas/rekap', [WaliKelasController::class, 'rekap']);
    Route::post('/wali-kelas/catatan', [WaliKelasController::class, 'storeCatatan']);
    Route::put('/wali-kelas/catatan/{id}', [WaliKelasController::class, 'updateCatatan']);
    Route::delete('/wali-kelas/catatan/{id}', [WaliKelasController::class, 'destroyCatatan']);

    Route::get('/lembaga/profil', [LembagaProfilController::class, 'publicProfil']);
    Route::get('/lembaga/kelas', [LembagaProfilController::class, 'publicKelas']);
    Route::get('/lembaga/mapel', [LembagaProfilController::class, 'publicMapel']);

    Route::prefix('admin')->middleware('admin')->group(function () {
        Route::get('/dashboard', [AdminDashboardController::class, 'index']);
        Route::get('/login-logs', [LoginLogController::class, 'index']);

        Route::get('/guru', [GuruAccountController::class, 'index']);
        Route::post('/guru', [GuruAccountController::class, 'store']);
        Route::put('/guru/{id}', [GuruAccountController::class, 'update']);
        Route::delete('/guru/{id}', [GuruAccountController::class, 'destroy']);

        Route::get('/daftar-guru', [DaftarGuruController::class, 'index']);
        Route::post('/daftar-guru', [DaftarGuruController::class, 'store']);
        Route::post('/daftar-guru/import', [DaftarGuruController::class, 'import']);
        Route::put('/daftar-guru/{id}', [DaftarGuruController::class, 'update']);
        Route::delete('/daftar-guru/{id}', [DaftarGuruController::class, 'destroy']);
        Route::post('/daftar-guru/{id}/reset-password', [DaftarGuruController::class, 'resetPassword']);
        Route::patch('/daftar-guru/{id}/status', [DaftarGuruController::class, 'toggleStatus']);

        Route::get('/lembaga/profil', [LembagaProfilController::class, 'show']);
        Route::put('/lembaga/profil', [LembagaProfilController::class, 'update']);
        Route::post('/lembaga/profil/sync', [LembagaProfilController::class, 'sync']);
        Route::get('/pengaturan', [LembagaProfilController::class, 'showPengaturan']);
        Route::put('/pengaturan', [LembagaProfilController::class, 'updatePengaturan']);

        Route::get('/lembaga/mapel', [LembagaMapelController::class, 'index']);
        Route::post('/lembaga/mapel', [LembagaMapelController::class, 'store']);
        Route::post('/lembaga/mapel/sync', [LembagaMapelController::class, 'sync']);
        Route::post('/lembaga/mapel/{id}/reorder', [LembagaMapelController::class, 'reorder']);
        Route::put('/lembaga/mapel/{id}', [LembagaMapelController::class, 'update']);
        Route::delete('/lembaga/mapel/{id}', [LembagaMapelController::class, 'destroy']);

        Route::get('/lembaga/kelas', [LembagaKelasController::class, 'index']);
        Route::post('/lembaga/kelas', [LembagaKelasController::class, 'store']);
        Route::post('/lembaga/kelas/bulk', [LembagaKelasController::class, 'bulk']);
        Route::put('/lembaga/kelas/{id}', [LembagaKelasController::class, 'update']);
        Route::delete('/lembaga/kelas/{id}', [LembagaKelasController::class, 'destroy']);

        Route::get('/siswa', [SiswaController::class, 'index']);
        Route::get('/siswa/riwayat', [SiswaController::class, 'riwayat']);
        Route::post('/siswa', [SiswaController::class, 'store']);
        Route::post('/siswa/import', [SiswaController::class, 'import']);
        Route::post('/siswa/pindah-kelas', [SiswaController::class, 'pindahKelas']);
        Route::post('/siswa/naik-kelas', [SiswaController::class, 'naikKelas']);
        Route::patch('/siswa/{id}/status', [SiswaController::class, 'updateStatus']);
        Route::put('/siswa/{id}', [SiswaController::class, 'update']);
        Route::delete('/siswa/{id}', [SiswaController::class, 'destroy']);

        Route::post('/jadwal', [JadwalController::class, 'storeAdmin']);
        Route::put('/jadwal/{id}', [JadwalController::class, 'updateAdmin']);
        Route::delete('/jadwal/{id}', [JadwalController::class, 'destroyAdmin']);
        Route::put('/jam-belajar', [JadwalController::class, 'updateJamBelajar']);

        Route::get('/backup', [BackupController::class, 'index']);
        Route::post('/backup', [BackupController::class, 'store']);
        Route::post('/backup/restore', [BackupController::class, 'restore']);
        Route::post('/backup/restore-chunk', [BackupController::class, 'restoreChunk']);
        Route::post('/backup/restore-chunked', [BackupController::class, 'restoreChunked']);
        Route::get('/backup/{filename}/download', [BackupController::class, 'download']);
        Route::delete('/backup/{filename}', [BackupController::class, 'destroy']);
    });
});

/*
|--------------------------------------------------------------------------
| SPA (React + Vite)
|--------------------------------------------------------------------------
*/

Route::get('/{any?}', [SpaController::class, 'index'])->where('any', '.*');
