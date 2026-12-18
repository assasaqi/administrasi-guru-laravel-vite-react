<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LembagaProfilController extends Controller
{
    public function publicProfil(): JsonResponse
    {
        return response()->json(['ok' => true, 'profil' => $this->readProfil()]);
    }

    public function publicKelas(): JsonResponse
    {
        $items = DB::table('lembaga_kelas')
            ->orderBy('tingkat')
            ->orderBy('nama')
            ->pluck('nama')
            ->filter(fn ($nama) => (string) $nama !== '')
            ->map(fn ($nama) => (string) $nama)
            ->values()
            ->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    /**
     * Daftar mapel master untuk pilihan di halaman guru (Prota/Prosem).
     */
    public function publicMapel(): JsonResponse
    {
        $items = DB::table('lembaga_mapel')
            ->orderBy('urutan')
            ->orderBy('id')
            ->get(['nama', 'jjm'])
            ->map(fn ($row) => [
                'nama' => (string) $row->nama,
                'jjm' => (int) ($row->jjm ?? 0),
            ])
            ->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function show(): JsonResponse
    {
        return response()->json(['ok' => true, 'profil' => $this->readProfil()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'namaMadrasah' => ['sometimes', 'required', 'string', 'min:2'],
            'logoUrl' => ['sometimes', 'nullable', 'string', 'max:512'],
            'nsm' => ['sometimes', 'nullable', 'string'],
            'npsn' => ['sometimes', 'nullable', 'string'],
            'alamat' => ['sometimes', 'nullable', 'string'],
            'kecamatan' => ['sometimes', 'nullable', 'string'],
            'kabupatenKota' => ['sometimes', 'nullable', 'string'],
            'provinsi' => ['sometimes', 'nullable', 'string'],
            'telepon' => ['sometimes', 'nullable', 'string'],
            'email' => ['sometimes', 'nullable', 'string'],
            'kepalaMadrasah' => ['sometimes', 'nullable', 'string'],
            'nipKepala' => ['sometimes', 'nullable', 'string'],
            'tahunPelajaranAktif' => ['sometimes', 'required', 'string', 'min:4'],
            'semesterAktif' => ['sometimes', 'required', 'in:Ganjil,Genap'],
        ], [
            'namaMadrasah.required' => 'Nama madrasah wajib diisi.',
            'namaMadrasah.min' => 'Nama madrasah wajib diisi.',
            'tahunPelajaranAktif.required' => 'Tahun pelajaran wajib dipilih.',
            'tahunPelajaranAktif.min' => 'Tahun pelajaran wajib dipilih.',
            'semesterAktif.required' => 'Semester wajib dipilih.',
        ]);

        $map = [
            'namaMadrasah' => 'nama_madrasah',
            'logoUrl' => 'logo_url',
            'nsm' => 'nsm',
            'npsn' => 'npsn',
            'alamat' => 'alamat',
            'kecamatan' => 'kecamatan',
            'kabupatenKota' => 'kabupaten_kota',
            'provinsi' => 'provinsi',
            'telepon' => 'telepon',
            'email' => 'email',
            'kepalaMadrasah' => 'kepala_madrasah',
            'nipKepala' => 'nip_kepala',
            'tahunPelajaranAktif' => 'tahun_pelajaran_aktif',
            'semesterAktif' => 'semester_aktif',
        ];

        $payload = ['updated_at' => now()];
        foreach ($map as $input => $column) {
            if (array_key_exists($input, $data)) {
                $payload[$column] = $data[$input] ?? '';
            }
        }

        if (DB::table('lembaga_profil')->where('id', 1)->exists()) {
            DB::table('lembaga_profil')->where('id', 1)->update($payload);
        } else {
            DB::table('lembaga_profil')->insert($payload + [
                'id' => 1,
                'nama_madrasah' => 'MTs NW Pendem',
                'nsm' => '',
                'npsn' => '',
                'alamat' => '',
                'telepon' => '',
                'email' => '',
                'kepala_madrasah' => '',
                'nip_kepala' => '',
                'tahun_pelajaran_aktif' => '2026/2027',
                'semester_aktif' => 'Ganjil',
            ]);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Profil madrasah berhasil disimpan.',
        ]);
    }

    public function sync(): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'message' => 'Profil madrasah berhasil disinkronkan.',
            'profil' => $this->readProfil(),
        ]);
    }

    public function showPengaturan(): JsonResponse
    {
        return response()->json(['ok' => true, 'pengaturan' => $this->readPengaturan()]);
    }

    public function updatePengaturan(Request $request): JsonResponse
    {
        $data = $request->validate([
            'tahunPelajaranAktif' => ['required', 'string', 'min:4', 'max:30'],
            'sistemPenilaian' => ['required', 'in:paket,kredit'],
            'semesterAktif' => ['required', 'in:Ganjil,Genap'],
            'fiturMobile' => ['sometimes', 'boolean'],
            'recaptchaAktif' => ['sometimes', 'boolean'],
            'recaptchaSiteKey' => ['nullable', 'string', 'max:255'],
            'recaptchaSecretKey' => ['nullable', 'string', 'max:255'],
        ], [
            'tahunPelajaranAktif.required' => 'Tahun ajaran wajib dipilih.',
            'tahunPelajaranAktif.min' => 'Tahun ajaran wajib dipilih.',
            'sistemPenilaian.required' => 'Sistem penilaian wajib dipilih.',
            'sistemPenilaian.in' => 'Sistem penilaian tidak dikenali.',
            'semesterAktif.required' => 'Semester wajib dipilih.',
            'semesterAktif.in' => 'Semester tidak dikenali.',
            'fiturMobile.boolean' => 'Pilihan fitur mobile tidak valid.',
            'recaptchaAktif.boolean' => 'Pilihan reCAPTCHA tidak valid.',
        ]);

        $recaptchaAktif = (bool) ($data['recaptchaAktif'] ?? false);
        $siteKey = trim((string) ($data['recaptchaSiteKey'] ?? ''));
        $secretKey = trim((string) ($data['recaptchaSecretKey'] ?? ''));

        if ($recaptchaAktif && ($siteKey === '' || $secretKey === '')) {
            $errors = [];
            if ($siteKey === '') {
                $errors['recaptchaSiteKey'] = 'Site Key reCAPTCHA wajib diisi jika reCAPTCHA diaktifkan.';
            }
            if ($secretKey === '') {
                $errors['recaptchaSecretKey'] = 'Secret Key reCAPTCHA wajib diisi jika reCAPTCHA diaktifkan.';
            }
            throw ValidationException::withMessages($errors);
        }

        $payload = [
            'tahun_pelajaran_aktif' => $data['tahunPelajaranAktif'],
            'sistem_penilaian' => $data['sistemPenilaian'],
            'semester_aktif' => $data['semesterAktif'],
            'fitur_mobile' => (bool) ($data['fiturMobile'] ?? false),
            'recaptcha_aktif' => $recaptchaAktif,
            'recaptcha_site_key' => $siteKey,
            'recaptcha_secret_key' => $secretKey,
            'updated_at' => now(),
        ];

        if (DB::table('lembaga_profil')->where('id', 1)->exists()) {
            DB::table('lembaga_profil')->where('id', 1)->update($payload);
        } else {
            DB::table('lembaga_profil')->insert($payload + [
                'id' => 1,
                'nama_madrasah' => 'MTs NW Pendem',
                'nsm' => '',
                'npsn' => '',
                'alamat' => '',
                'telepon' => '',
                'email' => '',
                'kepala_madrasah' => '',
                'nip_kepala' => '',
            ]);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Pengaturan berhasil disimpan.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function readPengaturan(): array
    {
        $row = DB::table('lembaga_profil')->where('id', 1)->first();

        return [
            'tahunPelajaranAktif' => (string) ($row->tahun_pelajaran_aktif ?? '2026/2027'),
            'sistemPenilaian' => ($row->sistem_penilaian ?? '') === 'kredit' ? 'kredit' : 'paket',
            'semesterAktif' => ($row->semester_aktif ?? '') === 'Genap' ? 'Genap' : 'Ganjil',
            'fiturMobile' => (bool) ($row->fitur_mobile ?? false),
            'recaptchaAktif' => (bool) ($row->recaptcha_aktif ?? false),
            'recaptchaSiteKey' => (string) ($row->recaptcha_site_key ?? ''),
            'recaptchaSecretKey' => (string) ($row->recaptcha_secret_key ?? ''),
        ];
    }

    /**
     * @return array<string, string>
     */
    private function readProfil(): array
    {
        $row = DB::table('lembaga_profil')->where('id', 1)->first();

        return [
            'namaMadrasah' => (string) ($row->nama_madrasah ?? 'MTs NW Pendem'),
            'logoUrl' => (string) ($row->logo_url ?? ''),
            'nsm' => (string) ($row->nsm ?? ''),
            'npsn' => (string) ($row->npsn ?? ''),
            'alamat' => (string) ($row->alamat ?? ''),
            'kecamatan' => (string) ($row->kecamatan ?? ''),
            'kabupatenKota' => (string) ($row->kabupaten_kota ?? ''),
            'provinsi' => (string) ($row->provinsi ?? ''),
            'telepon' => (string) ($row->telepon ?? ''),
            'email' => (string) ($row->email ?? ''),
            'kepalaMadrasah' => (string) ($row->kepala_madrasah ?? ''),
            'nipKepala' => (string) ($row->nip_kepala ?? ''),
            'tahunPelajaranAktif' => (string) ($row->tahun_pelajaran_aktif ?? '2026/2027'),
            'semesterAktif' => ($row->semester_aktif ?? '') === 'Genap' ? 'Genap' : 'Ganjil',
        ];
    }
}
