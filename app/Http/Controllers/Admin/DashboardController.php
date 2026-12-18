<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $periode = PeriodeAktif::current();

        return response()->json([
            'ok' => true,
            'stats' => [
                'guru' => DB::table('users')->count(),
                'daftarGuru' => DB::table('data_guru')->count(),
                'siswa' => DB::table('siswa')
                    ->where('status', 'Aktif')
                    ->where('tahun_pelajaran', $periode['tahun'])
                    ->count(),
                'kalender' => DB::table('kalender_pendidikan')->count(),
                'jadwal' => DB::table('jadwal_mengajar')
                    ->where('tahun_pelajaran', $periode['tahun'])
                    ->where('semester', $periode['semester'])
                    ->count(),
            ],
        ]);
    }
}
