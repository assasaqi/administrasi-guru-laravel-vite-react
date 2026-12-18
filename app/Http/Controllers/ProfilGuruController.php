<?php

namespace App\Http\Controllers;

use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Profil guru yang sedang login: gabungan data akun (tabel users) dan
 * data kepegawaian (tabel data_guru). Halaman profil hanya menampilkan,
 * perubahan data dilakukan admin melalui menu Data Guru.
 */
class ProfilGuruController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();

        $detail = DB::table('data_guru')->where('user_id', $user->id)->first();

        // Data hasil migrasi lama bisa belum terhubung lewat user_id.
        if (! $detail) {
            $detail = DB::table('data_guru')
                ->whereNull('user_id')
                ->whereRaw('LOWER(nama) = ?', [mb_strtolower(trim((string) $user->nama))])
                ->orderByDesc('id')
                ->first();
        }

        $payload = Api::userPayload($user);
        $payload += [
            'status' => $user->isActive() ? 'Aktif' : 'Nonaktif',
            'nuptkNik' => (string) ($detail->nuptk_nik ?? ''),
            'nip' => (string) ($detail->nip ?? ''),
            'jk' => in_array($detail->jk ?? '', ['L', 'P'], true) ? $detail->jk : '',
            'pendidikan' => (string) ($detail->pendidikan ?? ''),
            'tempatLahir' => (string) ($detail->tempat_lahir ?? ''),
            'tanggalLahir' => (string) ($detail->tanggal_lahir ?? ''),
            'waliKelas' => (string) ($detail->wali_kelas ?? ''),
            'fotoUrl' => (string) ($detail->foto_url ?? ''),
        ];

        return response()->json(['ok' => true, 'profil' => $payload]);
    }
}
