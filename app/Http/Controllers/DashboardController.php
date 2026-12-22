<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $periode = PeriodeAktif::current();
        $tahun = $periode['tahun'];
        $semester = $periode['semester'];
        $range = PeriodeAktif::dateRange($tahun, $semester);
        $semesterVariants = [$semester, "Semester {$semester}"];

        $jurnalQuery = DB::table('jurnal_kbm')->where('user_id', $user->id);
        $presensiQuery = DB::table('presensi_siswa')->where('user_id', $user->id);
        if ($range) {
            $jurnalQuery->whereBetween('tanggal', [$range['start'], $range['end']]);
            $presensiQuery->whereBetween('tanggal', [$range['start'], $range['end']]);
        }

        $counts = [
            'jadwal' => DB::table('jadwal_mengajar')
                ->where(function ($query) use ($user) {
                    $query->where('user_id', $user->id)->orWhere('guru_nama', $user->nama);
                })
                ->where('tahun_pelajaran', $tahun)
                ->where('semester', $semester)
                ->count(),
            'jurnal' => (clone $jurnalQuery)->count(),
            'presensi' => $presensiQuery->count(),
            'bahan' => DB::table('bahan_ajar')
                ->where('user_id', $user->id)
                ->where('tahun_pelajaran', $tahun)
                ->where('semester', $semester)
                ->count(),
            'lkpd' => DB::table('lkpd_guru')
                ->where('user_id', $user->id)
                ->where('tahun_pelajaran', $tahun)
                ->where('semester', $semester)
                ->count(),
            'perencanaan' => DB::table('perencanaan_pembelajaran')
                ->where('user_id', $user->id)
                ->where('tahun', $tahun)
                ->whereIn('semester', $semesterVariants)
                ->count(),
            'kalender' => DB::table('kalender_pendidikan')->where('user_id', $user->id)->count(),
            'rpe' => DB::table('rincian_pekan_efektif')
                ->where('user_id', $user->id)
                ->where('tahun_pelajaran', $tahun)
                ->where('semester', $semester)
                ->count(),
            'penilaian' => DB::table('penilaian_asesmen')
                ->where('user_id', $user->id)
                ->where('tahun', $tahun)
                ->whereIn('semester', $semesterVariants)
                ->count()
                + DB::table('penilaian_nilai')
                    ->where('user_id', $user->id)
                    ->where('tahun_pelajaran', $tahun)
                    ->where('semester', $semester)
                    ->count(),
        ];

        $recent = (clone $jurnalQuery)
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        return response()->json([
            'ok' => true,
            'counts' => $counts,
            'recentJurnal' => $recent->map(fn ($row) => Api::jurnal($row))->all(),
        ]);
    }
}
