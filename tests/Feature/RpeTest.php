<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class RpeTest extends TestCase
{
    use RefreshDatabase;

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-rpe',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru RPE',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'bulan' => 'Juli',
            'jumlahPekan' => 5,
            'pekanTidakEfektif' => 2,
            'keterangan' => 'Libur dan MPLS',
        ], $overrides);
    }

    public function test_bulan_yang_sama_tidak_boleh_ditambahkan_dua_kali(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/rpe', $this->payload())
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->postJson('/api/rpe', $this->payload(['jumlahPekan' => 4, 'pekanTidakEfektif' => 0]))
            ->assertStatus(400)
            ->assertJson(['ok' => false]);
    }

    public function test_edit_bulan_yang_sama_tetap_diperbolehkan(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/rpe', $this->payload())->assertStatus(201);

        $id = $this->getJson('/api/rpe')->json('items.0.id');

        $this->putJson("/api/rpe/{$id}", $this->payload(['keterangan' => 'Diperbarui']))
            ->assertOk()
            ->assertJson(['ok' => true]);
    }

    public function test_edit_tanpa_perubahan_tidak_dianggap_data_hilang(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/rpe', $this->payload())->assertStatus(201);
        $id = $this->getJson('/api/rpe')->json('items.0.id');

        $this->putJson("/api/rpe/{$id}", $this->payload())
            ->assertOk()
            ->assertJson(['ok' => true]);
    }

    public function test_pengaturan_jp_per_pekan_tersimpan_dan_dibaca_kembali(): void
    {
        $this->actingAs($this->guru());

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson(['ok' => true, 'jpPerPekan' => 2]);

        $this->putJson('/api/rpe/pengaturan', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'jpPerPekan' => 6,
        ])->assertOk()->assertJson(['ok' => true]);

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson(['jpPerPekan' => 6]);
    }

    public function test_pekan_tidak_efektif_melebihi_jumlah_pekan_ditolak(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/rpe', $this->payload(['jumlahPekan' => 2, 'pekanTidakEfektif' => 3]))
            ->assertStatus(400)
            ->assertJson(['ok' => false]);
    }

    public function test_hitung_pekan_memakai_kalender_pendidikan(): void
    {
        $guru = $this->guru();
        $this->actingAs($guru);

        DB::table('kalender_pendidikan')->insert([
            'user_id' => $guru->id,
            'tanggal_mulai' => '2026-07-06',
            'tanggal_selesai' => '2026-07-11',
            'judul' => 'MPLS',
            'kategori' => 'Kegiatan Madrasah',
            'keterangan' => '',
            'created_at' => now(),
        ]);

        $this->postJson('/api/rpe/hitung', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'bulan' => 'Juli',
        ])
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'items' => [[
                    'bulan' => 'Juli',
                    'jumlahPekan' => 4,
                    'pekanTidakEfektif' => 1,
                    'pekanEfektif' => 3,
                    'keterangan' => 'MPLS',
                ]],
            ]);
    }

    public function test_isi_6_bulan_otomatis_memakai_hitungan_kalender(): void
    {
        $guru = $this->guru();
        $this->actingAs($guru);

        DB::table('kalender_pendidikan')->insert([
            'user_id' => $guru->id,
            'tanggal_mulai' => '2026-07-06',
            'tanggal_selesai' => '2026-07-11',
            'judul' => 'MPLS',
            'kategori' => 'Kegiatan Madrasah',
            'keterangan' => '',
            'created_at' => now(),
        ]);

        $this->postJson('/api/rpe/generate', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $items = collect($this->getJson('/api/rpe')->json('items'));
        $juli = $items->firstWhere('bulan', 'Juli');

        $this->assertSame(4, $juli['jumlahPekan']);
        $this->assertSame(1, $juli['pekanTidakEfektif']);
        $this->assertSame(3, $juli['pekanEfektif']);
        $this->assertSame('MPLS', $juli['keterangan']);
    }

    public function test_bulan_di_luar_semester_ditolak(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/rpe', $this->payload(['bulan' => 'Januari']))
            ->assertStatus(400)
            ->assertJson(['ok' => false]);

        $this->postJson('/api/rpe', $this->payload(['semester' => 'Genap', 'bulan' => 'Januari']))
            ->assertStatus(201)
            ->assertJson(['ok' => true]);
    }

    public function test_pengaturan_jp_memakai_total_jp_dari_jadwal_mengajar(): void
    {
        $guru = $this->guru();
        $this->actingAs($guru);

        DB::table('jadwal_mengajar')->insert([
            [
                'user_id' => null,
                'guru_nama' => 'Guru RPE',
                'hari' => 'Senin',
                'jam_ke' => 'Jam ke-1, Jam ke-2',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
                'created_at' => now(),
            ],
            [
                'user_id' => null,
                'guru_nama' => 'Guru RPE',
                'hari' => 'Selasa',
                'jam_ke' => 'Jam ke-3, Jam ke-4',
                'kelas' => 'VIII-B',
                'mapel' => 'Matematika',
                'keterangan' => '',
                'created_at' => now(),
            ],
        ]);

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'jpPerPekan' => 4,
                'sumber' => 'jadwal',
                'jadwal' => ['jp' => 4, 'entri' => 2, 'mapel' => 1, 'kelas' => 2],
            ]);
    }

    public function test_pengaturan_jp_mengutamakan_jjm_mata_pelajaran(): void
    {
        $guru = $this->guru();
        $this->actingAs($guru);

        DB::table('lembaga_mapel')->insert([
            'kode' => 'MTK',
            'nama' => 'Matematika',
            'induk' => '',
            'kelompok' => 'Umum',
            'jurusan' => 'UMUM',
            'kurikulum' => 'Kurikulum Merdeka',
            'mapel_pilihan' => 0,
            'jjm' => 4,
            'urutan' => 1,
            'kkm' => 75,
            'created_at' => now(),
        ]);

        DB::table('jadwal_mengajar')->insert([
            'user_id' => $guru->id,
            'guru_nama' => 'Guru RPE',
            'hari' => 'Senin',
            'jam_ke' => 'Jam ke-1, Jam ke-2',
            'kelas' => 'VII-A',
            'mapel' => 'Matematika',
            'keterangan' => '',
            'created_at' => now(),
        ]);

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson([
                'jpPerPekan' => 4,
                'sumber' => 'mapel',
                'mapel' => ['nama' => 'Matematika', 'jjm' => 4],
                'jadwal' => ['jp' => 2],
                'selisihJadwal' => true,
            ]);
    }

    public function test_pengaturan_jp_kembali_ke_manual_bila_tanpa_jadwal(): void
    {
        $this->actingAs($this->guru());

        $this->putJson('/api/rpe/pengaturan', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'jpPerPekan' => 3,
        ])->assertOk();

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson([
                'jpPerPekan' => 3,
                'jpManual' => 3,
                'sumber' => 'manual',
                'jadwal' => ['jp' => 0],
            ]);
    }

    public function test_ejaan_mapel_lama_tetap_cocok_dengan_master_mapel(): void
    {
        $guru = $this->guru();
        $guru->mapel = 'Al-Quran Hadits';
        $guru->save();

        DB::table('lembaga_mapel')->insert([
            'kode' => 'QH',
            'nama' => "Al-Qur'an Hadis",
            'induk' => '',
            'kelompok' => 'PAI',
            'jurusan' => 'UMUM',
            'kurikulum' => 'Kurikulum Merdeka',
            'mapel_pilihan' => 0,
            'jjm' => 2,
            'urutan' => 1,
            'kkm' => 75,
            'created_at' => now(),
        ]);

        $this->actingAs($guru);

        $this->getJson('/api/rpe/pengaturan?tahunPelajaran=2026/2027&semester=Ganjil')
            ->assertOk()
            ->assertJson([
                'sumber' => 'mapel',
                'jpPerPekan' => 2,
                'mapel' => ['nama' => "Al-Qur'an Hadis", 'jjm' => 2],
            ]);
    }

    public function test_hitung_ulang_menimpa_data_bulan_yang_sudah_ada(): void
    {
        $guru = $this->guru();
        $this->actingAs($guru);

        $this->postJson('/api/rpe', $this->payload([
            'bulan' => 'Juli',
            'jumlahPekan' => 6,
            'pekanTidakEfektif' => 6,
            'keterangan' => 'Data lama',
        ]))->assertStatus(201);

        DB::table('kalender_pendidikan')->insert([
            'user_id' => $guru->id,
            'tanggal_mulai' => '2026-07-06',
            'tanggal_selesai' => '2026-07-11',
            'judul' => 'MPLS',
            'kategori' => 'Kegiatan Madrasah',
            'keterangan' => '',
            'created_at' => now(),
        ]);

        $this->postJson('/api/rpe/generate', [
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'timpa' => true,
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $items = collect($this->getJson('/api/rpe')->json('items'));
        $juli = $items->firstWhere('bulan', 'Juli');

        $this->assertSame(4, $juli['jumlahPekan']);
        $this->assertSame(1, $juli['pekanTidakEfektif']);
        $this->assertSame(3, $juli['pekanEfektif']);
        $this->assertSame('MPLS', $juli['keterangan']);
        $this->assertSame(1, $items->where('bulan', 'Juli')->count());
    }
}
