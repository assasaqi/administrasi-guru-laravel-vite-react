<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Api;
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
            'namaMadrasah' => ['sometimes', 'required', 'string', 'min:2', 'max:150'],
            'logoUrl' => ['sometimes', ...Api::safePhotoUrlRules()],
            'nsm' => ['sometimes', 'nullable', 'string', 'max:40'],
            'npsn' => ['sometimes', 'nullable', 'string', 'max:40'],
            'alamat' => ['sometimes', 'nullable', 'string', 'max:300'],
            'kecamatan' => ['sometimes', 'nullable', 'string', 'max:100'],
            'kabupatenKota' => ['sometimes', 'nullable', 'string', 'max:100'],
            'provinsi' => ['sometimes', 'nullable', 'string', 'max:100'],
            'telepon' => ['sometimes', 'nullable', 'string', 'max:40'],
            'email' => ['sometimes', 'nullable', 'string', 'max:120'],
            'kepalaMadrasah' => ['sometimes', 'nullable', 'string', 'max:150'],
            'nipKepala' => ['sometimes', 'nullable', 'string', 'max:40'],
            'tahunPelajaranAktif' => ['sometimes', 'required', 'string', 'min:4', 'max:30'],
            'semesterAktif' => ['sometimes', 'required', 'in:Ganjil,Genap'],
        ], [
            'namaMadrasah.required' => 'Nama madrasah wajib diisi.',
            'namaMadrasah.min' => 'Nama madrasah wajib diisi.',
            'logoUrl.regex' => 'Logo madrasah harus berupa URL http(s):// atau path lokal berawalan /.',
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
            'recaptchaSecretKey' => ['nullable', 'string', 'max:150'],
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

        $existing = DB::table('lembaga_profil')->where('id', 1)->first();
        $existingSecret = trim((string) ($existing->recaptcha_secret_key ?? ''));

        $recaptchaAktif = (bool) ($data['recaptchaAktif'] ?? false);
        $siteKey = trim((string) ($data['recaptchaSiteKey'] ?? ''));
        $incomingSecret = trim((string) ($data['recaptchaSecretKey'] ?? ''));

        if ($recaptchaAktif && ($siteKey === '' || ($incomingSecret === '' && $existingSecret === ''))) {
            $errors = [];
            if ($siteKey === '') {
                $errors['recaptchaSiteKey'] = 'Site Key reCAPTCHA wajib diisi jika reCAPTCHA diaktifkan.';
            }
            if ($incomingSecret === '' && $existingSecret === '') {
                $errors['recaptchaSecretKey'] = 'Secret Key reCAPTCHA wajib diisi jika reCAPTCHA diaktifkan.';
            }
            throw ValidationException::withMessages($errors);
        }

        if ($incomingSecret !== '') {
            $storedSecret = $this->encryptSecret($incomingSecret);
        } elseif ($recaptchaAktif) {
            $storedSecret = $existingSecret;
        } else {
            $storedSecret = $siteKey === '' ? '' : $existingSecret;
        }

        $payload = [
            'tahun_pelajaran_aktif' => $data['tahunPelajaranAktif'],
            'sistem_penilaian' => $data['sistemPenilaian'],
            'semester_aktif' => $data['semesterAktif'],
            'fitur_mobile' => (bool) ($data['fiturMobile'] ?? false),
            'recaptcha_aktif' => $recaptchaAktif,
            'recaptcha_site_key' => $siteKey,
            'recaptcha_secret_key' => $storedSecret,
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
        $hasSecret = trim((string) ($row->recaptcha_secret_key ?? '')) !== '';

        return [
            'tahunPelajaranAktif' => (string) ($row->tahun_pelajaran_aktif ?? '2026/2027'),
            'sistemPenilaian' => ($row->sistem_penilaian ?? '') === 'kredit' ? 'kredit' : 'paket',
            'semesterAktif' => ($row->semester_aktif ?? '') === 'Genap' ? 'Genap' : 'Ganjil',
            'fiturMobile' => (bool) ($row->fitur_mobile ?? false),
            'recaptchaAktif' => (bool) ($row->recaptcha_aktif ?? false),
            'recaptchaSiteKey' => (string) ($row->recaptcha_site_key ?? ''),
            // Jangan pernah mengirim secret key mentah ke browser; kirim status keterisian saja.
            'recaptchaSecretKey' => '',
            'recaptchaSecretConfigured' => $hasSecret,
        ];
    }

    /**
     * Enkripsi ringkas AES-256-GCM agar aman di database dan muat di kolom VARCHAR(255).
     */
    private function encryptSecret(string $plain): string
    {
        $appKey = (string) config('app.key');
        if ($appKey === '') {
            throw new \RuntimeException('APP_KEY belum dikonfigurasi.');
        }

        $key = hash('sha256', $appKey, true);
        $iv = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
        if ($cipher === false) {
            throw new \RuntimeException('Gagal mengenkripsi kunci rahasia.');
        }

        return 'v1:'.base64_encode($iv.$tag.$cipher);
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
