<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LaporanCetakController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $kelas = trim((string) $request->query('kelas', 'VII-A')) ?: 'VII-A';
        $bulan = trim((string) $request->query('bulan', ''));

        $jurnalQuery = DB::table('jurnal_kbm')
            ->where('user_id', $user->id)
            ->where('kelas', $kelas);
        if ($bulan !== '') {
            $jurnalQuery->whereRaw('substr(tanggal, 1, 7) = ?', [$bulan]);
        }
        $jurnalRows = $jurnalQuery->orderBy('tanggal')->orderBy('id')->get();

        $students = DB::table('siswa')
            ->select(['nis', 'nama', 'jk'])
            ->where('kelas', $kelas)
            ->where('status', 'Aktif')
            ->where('tahun_pelajaran', PeriodeAktif::tahun())
            ->orderBy('nama')
            ->get();

        $detailQuery = DB::table('detail_presensi_siswa')
            ->select(['tanggal', 'jam_ke', 'nis', 'nama_siswa', 'status'])
            ->where('user_id', $user->id)
            ->where('kelas', $kelas);
        if ($bulan !== '') {
            $detailQuery->whereRaw('substr(tanggal, 1, 7) = ?', [$bulan]);
        }
        $details = $detailQuery->orderBy('tanggal')->orderBy('id')->get();

        $studentKeys = [];
        $roster = $students->values()->all();
        foreach ($roster as $st) {
            $studentKeys[$st->nis.'|'.$st->nama] = true;
        }
        foreach ($details as $detail) {
            $key = $detail->nis.'|'.$detail->nama_siswa;
            if (! isset($studentKeys[$key])) {
                $studentKeys[$key] = true;
                $roster[] = (object) [
                    'nis' => (string) $detail->nis,
                    'nama' => (string) $detail->nama_siswa,
                    'jk' => 'L',
                ];
            }
        }
        usort($roster, fn ($a, $b) => strcmp((string) $a->nama, (string) $b->nama));

        $meetingKeys = [];
        $meetingMap = [];
        foreach ($details as $detail) {
            $key = $detail->tanggal.' ('.$detail->jam_ke.')';
            if (! isset($meetingMap[$key])) {
                $meetingMap[$key] = [];
                $meetingKeys[] = $key;
            }
            $meetingMap[$key][$detail->nis.'|'.$detail->nama_siswa] = (string) $detail->status;
        }

        $latestMeetings = array_slice($meetingKeys, -8);
        $presensiRows = collect($roster)->map(function ($student) use ($latestMeetings, $meetingMap) {
            $countS = 0;
            $countI = 0;
            $countA = 0;
            $statuses = [];

            for ($m = 0; $m < 8; $m++) {
                if ($m < count($latestMeetings)) {
                    $key = $student->nis.'|'.$student->nama;
                    $code = $meetingMap[$latestMeetings[$m]][$key] ?? '-';
                    $statuses[] = $code;
                    if ($code === 'S') {
                        $countS++;
                    } elseif ($code === 'I') {
                        $countI++;
                    } elseif ($code === 'A') {
                        $countA++;
                    }
                } else {
                    $statuses[] = '';
                }
            }

            return [
                'nis' => (string) $student->nis,
                'nama' => (string) $student->nama,
                'jk' => $student->jk === 'P' ? 'P' : 'L',
                'statuses' => $statuses,
                's' => $countS,
                'i' => $countI,
                'a' => $countA,
            ];
        })->all();

        return response()->json([
            'ok' => true,
            'jurnalRows' => $jurnalRows->map(fn ($row) => Api::jurnal($row))->all(),
            'meetings' => $latestMeetings,
            'presensiRows' => $presensiRows,
        ]);
    }
}
