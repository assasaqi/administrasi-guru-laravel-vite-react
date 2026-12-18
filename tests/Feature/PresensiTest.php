<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PresensiTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-presensi'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Presensi',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_presensi_simpan_tampil_dan_mengecualikan_alumni_yang_tidak_tercatat(): void
    {
        $owner = $this->guru('presensi-owner');
        $this->actingAs($owner);

        DB::table('siswa')->insert([
            [
                'kelas' => 'VII-A',
                'nis' => '1001',
                'nisn' => '001001',
                'nama' => 'Siswa Aktif',
                'jk' => 'L',
                'status' => 'Aktif',
                'created_at' => now(),
            ],
            [
                'kelas' => 'VII-A',
                'nis' => '1002',
                'nisn' => '001002',
                'nama' => 'Siswa Alumni',
                'jk' => 'P',
                'status' => 'Alumni',
                'created_at' => now(),
            ],
        ]);

        $this->postJson('/api/presensi', [
            'tanggal' => '2026-08-14',
            'kelas' => 'VII-A',
            'jamKe' => 'Jam ke-1',
            'entries' => [
                ['nis' => '1001', 'nama' => 'Siswa Aktif', 'status' => 'S', 'catatan' => 'Demam'],
            ],
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $summary = $this->getJson('/api/presensi')->assertOk()->json('items.0');
        $this->assertSame(1, $summary['sakit']);
        $this->assertSame(0, $summary['hadir']);

        $presensiId = $summary['id'];
        $detail = $this->getJson("/api/presensi/{$presensiId}")->assertOk()->json('students');
        $this->assertCount(1, $detail);
        $this->assertSame('Siswa Aktif', $detail[0]['nama']);
        $this->assertSame('S', $detail[0]['status']);

        $this->actingAs($this->guru('presensi-other'))
            ->getJson("/api/presensi/{$presensiId}")
            ->assertStatus(404);
    }
}
