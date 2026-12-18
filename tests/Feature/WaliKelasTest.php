<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class WaliKelasTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $username, string $nama, string $mapel = 'Matematika'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => $nama,
            'mapel' => $mapel,
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function kelas(string $nama, string $waliKelas = '', string $tingkat = 'VII'): void
    {
        DB::table('lembaga_kelas')->insert([
            'tingkat' => $tingkat,
            'nama' => $nama,
            'nama_alias' => '',
            'wali_kelas' => $waliKelas,
            'jurusan' => 'UMUM',
            'jenis' => 'Paket',
            'kurikulum' => 'Kurmer',
            'jenis_nama_kelas' => 'Huruf',
            'kapasitas' => 32,
            'created_at' => now(),
        ]);
    }

    private function siswa(string $kelas, string $nis, string $nama, string $jk = 'L', string $status = 'Aktif'): int
    {
        return (int) DB::table('siswa')->insertGetId([
            'kelas' => $kelas,
            'nis' => $nis,
            'nisn' => '00'.$nis,
            'nama' => $nama,
            'jk' => $jk,
            'status' => $status,
            'created_at' => now(),
        ]);
    }

    public function test_kelas_binaan_terdeteksi_dari_lembaga_kelas_dan_akses_dibatasi(): void
    {
        $wali = $this->user('wali.a', 'AHMAD IRAWADI, S.Pd');
        $lain = $this->user('guru.lain', 'Guru Biasa');

        $this->kelas('VII-A', ' ahmad irawadi, s.pd ');
        $this->kelas('VII-B', '');
        $this->kelas('VIII-A', 'Guru Pengganti', 'VIII');

        $this->siswa('VII-A', '7001', 'Andi Aktif');
        $this->siswa('VII-A', '7002', 'Bela Aktif', 'P');
        $this->siswa('VII-A', '7003', 'Citra Alumni', 'P', 'Alumni');
        $this->siswa('VIII-A', '8001', 'Dedi Kelas Lain');

        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/kelas')
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.nama', 'VII-A')
            ->assertJsonPath('items.0.jumlahSiswa', 2)
            ->assertJsonPath('items.0.waliKelas', ' ahmad irawadi, s.pd ');

        $this->actingAs($wali)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.kelasBinaan', ['VII-A']);

        $this->actingAs($lain)
            ->getJson('/api/wali-kelas/kelas')
            ->assertOk()
            ->assertJsonCount(0, 'items');

        $this->actingAs($lain)
            ->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('user.kelasBinaan', []);

        // Bukan wali kelas tidak boleh membuka rekap kelas mana pun.
        $this->actingAs($lain)->getJson('/api/wali-kelas/rekap?kelas=VII-A')->assertStatus(403);

        // Wali kelas hanya boleh membuka kelas yang dibinanya.
        $this->actingAs($wali)->getJson('/api/wali-kelas/rekap?kelas=VII-B')->assertStatus(403);
        $this->actingAs($wali)->getJson('/api/wali-kelas/rekap?kelas=VIII-A')->assertStatus(403);

        // Tanpa parameter kelas, wali diarahkan ke kelas binaannya.
        $this->actingAs($wali)
            ->getJson('/api/wali-kelas/rekap')
            ->assertOk()
            ->assertJsonPath('kelas.nama', 'VII-A')
            ->assertJsonCount(2, 'siswa');
    }

    public function test_rekap_wali_kelas_menghitung_presensi_dan_nilai_lintas_mapel(): void
    {
        $wali = $this->user('wali.rekap', 'Wali Kelas A');
        $guruMat = $this->user('guru.mat', 'Guru Matematika', 'Matematika');
        $guruIpa = $this->user('guru.ipa', 'Guru IPA', 'IPA');

        $this->kelas('VII-A', 'Wali Kelas A');
        $this->kelas('VII-B', 'Wali Kelas B');

        $andiId = $this->siswa('VII-A', '9001', 'Andi');
        $belaId = $this->siswa('VII-A', '9002', 'Bela', 'P');
        $citraId = $this->siswa('VII-A', '9003', 'Citra', 'P');
        $this->siswa('VII-A', '9004', 'Dodi Alumni', 'L', 'Alumni');
        $this->siswa('VII-B', '9101', 'Eka Kelas Lain', 'P');

        // Presensi lintas guru: 2 pertemuan, 6 detail (H3, S1, I1, A1).
        $this->actingAs($guruMat)->postJson('/api/presensi', [
            'tanggal' => '2026-08-10',
            'kelas' => 'VII-A',
            'jamKe' => 'Jam ke-1',
            'entries' => [
                ['nis' => '9001', 'nama' => 'Andi', 'status' => 'H', 'catatan' => ''],
                ['nis' => '9002', 'nama' => 'Bela', 'status' => 'S', 'catatan' => 'Demam'],
                ['nis' => '9003', 'nama' => 'Citra', 'status' => 'A', 'catatan' => ''],
            ],
        ])->assertStatus(201);

        $this->actingAs($guruIpa)->postJson('/api/presensi', [
            'tanggal' => '2026-08-11',
            'kelas' => 'VII-A',
            'jamKe' => 'Jam ke-2',
            'entries' => [
                ['nis' => '9001', 'nama' => 'Andi', 'status' => 'H', 'catatan' => ''],
                ['nis' => '9002', 'nama' => 'Bela', 'status' => 'H', 'catatan' => ''],
                ['nis' => '9003', 'nama' => 'Citra', 'status' => 'I', 'catatan' => 'Acara keluarga'],
            ],
        ])->assertStatus(201);

        // Nilai Matematika oleh guru Matematika (bukan wali).
        $this->actingAs($guruMat)->postJson('/api/nilai', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
            'judul' => 'Sumatif Bab 1',
            'kategori' => 'Sumatif Lingkup Materi',
            'kkm' => 75,
            'tanggal' => '2026-09-01',
            'items' => [
                ['siswaId' => $andiId, 'nis' => '9001', 'namaSiswa' => 'Andi', 'nilai' => 90, 'remedial' => null, 'pengayaan' => 'Olimpiade', 'catatan' => 'Sangat baik'],
                ['siswaId' => $belaId, 'nis' => '9002', 'namaSiswa' => 'Bela', 'nilai' => 60, 'remedial' => 80, 'pengayaan' => '', 'catatan' => 'Tuntas remedial'],
                ['siswaId' => $citraId, 'nis' => '9003', 'namaSiswa' => 'Citra', 'nilai' => 50, 'remedial' => null, 'pengayaan' => '', 'catatan' => ''],
            ],
        ])->assertStatus(201);

        // Nilai IPA oleh guru IPA.
        $this->actingAs($guruIpa)->postJson('/api/nilai', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'IPA',
            'kelas' => 'VII-A',
            'judul' => 'Praktik 1',
            'kategori' => 'Praktik / Keterampilan',
            'kkm' => 70,
            'tanggal' => '2026-09-05',
            'items' => [
                ['siswaId' => $andiId, 'nis' => '9001', 'namaSiswa' => 'Andi', 'nilai' => 80, 'remedial' => null, 'pengayaan' => '', 'catatan' => ''],
                ['siswaId' => $belaId, 'nis' => '9002', 'namaSiswa' => 'Bela', 'nilai' => 75, 'remedial' => null, 'pengayaan' => '', 'catatan' => ''],
                ['siswaId' => $citraId, 'nis' => '9003', 'namaSiswa' => 'Citra', 'nilai' => 65, 'remedial' => null, 'pengayaan' => '', 'catatan' => ''],
            ],
        ])->assertStatus(201);

        // Penilaian semester Genap tidak ikut rekap semester Ganjil.
        $this->actingAs($guruMat)->postJson('/api/nilai', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Genap',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
            'judul' => 'Sumatif Genap',
            'kategori' => 'Sumatif Akhir Semester (SAS)',
            'kkm' => 75,
        ])->assertStatus(201);

        $rekap = $this->actingAs($wali)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A&semester=Ganjil&tahunPelajaran=2026/2027')
            ->assertOk()
            ->json();

        $this->assertCount(3, $rekap['siswa']);
        $this->assertSame(['Andi', 'Bela', 'Citra'], array_column($rekap['siswa'], 'nama'));

        $siswa = collect($rekap['siswa'])->keyBy('nama');
        $this->assertSame(2, $siswa['Andi']['presensi']['hadir']);
        $this->assertSame(2, $siswa['Andi']['presensi']['total']);
        $this->assertEquals(100, $siswa['Andi']['presensi']['persenHadir']);
        $this->assertSame(['hadir' => 1, 'sakit' => 1, 'izin' => 0, 'alpa' => 0, 'total' => 2], [
            'hadir' => $siswa['Bela']['presensi']['hadir'],
            'sakit' => $siswa['Bela']['presensi']['sakit'],
            'izin' => $siswa['Bela']['presensi']['izin'],
            'alpa' => $siswa['Bela']['presensi']['alpa'],
            'total' => $siswa['Bela']['presensi']['total'],
        ]);
        $this->assertSame(1, $siswa['Citra']['presensi']['izin']);
        $this->assertSame(1, $siswa['Citra']['presensi']['alpa']);
        $this->assertEquals(0, $siswa['Citra']['presensi']['persenHadir']);

        // Lintas mapel & guru, hanya semester Ganjil.
        $this->assertCount(2, $rekap['meetings']);
        $this->assertCount(2, $rekap['assessments']);
        $this->assertSame(['IPA', 'Matematika'], array_column($rekap['perMapel'], 'mapel'));

        $mat = collect($rekap['assessments'])->firstWhere('judul', 'Sumatif Bab 1');
        $this->assertSame('Guru Matematika', $mat['namaGuru']);
        $this->assertSame(3, $mat['totalSiswa']);
        $this->assertSame(2, $mat['tuntasCount']);
        $this->assertSame(1, $mat['belumTuntasCount']);
        $this->assertSame(2, $mat['remedialCount']);
        $this->assertSame(1, $mat['pengayaanCount']);
        $this->assertEquals(73.3, $mat['rataRata']);
        $this->assertSame(80, collect($mat['items'])->firstWhere('namaSiswa', 'Bela')['nilaiAkhir']);
        $this->assertTrue(collect($mat['items'])->firstWhere('namaSiswa', 'Bela')['tuntas']);
        $this->assertFalse(collect($mat['items'])->firstWhere('namaSiswa', 'Citra')['tuntas']);

        // Ringkasan nilai per siswa.
        $this->assertSame(2, $siswa['Andi']['nilai']['jumlahDinilai']);
        $this->assertSame(2, $siswa['Andi']['nilai']['jumlahTuntas']);
        $this->assertEquals(85, $siswa['Andi']['nilai']['rataRata']);
        $this->assertSame(1, $siswa['Andi']['nilai']['jumlahPengayaan']);
        $this->assertSame(1, $siswa['Bela']['nilai']['jumlahRemedial']);
        $this->assertEquals(77.5, $siswa['Bela']['nilai']['rataRata']);
        $this->assertSame(2, $siswa['Citra']['nilai']['jumlahBelumTuntas']);
        $this->assertSame(2, $siswa['Citra']['nilai']['jumlahRemedial']);
        $this->assertEquals(57.5, $siswa['Citra']['nilai']['rataRata']);

        $this->assertSame(3, $rekap['ringkasan']['totalSiswa']);
        $this->assertSame(2, $rekap['ringkasan']['totalPertemuan']);
        $this->assertEquals(50, $rekap['ringkasan']['persenHadir']);
        $this->assertSame(2, $rekap['ringkasan']['totalPenilaian']);
        $this->assertSame(2, $rekap['ringkasan']['totalMapel']);
        $this->assertSame(2, $rekap['ringkasan']['siswaPerluPerhatian']);
        $this->assertSame(3, $rekap['ringkasan']['totalRemedial']);
        $this->assertSame(1, $rekap['ringkasan']['totalPengayaan']);

        // Filter semester Genap hanya mengambil penilaian Genap.
        $genap = $this->actingAs($wali)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A&semester=Genap&tahunPelajaran=2026/2027')
            ->assertOk()
            ->json();
        $this->assertCount(1, $genap['assessments']);
        $this->assertSame('Sumatif Genap', $genap['assessments'][0]['judul']);

        // Wali kelas lain tetap tidak bisa melihat rekap VII-A.
        $this->actingAs($guruMat)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A&semester=Ganjil&tahunPelajaran=2026/2027')
            ->assertStatus(403);
    }

    public function test_catatan_bimbingan_wali_kelas_crud_dan_isolasi(): void
    {
        $waliA = $this->user('wali.catatan.a', 'Wali Catatan A');
        $waliB = $this->user('wali.catatan.b', 'Wali Catatan B');
        $guruLain = $this->user('guru.catatan', 'Guru Biasa');

        $this->kelas('VII-A', 'Wali Catatan A');
        $this->kelas('VII-B', 'Wali Catatan B');

        $belaId = $this->siswa('VII-A', '9201', 'Bela');
        $this->siswa('VII-B', '9301', 'Eka');

        // Simpan catatan untuk siswa tertentu.
        $createRes = $this->actingAs($waliA)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-18',
            'siswaId' => $belaId,
            'kategori' => 'Akademik',
            'catatan' => 'Nilai Matematika menurun, perlu pendampingan.',
            'tindakLanjut' => 'Konseling dengan orang tua',
        ])->assertStatus(201)->assertJson(['ok' => true]);
        $catatanId = $createRes->json('id');

        // Simpan catatan umum kelas.
        $this->actingAs($waliA)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-19',
            'siswaId' => null,
            'kategori' => 'Kehadiran',
            'catatan' => 'Sosialisasi tata tertib kehadiran.',
            'tindakLanjut' => '',
        ])->assertStatus(201);

        $rekap = $this->actingAs($waliA)
            ->getJson('/api/wali-kelas/rekap?kelas=VII-A')
            ->assertOk()
            ->json();

        $this->assertCount(2, $rekap['catatan']);
        $this->assertSame('Sosialisasi tata tertib kehadiran.', $rekap['catatan'][0]['catatan']);
        $this->assertNull($rekap['catatan'][0]['siswaId']);
        $this->assertSame('', $rekap['catatan'][0]['namaSiswa']);

        $siswaCatatan = $rekap['catatan'][1];
        $this->assertSame($catatanId, $siswaCatatan['id']);
        $this->assertSame($waliA->id, $siswaCatatan['userId']);
        $this->assertSame('Wali Catatan A', $siswaCatatan['namaGuru']);
        $this->assertSame($belaId, $siswaCatatan['siswaId']);
        $this->assertSame('9201', $siswaCatatan['nis']);
        $this->assertSame('Bela', $siswaCatatan['namaSiswa']);
        $this->assertSame('Konseling dengan orang tua', $siswaCatatan['tindakLanjut']);
        $this->assertSame(2, $rekap['ringkasan']['totalCatatan']);
        $this->assertSame(1, $rekap['siswa'][0]['jumlahCatatan']);

        // Validasi & otorisasi.
        $this->actingAs($waliA)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-18',
            'kategori' => 'Akademik',
            'catatan' => 'x',
        ])->assertStatus(422);

        $this->actingAs($waliA)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-18',
            'siswaId' => 99999,
            'kategori' => 'Akademik',
            'catatan' => 'Siswa tidak ada',
        ])->assertStatus(422);

        $this->actingAs($waliA)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-B',
            'tanggal' => '2026-12-18',
            'kategori' => 'Akademik',
            'catatan' => 'Bukan kelas binaan',
        ])->assertStatus(403);

        $this->actingAs($waliB)->postJson('/api/wali-kelas/catatan', [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-18',
            'kategori' => 'Akademik',
            'catatan' => 'Bukan kelas binaan',
        ])->assertStatus(403);

        // Wali kelas lain tidak melihat catatan kelas VII-A.
        $rekapB = $this->actingAs($waliB)->getJson('/api/wali-kelas/rekap?kelas=VII-B')->assertOk()->json();
        $this->assertCount(0, $rekapB['catatan']);

        // Hanya pemilik catatan yang bisa mengubah/menghapus.
        $payloadUpdate = [
            'kelas' => 'VII-A',
            'tanggal' => '2026-12-20',
            'siswaId' => null,
            'kategori' => 'Sosial & Emosional',
            'catatan' => 'Catatan diperbarui menjadi umum.',
            'tindakLanjut' => 'Pantau mingguan',
        ];
        $this->actingAs($waliB)->putJson("/api/wali-kelas/catatan/{$catatanId}", $payloadUpdate)->assertStatus(404);
        $this->actingAs($guruLain)->putJson("/api/wali-kelas/catatan/{$catatanId}", $payloadUpdate)->assertStatus(404);
        $this->actingAs($guruLain)->deleteJson("/api/wali-kelas/catatan/{$catatanId}")->assertStatus(404);

        $this->actingAs($waliA)->putJson("/api/wali-kelas/catatan/{$catatanId}", $payloadUpdate)
            ->assertOk()
            ->assertJson(['ok' => true]);

        $afterUpdate = collect(
            $this->actingAs($waliA)->getJson('/api/wali-kelas/rekap?kelas=VII-A')->assertOk()->json('catatan')
        )->firstWhere('id', $catatanId);
        $this->assertNull($afterUpdate['siswaId']);
        $this->assertSame('', $afterUpdate['namaSiswa']);
        $this->assertSame('Sosial & Emosional', $afterUpdate['kategori']);
        $this->assertSame('Catatan diperbarui menjadi umum.', $afterUpdate['catatan']);
        $this->assertSame('2026-12-20', $afterUpdate['tanggal']);

        $this->actingAs($waliB)->deleteJson("/api/wali-kelas/catatan/{$catatanId}")->assertStatus(404);
        $this->actingAs($waliA)->deleteJson("/api/wali-kelas/catatan/{$catatanId}")
            ->assertOk()
            ->assertJson(['ok' => true]);
        $this->actingAs($waliA)->deleteJson("/api/wali-kelas/catatan/{$catatanId}")->assertStatus(404);

        $remaining = $this->actingAs($waliA)->getJson('/api/wali-kelas/rekap?kelas=VII-A')->assertOk()->json('catatan');
        $this->assertCount(1, $remaining);
    }
}
