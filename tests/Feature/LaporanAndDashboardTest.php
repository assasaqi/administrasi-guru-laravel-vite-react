<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class LaporanAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username, string $nama): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => $nama,
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_laporan_cetak_mengecualikan_alumni_yang_tidak_memiliki_presensi_tersimpan(): void
    {
        $guru = $this->guru('guru-laporan', 'Guru Laporan');

        DB::table('siswa')->insert([
            [
                'kelas' => 'VII-A',
                'nis' => '101',
                'nisn' => '00101',
                'nama' => 'Ani Aktif',
                'jk' => 'P',
                'status' => 'Aktif',
                'created_at' => now(),
            ],
            [
                'kelas' => 'VII-A',
                'nis' => '102',
                'nisn' => '00102',
                'nama' => 'Budi Alumni',
                'jk' => 'L',
                'status' => 'Alumni',
                'created_at' => now(),
            ],
        ]);

        $res = $this->actingAs($guru)
            ->getJson('/api/laporan-cetak?kelas=VII-A')
            ->assertOk();

        $rows = $res->json('presensiRows');
        $this->assertCount(1, $rows);
        $this->assertSame('Ani Aktif', $rows[0]['nama']);
    }

    public function test_dashboard_guru_dan_admin_menghitung_data_secara_akurat(): void
    {
        $admin = User::create([
            'username' => 'admin-dash',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Admin Dash',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Admin / Operator',
            'status' => 'Aktif',
        ]);
        $guruA = $this->guru('guru-dash-a', 'Guru Alpha');
        $guruB = $this->guru('guru-dash-b', 'Guru Beta');

        DB::table('jadwal_mengajar')->insert([
            [
                'user_id' => $guruA->id,
                'guru_nama' => 'Guru Alpha',
                'hari' => 'Senin',
                'jam_ke' => 'Jam ke-1',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
            ],
            [
                'user_id' => null,
                'guru_nama' => 'Guru Beta',
                'hari' => 'Selasa',
                'jam_ke' => 'Jam ke-1',
                'kelas' => 'VII-B',
                'mapel' => 'Matematika',
                'keterangan' => '',
            ],
        ]);

        DB::table('penilaian_nilai')->insert([
            'user_id' => $guruA->id,
            'nama_guru' => $guruA->nama,
            'tahun_pelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
            'judul' => 'UH 1',
            'kategori' => 'Formatif',
            'kkm' => 75,
            'tanggal' => '2026-08-20',
            'created_at' => now(),
        ]);

        DB::table('siswa')->insert([
            [
                'kelas' => 'VII-A',
                'nis' => '1',
                'nama' => 'Aktif 1',
                'jk' => 'L',
                'status' => 'Aktif',
                'created_at' => now(),
            ],
            [
                'kelas' => 'IX-A',
                'nis' => '2',
                'nama' => 'Alumni 1',
                'jk' => 'P',
                'status' => 'Alumni',
                'created_at' => now(),
            ],
        ]);

        $guruDash = $this->actingAs($guruA)->getJson('/api/dashboard')->assertOk();
        $this->assertSame(1, $guruDash->json('counts.jadwal'));
        $this->assertSame(1, $guruDash->json('counts.penilaian'));

        $adminDash = $this->actingAs($admin)->getJson('/api/admin/dashboard')->assertOk();
        $this->assertSame(1, $adminDash->json('stats.siswa'));
    }
}
