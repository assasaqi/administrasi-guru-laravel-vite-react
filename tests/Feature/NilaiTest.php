<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class NilaiTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-nilai'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Nilai',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_nilai_crud_analisis_kkm_dan_remedial_pengayaan_serta_isolasi_kepemilikan(): void
    {
        $owner = $this->guru('nilai-owner');
        $other = $this->guru('nilai-other');

        $aktif1 = DB::table('siswa')->insertGetId([
            'kelas' => 'VIII-A',
            'nis' => '3001',
            'nisn' => '003001',
            'nama' => 'Andi Tuntas',
            'jk' => 'L',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);
        $aktif2 = DB::table('siswa')->insertGetId([
            'kelas' => 'VIII-A',
            'nis' => '3002',
            'nisn' => '003002',
            'nama' => 'Bela Remedial',
            'jk' => 'P',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);
        DB::table('siswa')->insert([
            'kelas' => 'VIII-A',
            'nis' => '3003',
            'nisn' => '003003',
            'nama' => 'Cici Alumni',
            'jk' => 'P',
            'status' => 'Alumni',
            'created_at' => now(),
        ]);

        $createRes = $this->actingAs($owner)
            ->postJson('/api/nilai', [
                'tahunPelajaran' => '2026/2027',
                'semester' => 'Ganjil',
                'mapel' => 'Matematika',
                'kelas' => 'VIII-A',
                'judul' => 'Sumatif Bab 1',
                'kategori' => 'Sumatif Lingkup Materi',
                'kkm' => 75,
                'tanggal' => '2026-09-01',
            ])
            ->assertStatus(201);

        $nilaiId = $createRes->json('id');

        // Hanya 2 siswa aktif yang muncul
        $detail = $this->getJson("/api/nilai/{$nilaiId}")->assertOk()->json('items');
        $this->assertCount(2, $detail);

        // Simpan nilai awal + remedial + pengayaan
        $this->putJson("/api/nilai/{$nilaiId}", [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => 'VIII-A',
            'judul' => 'Sumatif Bab 1',
            'kategori' => 'Sumatif Lingkup Materi',
            'kkm' => 75,
            'tanggal' => '2026-09-01',
            'items' => [
                [
                    'siswaId' => $aktif1,
                    'nis' => '3001',
                    'namaSiswa' => 'Andi Tuntas',
                    'nilai' => 90,
                    'remedial' => null,
                    'pengayaan' => 'Soal HOTS Olimpiade',
                    'catatan' => 'Sangat baik',
                ],
                [
                    'siswaId' => $aktif2,
                    'nis' => '3002',
                    'namaSiswa' => 'Bela Remedial',
                    'nilai' => 60,
                    'remedial' => 78,
                    'pengayaan' => '',
                    'catatan' => 'Tuntas via tes ulang',
                ],
            ],
        ])->assertOk();

        // Statistik ringkas di list menghitung nilai akhir = max(nilai, remedial) => rataRata = (90+78)/2 = 84
        $summary = $this->getJson('/api/nilai')->assertOk()->json('items.0');
        $this->assertSame(2, $summary['tuntasCount']);
        $this->assertSame(0, $summary['belumTuntasCount']);
        $this->assertSame(1, $summary['remedialCount']);
        $this->assertSame(1, $summary['pengayaanCount']);
        $this->assertEquals(84, $summary['rataRata']);

        // Tolak nilai > 100
        $this->putJson("/api/nilai/{$nilaiId}", [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'kelas' => 'VIII-A',
            'judul' => 'Sumatif Bab 1',
            'kategori' => 'Sumatif Lingkup Materi',
            'kkm' => 75,
            'items' => [
                ['namaSiswa' => 'Andi Tuntas', 'nilai' => 150],
            ],
        ])->assertStatus(422);

        // Guru lain dilarang melihat/mengedit/menghapus
        $this->actingAs($other)->getJson("/api/nilai/{$nilaiId}")->assertStatus(404);
        $this->actingAs($other)->deleteJson("/api/nilai/{$nilaiId}")->assertStatus(404);

        // Leger rekap nilai lintas penilaian menghitung rata-rata siswa dengan akurat
        $rekap = $this->actingAs($owner)
            ->getJson('/api/nilai/rekap?kelas=VIII-A&semester=Ganjil')
            ->assertOk();
        $rekap->assertJsonPath('kelas', 'VIII-A');
        $this->assertCount(1, $rekap->json('assessments'));
        $students = collect($rekap->json('students'))->keyBy('namaSiswa');
        $this->assertEquals(90, $students['Andi Tuntas']['rataRata']);
        $this->assertEquals(78, $students['Bela Remedial']['rataRata']);

        $this->actingAs($owner)->deleteJson("/api/nilai/{$nilaiId}")->assertOk();
    }
}
