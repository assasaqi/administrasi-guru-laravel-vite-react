<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PerangkatTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-perangkat'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Perangkat',
            'mapel' => 'Al-Qur\'an Hadis',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function identity(array $overrides = []): array
    {
        return array_merge([
            'jenis' => 'atp',
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Al-Qur\'an Hadis',
            'kelas' => 'VII-A',
        ], $overrides);
    }

    private function endpoint(array $overrides = []): string
    {
        return '/api/perangkat?'.http_build_query($this->identity($overrides));
    }

    public function test_dokumen_belum_ada_mengembalikan_daftar_kosong(): void
    {
        $this->actingAs($this->guru());

        $this->getJson($this->endpoint())
            ->assertOk()
            ->assertJson(['ok' => true, 'items' => []]);
    }

    public function test_simpan_atp_merapikan_item_dan_bisa_dibaca_kembali(): void
    {
        $this->actingAs($this->guru());

        $this->putJson('/api/perangkat', [
            ...$this->identity(),
            'data' => [
                'items' => [
                    [
                        'elemen' => '  Al-Qur\'an  ',
                        'capaianPembelajaran' => 'Membaca Al-Qur\'an.',
                        'tujuanPembelajaran' => 'Membaca Q.S. al-Fatihah.',
                        'alokasiJp' => -4,
                        'keterangan' => 'Formatif',
                        'kolomAsing' => 'dibuang',
                    ],
                ],
                'lainnya' => 'dibuang',
            ],
        ])
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $items = $this->getJson($this->endpoint())->assertOk()->json('items');

        $this->assertCount(1, $items);
        $this->assertSame('atp', $items[0]['jenis']);
        $this->assertSame('', $items[0]['judul']);
        $this->assertSame('D', $items[0]['fase']);
        $this->assertSame('Al-Qur\'an', $items[0]['data']['items'][0]['elemen']);
        $this->assertSame(0, $items[0]['data']['items'][0]['alokasiJp']);
        $this->assertArrayNotHasKey('kolomAsing', $items[0]['data']['items'][0]);
        $this->assertArrayNotHasKey('lainnya', $items[0]['data']);
    }

    public function test_simpan_ulang_atp_memperbarui_dokumen_yang_sama(): void
    {
        $this->actingAs($this->guru());

        $firstId = $this->putJson('/api/perangkat', [
            ...$this->identity(),
            'data' => ['items' => [
                ['tujuanPembelajaran' => 'Tujuan awal', 'alokasiJp' => 2],
            ]],
        ])->assertStatus(201)->json('id');

        $secondId = $this->putJson('/api/perangkat', [
            ...$this->identity(),
            'data' => ['items' => [
                ['tujuanPembelajaran' => 'Tujuan revisi', 'alokasiJp' => 4],
            ]],
        ])->assertOk()->json('id');

        $this->assertSame($firstId, $secondId);
        $this->assertSame(1, DB::table('perangkat_dokumen')->count());
        $this->assertSame(
            'Tujuan revisi',
            $this->getJson($this->endpoint())->json('items.0.data.items.0.tujuanPembelajaran'),
        );
    }

    public function test_kktp_menyimpan_rubrik_empat_tingkat(): void
    {
        $this->actingAs($this->guru());

        $this->putJson('/api/perangkat', [
            ...$this->identity(['jenis' => 'kktp']),
            'data' => ['items' => [
                [
                    'tujuanPembelajaran' => 'Membaca Q.S. al-Fatihah.',
                    'kriteria' => 'Kelancaran bacaan',
                    'perluBimbingan' => 'Belum lancar',
                    'cukup' => 'Cukup lancar',
                    'baik' => 'Lancar',
                    'sangatBaik' => 'Sangat lancar',
                    'tindakLanjut' => 'Pendampingan',
                ],
            ]],
        ])->assertStatus(201);

        $item = $this->getJson($this->endpoint(['jenis' => 'kktp']))->json('items.0.data.items.0');

        $this->assertSame('Belum lancar', $item['perluBimbingan']);
        $this->assertSame('Cukup lancar', $item['cukup']);
        $this->assertSame('Lancar', $item['baik']);
        $this->assertSame('Sangat lancar', $item['sangatBaik']);
    }

    public function test_modul_ajar_wajib_punya_judul_dan_boleh_lebih_dari_satu(): void
    {
        $this->actingAs($this->guru());

        $this->putJson('/api/perangkat', [
            ...$this->identity(['jenis' => 'modul']),
            'judul' => '   ',
            'data' => ['tujuanPembelajaran' => 'Tujuan'],
        ])->assertStatus(422);

        foreach (['Topik Pertama', 'Topik Kedua'] as $judul) {
            $this->putJson('/api/perangkat', [
                ...$this->identity(['jenis' => 'modul']),
                'judul' => $judul,
                'data' => [
                    'alokasiWaktu' => '4 JP',
                    'tujuanPembelajaran' => "Tujuan {$judul}",
                    'kolomAsing' => 'dibuang',
                ],
            ])->assertStatus(201);
        }

        $items = $this->getJson($this->endpoint(['jenis' => 'modul']))->json('items');

        $this->assertCount(2, $items);
        $this->assertSame('Topik Pertama', $items[0]['judul']);
        $this->assertSame('4 JP', $items[0]['data']['alokasiWaktu']);
        $this->assertArrayNotHasKey('kolomAsing', $items[0]['data']);
    }

    public function test_edit_judul_modul_dengan_id_memperbarui_baris_lama_tanpa_duplikat(): void
    {
        $this->actingAs($this->guru());

        $firstId = $this->putJson('/api/perangkat', [
            ...$this->identity(['jenis' => 'modul']),
            'judul' => 'Bab 1: Judul Lama',
            'data' => ['alokasiWaktu' => '4 JP', 'tujuanPembelajaran' => 'Tujuan awal'],
        ])->assertStatus(201)->json('id');

        $secondId = $this->putJson('/api/perangkat', [
            ...$this->identity(['jenis' => 'modul']),
            'id' => $firstId,
            'judul' => 'Bab 1: Judul Baru',
            'data' => ['alokasiWaktu' => '6 JP', 'tujuanPembelajaran' => 'Tujuan revisi'],
        ])->assertOk()->json('id');

        $this->assertSame($firstId, $secondId);
        $this->assertSame(1, DB::table('perangkat_dokumen')->where('jenis', 'modul')->count());

        $items = $this->getJson($this->endpoint(['jenis' => 'modul']))->json('items');
        $this->assertSame('Bab 1: Judul Baru', $items[0]['judul']);
        $this->assertSame('6 JP', $items[0]['data']['alokasiWaktu']);
    }

    public function test_dokumen_hanya_bisa_dihapus_pemiliknya(): void
    {
        $owner = $this->guru('pemilik-dokumen');
        $this->actingAs($owner);

        $id = $this->putJson('/api/perangkat', [
            ...$this->identity(['jenis' => 'kktp']),
            'data' => ['items' => []],
        ])->json('id');

        $this->actingAs($this->guru('guru-lain'));

        $this->deleteJson("/api/perangkat/{$id}")->assertStatus(404);

        $this->actingAs($owner);

        $this->deleteJson("/api/perangkat/{$id}")
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertSame(0, DB::table('perangkat_dokumen')->count());
    }

    public function test_jenis_dokumen_tidak_dikenal_ditolak(): void
    {
        $this->actingAs($this->guru());

        $this->getJson($this->endpoint(['jenis' => 'silabus']))
            ->assertStatus(422);
    }
}
