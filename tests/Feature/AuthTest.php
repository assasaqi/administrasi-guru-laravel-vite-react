<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\RecaptchaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_sukses_membuat_sesi_dan_me_mengembalikan_pengguna(): void
    {
        User::create([
            'username' => 'guru.auth',
            'password_hash' => Hash::make('rahasia123'),
            'nama' => 'Guru Auth',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);

        $this->postJson('/api/auth/login', [
            'username' => 'Guru.Auth',
            'password' => 'rahasia123',
        ])->assertOk()->assertJsonPath('user.username', 'guru.auth');

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.nama', 'Guru Auth');
    }

    public function test_cek_sesi_tamu_mengembalikan_user_null_tanpa_error(): void
    {
        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJson(['ok' => false, 'user' => null]);
    }

    public function test_akun_nonaktif_ditolak_saat_login(): void
    {
        User::create([
            'username' => 'guru.nonaktif',
            'password_hash' => Hash::make('rahasia123'),
            'nama' => 'Guru Nonaktif',
            'mapel' => 'IPA',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Nonaktif',
        ]);

        $this->postJson('/api/auth/login', [
            'username' => 'guru.nonaktif',
            'password' => 'rahasia123',
        ])->assertStatus(403)->assertJson(['ok' => false]);
    }

    public function test_guru_biasa_tidak_dapat_mengakses_endpoint_admin(): void
    {
        $guru = User::create([
            'username' => 'guru.biasa',
            'password_hash' => Hash::make('rahasia123'),
            'nama' => 'Guru Biasa',
            'mapel' => 'Fiqih',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);

        $this->actingAs($guru)
            ->getJson('/api/admin/dashboard')
            ->assertStatus(403);
    }

    public function test_ganti_password_memvalidasi_password_lama_dan_memperbarui_hash(): void
    {
        $guru = User::create([
            'username' => 'guru.ganti',
            'password_hash' => Hash::make('lama1234'),
            'nama' => 'Guru Ganti',
            'mapel' => 'IPS',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);

        $this->actingAs($guru)
            ->postJson('/api/auth/change-password', [
                'currentPassword' => 'salah-nih',
                'newPassword' => 'baru12345',
            ])
            ->assertStatus(400);

        $this->actingAs($guru)
            ->postJson('/api/auth/change-password', [
                'currentPassword' => 'lama1234',
                'newPassword' => 'baru12345',
            ])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertTrue(Hash::check('baru12345', (string) $guru->fresh()->password_hash));
    }

    public function test_auth_config_publik_dan_verifikasi_recaptcha_saat_login(): void
    {
        User::create([
            'username' => 'guru.captcha',
            'password_hash' => Hash::make('rahasia123'),
            'nama' => 'Guru Captcha',
            'mapel' => 'Informatika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);

        DB::table('lembaga_profil')->insert([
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
            'recaptcha_aktif' => true,
            'recaptcha_site_key' => 'site-key-publik-01',
            'recaptcha_secret_key' => RecaptchaService::encryptSecret('secret-rahasia-01'),
            'updated_at' => now(),
        ]);

        $configRes = $this->getJson('/api/auth/config')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => 'site-key-publik-01',
            ]);
        $this->assertStringNotContainsString('secret-rahasia-01', $configRes->getContent());

        $meGuestRes = $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJson([
                'ok' => false,
                'user' => null,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => 'site-key-publik-01',
            ]);
        $this->assertStringNotContainsString('secret-rahasia-01', $meGuestRes->getContent());

        // Token kosong ditolak sebelum verifikasi akun.
        $this->postJson('/api/auth/login', [
            'username' => 'guru.captcha',
            'password' => 'rahasia123',
            'recaptchaToken' => '',
        ])->assertStatus(422)->assertJson(['ok' => false]);

        // Token tidak valid dari Google ditolak.
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::sequence()
                ->push(['success' => false], 200)
                ->push(['success' => true], 200),
        ]);

        $this->postJson('/api/auth/login', [
            'username' => 'guru.captcha',
            'password' => 'rahasia123',
            'recaptchaToken' => 'token-palsu',
        ])->assertStatus(422)->assertJson(['ok' => false]);

        // Token valid diterima dan secret yang didekripsi dikirim ke Google.
        $this->postJson('/api/auth/login', [
            'username' => 'guru.captcha',
            'password' => 'rahasia123',
            'recaptchaToken' => 'token-valid-123',
        ])->assertOk()->assertJsonPath('user.username', 'guru.captcha');

        Http::assertSent(function ($request) {
            return $request->url() === 'https://www.google.com/recaptcha/api/siteverify'
                && $request['secret'] === 'secret-rahasia-01'
                && $request['response'] === 'token-valid-123';
        });
    }
}
