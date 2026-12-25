<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\RichText;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(array $overrides = []): User
    {
        return User::create(array_merge([
            'username' => 'user.'.uniqid(),
            'password_hash' => Hash::make('rahasia123'),
            'nama' => 'Guru Uji',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ], $overrides));
    }

    public function test_guru_biasa_tidak_boleh_tambah_ubah_atau_hapus_siswa_dan_hanya_melihat_siswa_aktif(): void
    {
        $guru = $this->makeUser(['nama' => 'Guru Mapel']);
        $wali = $this->makeUser(['nama' => 'Wali VII-A', 'role' => 'wali_kelas']);

        DB::table('lembaga_kelas')->insert([
            ['tingkat' => 'VII', 'nama' => 'VII-A', 'wali_kelas' => 'Wali VII-A', 'kapasitas' => 32],
            ['tingkat' => 'VII', 'nama' => 'VII-B', 'wali_kelas' => 'Guru Lain', 'kapasitas' => 32],
        ]);

        $aktifId = DB::table('siswa')->insertGetId([
            'kelas' => 'VII-A',
            'nis' => '1001',
            'nama' => 'Siswa Aktif',
            'jk' => 'L',
            'status' => 'Aktif',
            'tahun_pelajaran' => '2026/2027',
            'created_at' => now(),
        ]);
        DB::table('siswa')->insert([
            'kelas' => 'VII-A',
            'nis' => '1002',
            'nama' => 'Siswa Alumni',
            'jk' => 'P',
            'status' => 'Alumni',
            'tahun_pelajaran' => '2026/2027',
            'created_at' => now(),
        ]);

        // Guru biasa ditolak membuat, mengubah, maupun menghapus siswa.
        $this->actingAs($guru)
            ->postJson('/api/siswa', ['kelas' => 'VII-A', 'nis' => '1003', 'nama' => 'Siswa Baru', 'jk' => 'L'])
            ->assertStatus(403);
        $this->actingAs($guru)
            ->putJson("/api/siswa/{$aktifId}", ['kelas' => 'VII-A', 'nis' => '1001', 'nama' => 'Diubah Guru', 'jk' => 'L'])
            ->assertStatus(403);
        $this->actingAs($guru)
            ->deleteJson("/api/siswa/{$aktifId}")
            ->assertStatus(403);

        // Parameter status=all pada /api/siswa tetap hanya mengembalikan siswa Aktif.
        $list = $this->actingAs($guru)
            ->getJson('/api/siswa?status=all')
            ->assertOk()
            ->json('items');
        $this->assertCount(1, $list);
        $this->assertSame('Siswa Aktif', $list[0]['nama']);

        // Wali kelas boleh menambah siswa di kelas binaannya sendiri, tetapi ditolak untuk kelas lain.
        $this->actingAs($wali)
            ->postJson('/api/siswa', ['kelas' => 'VII-A', 'nis' => '1003', 'nama' => 'Siswa Binaan', 'jk' => 'P'])
            ->assertStatus(201);
        $this->actingAs($wali)
            ->postJson('/api/siswa', ['kelas' => 'VII-B', 'nis' => '1004', 'nama' => 'Siswa Kelas Lain', 'jk' => 'L'])
            ->assertStatus(403);
    }

    public function test_akun_nonaktif_diblokir_di_seluruh_endpoint_api(): void
    {
        $guruNonaktif = $this->makeUser(['status' => 'Nonaktif']);
        $adminNonaktif = $this->makeUser(['role' => 'admin', 'status' => 'Nonaktif']);

        $this->actingAs($guruNonaktif)
            ->getJson('/api/dashboard')
            ->assertStatus(403);

        $this->actingAs($guruNonaktif)
            ->getJson('/api/siswa')
            ->assertStatus(403);

        $this->actingAs($adminNonaktif)
            ->getJson('/api/admin/dashboard')
            ->assertStatus(403);
    }

    public function test_richtext_sanitize_memblokir_tag_html_di_luar_allowlist_dan_menjaga_teks_matematika(): void
    {
        $svg = RichText::sanitize('<svg onload="alert(1)"><text>x</text></svg>');
        $this->assertStringNotContainsString('<svg', strtolower($svg));
        $this->assertStringNotContainsString('onload', strtolower($svg));

        $details = RichText::sanitize('<details open ontoggle="alert(1)">halo</details>');
        $this->assertStringNotContainsString('<details', strtolower($details));
        $this->assertStringNotContainsString('ontoggle', strtolower($details));

        $comment = RichText::sanitize('<p>Aman<!-- komentar --></p>');
        $this->assertSame('<p>Aman</p>', $comment);

        // Ekspresi matematika polos tanpa tag HTML tetap utuh.
        $math = RichText::sanitize('Jika 0 < x < 10 dan x > 2 maka valid.');
        $this->assertSame('Jika 0 < x < 10 dan x > 2 maka valid.', $math);
    }

    public function test_upload_dokumen_dibatasi_pemilik_dan_header_sandbox(): void
    {
        Storage::fake('local');
        $owner = $this->makeUser(['nama' => 'Guru Pemilik']);
        $other = $this->makeUser(['nama' => 'Guru Lain']);
        $admin = $this->makeUser(['nama' => 'Admin', 'role' => 'admin']);

        $pdf = UploadedFile::fake()->create('rahasia.pdf', 50, 'application/pdf');
        $res = $this->actingAs($owner)
            ->post('/api/uploads', ['kind' => 'dokumen', 'file' => $pdf], ['Accept' => 'application/json'])
            ->assertStatus(201);

        $url = (string) $res->json('url');
        $this->assertStringContainsString("/api/uploads/dokumen/u{$owner->id}-", $url);

        // Guru lain tidak boleh mengunduh dokumen milik guru ini.
        $this->actingAs($other)->get($url)->assertStatus(403);

        // Pemilik & admin boleh mengakses dengan CSP sandbox ketat.
        $this->actingAs($owner)
            ->get($url)
            ->assertOk()
            ->assertHeader('Content-Security-Policy', "default-src 'none'; sandbox");

        $this->actingAs($admin)->get($url)->assertOk();
    }

    public function test_logo_profil_menolak_skema_berbahaya_dan_admin_tidak_bisa_demote_diri_sendiri(): void
    {
        $admin = $this->makeUser(['role' => 'admin']);

        $this->actingAs($admin)
            ->putJson('/api/admin/lembaga/profil', ['logoUrl' => 'javascript:alert(1)'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['logoUrl']);

        $this->actingAs($admin)
            ->putJson("/api/admin/guru/{$admin->id}", [
                'username' => $admin->username,
                'nama' => $admin->nama,
                'role' => 'guru',
                'status' => 'Aktif',
            ])
            ->assertStatus(400);

        $this->actingAs($admin)
            ->putJson("/api/admin/guru/{$admin->id}", [
                'username' => $admin->username,
                'nama' => $admin->nama,
                'role' => 'admin',
                'status' => 'Nonaktif',
            ])
            ->assertStatus(400);
    }

    public function test_security_headers_dan_health_endpoint_tidak_membocorkan_driver_db(): void
    {
        $res = $this->getJson('/api/health')->assertOk();
        $this->assertArrayNotHasKey('db', $res->json());
        $csp = (string) $res->headers->get('Content-Security-Policy');
        $this->assertStringContainsString("script-src 'self'", $csp);
        $this->assertStringContainsString('https://www.google.com/recaptcha/', $csp);
        $this->assertStringContainsString('https://www.gstatic.com/recaptcha/', $csp);
        $this->assertStringContainsString('frame-src', $csp);
        $this->assertStringContainsString("frame-ancestors 'none'", $csp);
    }
}
