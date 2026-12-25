<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PengaturanAplikasiTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create([
            'username' => 'operator-pengaturan',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Operator Madrasah',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Administrator',
            'status' => 'Aktif',
        ]);
    }

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-pengaturan',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Pengaturan',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function seedProfil(): void
    {
        DB::table('lembaga_profil')->insert([
            'id' => 1,
            'nama_madrasah' => 'MTs NW Pendem',
            'nsm' => '121252020136',
            'npsn' => '12345678',
            'alamat' => 'Pendem, Lombok Tengah',
            'telepon' => '08123456789',
            'email' => 'mtsnwpendem@example.sch.id',
            'kepala_madrasah' => 'Drs. Kepala Madrasah',
            'nip_kepala' => '197001012000031001',
            'tahun_pelajaran_aktif' => '2026/2027',
            'semester_aktif' => 'Ganjil',
            'updated_at' => now(),
        ]);
    }

    public function test_admin_melihat_pengaturan_default(): void
    {
        $this->seedProfil();

        $this->actingAs($this->admin())
            ->getJson('/api/admin/pengaturan')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'pengaturan' => [
                    'tahunPelajaranAktif' => '2026/2027',
                    'sistemPenilaian' => 'paket',
                    'semesterAktif' => 'Ganjil',
                    'fiturMobile' => false,
                    'recaptchaAktif' => false,
                    'recaptchaSiteKey' => '',
                    'recaptchaSecretKey' => '',
                    'recaptchaSecretConfigured' => false,
                ],
            ]);
    }

    public function test_admin_menyimpan_pengaturan_aplikasi(): void
    {
        $this->seedProfil();
        $admin = $this->admin();

        $this->actingAs($admin)
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2027/2028',
                'sistemPenilaian' => 'kredit',
                'semesterAktif' => 'Genap',
                'fiturMobile' => true,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => 'site-key-123',
                'recaptchaSecretKey' => 'secret-key-456',
            ])
            ->assertOk()
            ->assertJson(['ok' => true, 'message' => 'Pengaturan berhasil disimpan.']);

        $this->actingAs($admin)
            ->getJson('/api/admin/pengaturan')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'pengaturan' => [
                    'tahunPelajaranAktif' => '2027/2028',
                    'sistemPenilaian' => 'kredit',
                    'semesterAktif' => 'Genap',
                    'fiturMobile' => true,
                    'recaptchaAktif' => true,
                    'recaptchaSiteKey' => 'site-key-123',
                    'recaptchaSecretKey' => 'secret-key-456',
                    'recaptchaSecretConfigured' => true,
                ],
            ]);

        // Secret key tersimpan terenkripsi di database dan tetap tidak dibocorkan ke endpoint publik.
        $row = DB::table('lembaga_profil')->where('id', 1)->first();
        $this->assertNotSame('secret-key-456', $row->recaptcha_secret_key);
        $this->assertStringStartsWith('v1:', (string) $row->recaptcha_secret_key);
        $this->assertSame('MTs NW Pendem', $row->nama_madrasah);
        $this->assertSame('Drs. Kepala Madrasah', $row->kepala_madrasah);

        // Simpan ulang pengaturan tanpa mengirim ulang secret key harus tetap mempertahankan secret yang ada.
        $this->actingAs($admin)
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2027/2028',
                'sistemPenilaian' => 'kredit',
                'semesterAktif' => 'Genap',
                'fiturMobile' => true,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => 'site-key-123',
                'recaptchaSecretKey' => '',
            ])
            ->assertOk();
        $this->assertSame($row->recaptcha_secret_key, DB::table('lembaga_profil')->where('id', 1)->value('recaptcha_secret_key'));

        // Tahun pelajaran & semester aktif yang sama dipakai profil madrasah.
        $this->actingAs($admin)
            ->getJson('/api/admin/lembaga/profil')
            ->assertOk()
            ->assertJsonPath('profil.tahunPelajaranAktif', '2027/2028')
            ->assertJsonPath('profil.semesterAktif', 'Genap');
    }

    public function test_simpan_ulang_identitas_tidak_menghapus_pengaturan_aplikasi(): void
    {
        $this->seedProfil();
        $admin = $this->admin();

        $this->actingAs($admin)
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2027/2028',
                'sistemPenilaian' => 'paket',
                'semesterAktif' => 'Genap',
                'fiturMobile' => true,
                'recaptchaAktif' => false,
                'recaptchaSiteKey' => '',
                'recaptchaSecretKey' => '',
            ])
            ->assertOk();

        $this->actingAs($admin)
            ->putJson('/api/admin/lembaga/profil', [
                'namaMadrasah' => 'MTs NW Pendem Baru',
                'nsm' => '121252020136',
                'npsn' => '12345678',
                'alamat' => 'Pendem, Lombok Tengah',
                'telepon' => '08123456789',
                'email' => 'mtsnwpendem@example.sch.id',
                'kepalaMadrasah' => 'Drs. Kepala Madrasah',
                'nipKepala' => '197001012000031001',
                'tahunPelajaranAktif' => '2027/2028',
                'semesterAktif' => 'Genap',
            ])
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/admin/pengaturan')
            ->assertOk()
            ->assertJsonPath('pengaturan.fiturMobile', true)
            ->assertJsonPath('pengaturan.sistemPenilaian', 'paket');

        $this->assertDatabaseHas('lembaga_profil', [
            'id' => 1,
            'nama_madrasah' => 'MTs NW Pendem Baru',
            'fitur_mobile' => 1,
        ]);
    }

    public function test_pengaturan_menolak_semester_dan_sistem_tidak_valid(): void
    {
        $this->seedProfil();

        $this->actingAs($this->admin())
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2026/2027',
                'sistemPenilaian' => 'bebas',
                'semesterAktif' => 'Tiga',
                'fiturMobile' => false,
                'recaptchaAktif' => false,
            ])
            ->assertStatus(422)
            ->assertJson(['ok' => false])
            ->assertJsonValidationErrors(['sistemPenilaian', 'semesterAktif']);
    }

    public function test_recaptcha_aktif_wajib_memiliki_site_dan_secret_key(): void
    {
        $this->seedProfil();

        $this->actingAs($this->admin())
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2026/2027',
                'sistemPenilaian' => 'paket',
                'semesterAktif' => 'Ganjil',
                'fiturMobile' => false,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => '',
                'recaptchaSecretKey' => '',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['recaptchaSiteKey', 'recaptchaSecretKey']);

        $this->assertDatabaseHas('lembaga_profil', [
            'id' => 1,
            'recaptcha_aktif' => 0,
        ]);
    }

    public function test_profil_publik_tidak_membocorkan_secret_recaptcha(): void
    {
        $this->seedProfil();

        $this->actingAs($this->admin())
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2026/2027',
                'sistemPenilaian' => 'paket',
                'semesterAktif' => 'Ganjil',
                'fiturMobile' => false,
                'recaptchaAktif' => true,
                'recaptchaSiteKey' => 'site-key-123',
                'recaptchaSecretKey' => 'secret-key-456',
            ])
            ->assertOk();

        $response = $this->getJson('/api/lembaga/profil')->assertOk();
        $this->assertStringNotContainsString('secret-key-456', $response->getContent());
        $this->assertArrayNotHasKey('recaptchaSecretKey', $response->json('profil'));
    }

    public function test_guru_tidak_boleh_mengubah_pengaturan_aplikasi(): void
    {
        $this->seedProfil();
        $guru = $this->guru();

        $this->actingAs($guru)
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => '2026/2027',
                'sistemPenilaian' => 'paket',
                'semesterAktif' => 'Ganjil',
                'fiturMobile' => true,
                'recaptchaAktif' => false,
            ])
            ->assertStatus(403);

        $this->actingAs($guru)
            ->getJson('/api/admin/pengaturan')
            ->assertStatus(403);
    }

    public function test_admin_menyimpan_pimpinan_logo_dan_wilayah_profil_madrasah(): void
    {
        $this->seedProfil();
        $admin = $this->admin();

        // Simpan pimpinan saja (partial update) tanpa menimpa pengaturan aplikasi.
        $this->actingAs($admin)
            ->putJson('/api/admin/lembaga/profil', [
                'kepalaMadrasah' => 'H. Samsudin, ST',
                'nipKepala' => '-',
            ])
            ->assertOk()
            ->assertJson(['ok' => true, 'message' => 'Profil madrasah berhasil disimpan.']);

        $row = DB::table('lembaga_profil')->where('id', 1)->first();
        $this->assertSame('H. Samsudin, ST', $row->kepala_madrasah);
        $this->assertSame('-', $row->nip_kepala);
        $this->assertSame('MTs NW Pendem', $row->nama_madrasah);
        $this->assertSame('2026/2027', $row->tahun_pelajaran_aktif);

        // Simpan logo dan data wilayah.
        $this->actingAs($admin)
            ->putJson('/api/admin/lembaga/profil', [
                'logoUrl' => '/api/uploads/foto/logo.png',
                'kecamatan' => 'Janapria',
                'kabupatenKota' => 'Lombok Tengah',
                'provinsi' => 'Nusa Tenggara Barat',
            ])
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/admin/lembaga/profil')
            ->assertOk()
            ->assertJsonPath('profil.logoUrl', '/api/uploads/foto/logo.png')
            ->assertJsonPath('profil.kecamatan', 'Janapria')
            ->assertJsonPath('profil.kabupatenKota', 'Lombok Tengah')
            ->assertJsonPath('profil.provinsi', 'Nusa Tenggara Barat')
            ->assertJsonPath('profil.kepalaMadrasah', 'H. Samsudin, ST');

        // Hapus logo.
        $this->actingAs($admin)
            ->putJson('/api/admin/lembaga/profil', ['logoUrl' => ''])
            ->assertOk();
        $this->assertDatabaseHas('lembaga_profil', ['id' => 1, 'logo_url' => '']);

        // Sinkron profil mengembalikan profil terbaru.
        $this->actingAs($admin)
            ->postJson('/api/admin/lembaga/profil/sync')
            ->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('profil.kecamatan', 'Janapria');

        // Guru tidak boleh mengubah profil atau sinkron profil.
        $guru = $this->guru();
        $this->actingAs($guru)
            ->putJson('/api/admin/lembaga/profil', ['kepalaMadrasah' => 'Tidak Boleh'])
            ->assertStatus(403);
        $this->actingAs($guru)
            ->postJson('/api/admin/lembaga/profil/sync')
            ->assertStatus(403);
    }
}
