<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SiswaLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create([
            'username' => 'admin-siswa',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Admin Siswa',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Admin / Operator',
            'status' => 'Aktif',
        ]);
    }

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-siswa',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Mapel',
            'mapel' => 'IPA',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_pindah_kelas_naik_kelas_kelulusan_dan_reaktivasi_tercatat_di_riwayat(): void
    {
        $admin = $this->admin();
        $guru = $this->guru();

        $s1 = DB::table('siswa')->insertGetId([
            'kelas' => 'VII-A',
            'nis' => '2001',
            'nisn' => '002001',
            'nama' => 'Budi Santoso',
            'jk' => 'L',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);
        $s2 = DB::table('siswa')->insertGetId([
            'kelas' => 'VII-A',
            'nis' => '2002',
            'nisn' => '002002',
            'nama' => 'Siti Aminah',
            'jk' => 'P',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);
        $s3 = DB::table('siswa')->insertGetId([
            'kelas' => 'IX-A',
            'nis' => '2003',
            'nisn' => '002003',
            'nama' => 'Ahmad Alumni',
            'jk' => 'L',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        // 1. Pindah kelas tunggal
        $this->actingAs($admin)
            ->postJson('/api/admin/siswa/pindah-kelas', [
                'siswaId' => $s1,
                'kelasTujuan' => 'VII-B',
                'tahunPelajaran' => '2026/2027',
                'keterangan' => 'Penyesuaian rombel',
            ])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertSame('VII-B', DB::table('siswa')->where('id', $s1)->value('kelas'));

        // Pindah ke kelas sama ditolak
        $this->postJson('/api/admin/siswa/pindah-kelas', [
            'siswaId' => $s1,
            'kelasTujuan' => 'VII-B',
        ])->assertStatus(400);

        // 2. Naik kelas massal
        $this->postJson('/api/admin/siswa/naik-kelas', [
            'siswaIds' => [$s1, $s2],
            'mode' => 'naik_kelas',
            'kelasTujuan' => 'VIII-A',
            'tahunPelajaran' => '2027/2028',
        ])->assertOk()->assertJsonPath('updatedCount', 2);

        $this->assertSame('VIII-A', DB::table('siswa')->where('id', $s2)->value('kelas'));

        // 3. Kelulusan menjadi Alumni
        $this->postJson('/api/admin/siswa/naik-kelas', [
            'siswaIds' => [$s3],
            'mode' => 'lulus',
            'tahunPelajaran' => '2026/2027',
        ])->assertOk()->assertJsonPath('updatedCount', 1);

        $this->assertSame('Alumni', DB::table('siswa')->where('id', $s3)->value('status'));

        // Daftar siswa guru mengecualikan Alumni
        $guruList = $this->actingAs($guru)->getJson('/api/siswa')->assertOk()->json('items');
        $this->assertCount(2, $guruList);

        // 4. Aktifkan kembali Alumni
        $this->actingAs($admin)
            ->patchJson("/api/admin/siswa/{$s3}/status", [
                'status' => 'Aktif',
                'kelas' => 'IX-B',
                'keterangan' => 'Koreksi kelulusan',
            ])
            ->assertOk();

        $this->assertSame('Aktif', DB::table('siswa')->where('id', $s3)->value('status'));
        $this->assertSame('IX-B', DB::table('siswa')->where('id', $s3)->value('kelas'));

        // Riwayat mencatat 5 peristiwa (1 pindah + 2 naik + 1 lulus + 1 aktif_kembali)
        $this->getJson('/api/admin/siswa/riwayat')
            ->assertOk()
            ->assertJsonPath('total', 5);
    }

    public function test_siswa_menolak_foto_url_tidak_aman(): void
    {
        $this->actingAs($this->admin())
            ->postJson('/api/admin/siswa', [
                'kelas' => 'VII-A',
                'nama' => 'Siswa Foto XSS',
                'jk' => 'L',
                'fotoUrl' => 'javascript:alert(1)',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['fotoUrl']);
    }

    public function test_admin_dapat_import_siswa_csv_dan_melewati_nis_ganda(): void
    {
        $this->actingAs($this->admin());

        $res = $this->postJson('/api/admin/siswa/import', [
            'rows' => [
                ['kelas' => 'VII-A', 'nis' => '5001', 'nisn' => '005001', 'nama' => 'Siswa Import 1', 'jk' => 'L'],
                ['kelas' => 'VII-A', 'nis' => '5001', 'nisn' => '005002', 'nama' => 'Duplikat NIS', 'jk' => 'P'],
                ['kelas' => 'VII-B', 'nis' => '5002', 'nisn' => '005003', 'nama' => 'Siswa Import 2', 'jk' => 'P'],
            ],
        ])->assertOk();

        $res->assertJsonPath('inserted', 2)->assertJsonPath('skipped', 1);
    }
}
