<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PeriodeAktifTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create([
            'username' => 'operator-periode',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Operator Periode',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Administrator',
            'status' => 'Aktif',
        ]);
    }

    private function guru(string $nama = 'Guru Jadwal'): User
    {
        return User::create([
            'username' => 'guru-periode',
            'password_hash' => Hash::make('secret123'),
            'nama' => $nama,
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function seedProfil(string $tahun, string $semester): void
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
            'tahun_pelajaran_aktif' => $tahun,
            'semester_aktif' => $semester,
            'updated_at' => now(),
        ]);
    }

    private function setPeriode(User $admin, string $tahun, string $semester): void
    {
        $this->actingAs($admin)
            ->putJson('/api/admin/pengaturan', [
                'tahunPelajaranAktif' => $tahun,
                'sistemPenilaian' => 'paket',
                'semesterAktif' => $semester,
                'fiturMobile' => false,
                'recaptchaAktif' => false,
                'recaptchaSiteKey' => '',
                'recaptchaSecretKey' => '',
            ])
            ->assertOk()
            ->assertJson(['ok' => true]);
    }

    public function test_data_siswa_difilter_dan_otomatis_mengikuti_tahun_pelajaran_aktif(): void
    {
        $admin = $this->admin();
        $guru = $this->guru();
        $this->seedProfil('2026/2027', 'Ganjil');

        DB::table('siswa')->insert([
            'kelas' => 'VII-A',
            'nis' => '9001',
            'nisn' => '009001',
            'nama' => 'Siswa Lama',
            'jk' => 'L',
            'status' => 'Aktif',
            'tahun_pelajaran' => '2025/2026',
            'created_at' => now(),
        ]);

        // Tambah siswa baru tercatat pada tahun pelajaran aktif.
        $this->actingAs($admin)
            ->postJson('/api/admin/siswa', [
                'kelas' => 'VII-A',
                'nis' => '9002',
                'nisn' => '009002',
                'nama' => 'Siswa Baru',
                'jk' => 'L',
                'status' => 'Aktif',
            ])
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('siswa', [
            'nis' => '9002',
            'tahun_pelajaran' => '2026/2027',
        ]);

        // Import juga mengikuti tahun pelajaran aktif.
        $this->actingAs($admin)
            ->postJson('/api/admin/siswa/import', [
                'rows' => [[
                    'kelas' => 'VII-B',
                    'nis' => '9003',
                    'nisn' => '009003',
                    'nama' => 'Siswa Impor',
                    'jk' => 'P',
                    'status' => 'Aktif',
                ]],
            ])
            ->assertOk()
            ->assertJsonPath('inserted', 1);

        $this->assertDatabaseHas('siswa', [
            'nis' => '9003',
            'tahun_pelajaran' => '2026/2027',
        ]);

        $this->actingAs($admin)
            ->getJson('/api/admin/siswa')
            ->assertOk()
            ->assertJsonCount(2, 'items')
            ->assertJsonMissing(['nama' => 'Siswa Lama']);

        // Guru juga hanya melihat siswa tahun pelajaran aktif.
        $this->actingAs($guru)
            ->getJson('/api/siswa')
            ->assertOk()
            ->assertJsonCount(2, 'items')
            ->assertJsonMissing(['nama' => 'Siswa Lama']);

        // Admin mengganti tahun pelajaran aktif ke 2025/2026.
        $this->setPeriode($admin, '2025/2026', 'Ganjil');

        $this->actingAs($admin)
            ->getJson('/api/admin/siswa')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.nama', 'Siswa Lama')
            ->assertJsonPath('items.0.tahunPelajaran', '2025/2026');

        $this->actingAs($guru)
            ->getJson('/api/siswa')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.nama', 'Siswa Lama');

        // Kembali ke 2026/2027: siswa tahun itu muncul lagi.
        $this->setPeriode($admin, '2026/2027', 'Ganjil');

        $this->actingAs($admin)
            ->getJson('/api/admin/siswa')
            ->assertOk()
            ->assertJsonCount(2, 'items');
    }

    public function test_jadwal_difilter_per_tahun_dan_semester_serta_konflik_terpisah_per_periode(): void
    {
        $admin = $this->admin();
        $guru = $this->guru();
        $this->seedProfil('2026/2027', 'Ganjil');

        DB::table('jadwal_mengajar')->insert([
            'guru_nama' => 'Guru Lama',
            'hari' => 'Senin',
            'jam_ke' => 'Jam ke-1',
            'kelas' => 'VII-A',
            'mapel' => 'Matematika',
            'keterangan' => '',
            'tahun_pelajaran' => '2025/2026',
            'semester' => 'Ganjil',
            'created_at' => now(),
        ]);

        $payload = [
            'guruNama' => $guru->nama,
            'hari' => 'Senin',
            'jamKe' => 'Jam ke-1, Jam ke-2',
            'kelas' => 'VII-A',
            'mapel' => 'Matematika',
            'keterangan' => '',
        ];

        $this->actingAs($admin)
            ->postJson('/api/admin/jadwal', $payload)
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('jadwal_mengajar', [
            'guru_nama' => $guru->nama,
            'tahun_pelajaran' => '2026/2027',
            'semester' => 'Ganjil',
        ]);

        // Bentrok hanya dicek pada periode yang sama.
        $this->actingAs($admin)
            ->postJson('/api/admin/jadwal', $payload)
            ->assertStatus(409)
            ->assertJson(['ok' => false]);

        $this->actingAs($admin)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.guruNama', $guru->nama)
            ->assertJsonPath('items.0.tahunPelajaran', '2026/2027')
            ->assertJsonPath('items.0.semester', 'Ganjil');

        // Ganti semester ke Genap: jadwal semester Ganjil tidak tampil dan slot sama boleh dipakai.
        $this->setPeriode($admin, '2026/2027', 'Genap');

        $this->actingAs($admin)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(0, 'items');

        $this->actingAs($guru)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(0, 'items');

        $this->actingAs($admin)
            ->postJson('/api/admin/jadwal', $payload)
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('jadwal_mengajar', [
            'guru_nama' => $guru->nama,
            'tahun_pelajaran' => '2026/2027',
            'semester' => 'Genap',
        ]);

        $this->actingAs($admin)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.semester', 'Genap');

        $this->actingAs($guru)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.semester', 'Genap');

        // Ganti tahun ke 2025/2026 Ganjil: yang tampil hanya jadwal lama.
        $this->setPeriode($admin, '2025/2026', 'Ganjil');

        $this->actingAs($admin)
            ->getJson('/api/jadwal')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.guruNama', 'Guru Lama')
            ->assertJsonPath('items.0.tahunPelajaran', '2025/2026');
    }

    public function test_ringkasan_dashboard_dan_rekap_wali_kelas_mengikuti_periode_aktif(): void
    {
        $admin = $this->admin();
        $this->seedProfil('2026/2027', 'Ganjil');

        // Guru wali kelas VII-A.
        $wali = User::create([
            'username' => 'wali-periode',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Wali Kelas VII A',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);

        DB::table('lembaga_kelas')->insert([
            'tingkat' => 'VII',
            'nama' => 'VII-A',
            'nama_alias' => 'VII A',
            'wali_kelas' => $wali->nama,
        ]);

        DB::table('siswa')->insert([
            [
                'kelas' => 'VII-A',
                'nis' => '8101',
                'nisn' => '008101',
                'nama' => 'Murid Tahun Ini',
                'jk' => 'L',
                'status' => 'Aktif',
                'tahun_pelajaran' => '2026/2027',
                'created_at' => now(),
            ],
            [
                'kelas' => 'VII-A',
                'nis' => '8102',
                'nisn' => '008102',
                'nama' => 'Murid Tahun Lalu',
                'jk' => 'P',
                'status' => 'Aktif',
                'tahun_pelajaran' => '2025/2026',
                'created_at' => now(),
            ],
        ]);

        DB::table('jadwal_mengajar')->insert([
            [
                'guru_nama' => $wali->nama,
                'hari' => 'Senin',
                'jam_ke' => 'Jam ke-1',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
                'tahun_pelajaran' => '2026/2027',
                'semester' => 'Ganjil',
                'created_at' => now(),
            ],
            [
                'guru_nama' => $wali->nama,
                'hari' => 'Selasa',
                'jam_ke' => 'Jam ke-1',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
                'tahun_pelajaran' => '2026/2027',
                'semester' => 'Genap',
                'created_at' => now(),
            ],
            [
                'guru_nama' => $wali->nama,
                'hari' => 'Rabu',
                'jam_ke' => 'Jam ke-1',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
                'tahun_pelajaran' => '2025/2026',
                'semester' => 'Ganjil',
                'created_at' => now(),
            ],
        ]);

        $this->actingAs($admin)
            ->getJson('/api/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.siswa', 1)
            ->assertJsonPath('stats.jadwal', 1);

        $this->actingAs($wali)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('counts.jadwal', 1);

        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/kelas')
            ->assertOk()
            ->assertJsonPath('items.0.jumlahSiswa', 1);

        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A')
            ->assertOk()
            ->assertJsonCount(1, 'siswa')
            ->assertJsonPath('siswa.0.nama', 'Murid Tahun Ini');

        // Ganti periode aktif ke 2025/2026 Ganjil.
        $this->setPeriode($admin, '2025/2026', 'Ganjil');

        $this->actingAs($wali)
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('counts.jadwal', 1);

        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/kelas')
            ->assertOk()
            ->assertJsonPath('items.0.jumlahSiswa', 1);

        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A')
            ->assertOk()
            ->assertJsonCount(1, 'siswa')
            ->assertJsonPath('siswa.0.nama', 'Murid Tahun Lalu');

        $this->actingAs($admin)
            ->getJson('/api/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('stats.siswa', 1)
            ->assertJsonPath('stats.jadwal', 1);
    }
}
