<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProgramTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-program'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Program',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function item(array $overrides = []): array
    {
        return array_merge([
            'elemen' => 'Bilangan',
            'tujuanPembelajaran' => 'Peserta didik dapat menyelesaikan operasi bilangan bulat.',
            'materiPokok' => 'Operasi bilangan bulat',
            'alokasiJp' => 4,
            'semesterItem' => 'Ganjil',
            'distribusi' => [
                'Juli' => [1, 2, 2, 9],
                'Agustus' => [1],
                'Januari' => [3],
            ],
            'keterangan' => 'Asesmen formatif',
        ], $overrides);
    }

    private function prosemHeader(array $overrides = []): array
    {
        return array_merge([
            'jenis' => 'prosem',
            'tahunPelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
        ], $overrides);
    }

    public function test_program_belum_ada_mengembalikan_daftar_kosong(): void
    {
        $this->actingAs($this->guru());

        $this->getJson('/api/program?jenis=prota&tahunPelajaran=2026/2027&mapel=Matematika&kelas=VII-A')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'program' => [
                    'id' => null,
                    'jenis' => 'prota',
                    'semester' => '',
                    'mapel' => 'Matematika',
                    'kelas' => 'VII-A',
                ],
                'items' => [],
            ]);
    }

    public function test_tambah_item_prosem_membuat_program_dan_merapikan_distribusi(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/program/item', [
            ...$this->prosemHeader(),
            ...$this->item(),
        ])
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $response = $this->getJson(
            '/api/program?jenis=prosem&tahunPelajaran=2026/2027&semester=Ganjil&mapel=Matematika&kelas=VII-A',
        )->assertOk();

        $program = $response->json('program');
        $this->assertIsInt($program['id']);
        $this->assertSame('Ganjil', $program['semester']);

        $items = $response->json('items');
        $this->assertCount(1, $items);
        $this->assertSame(1, $items[0]['urutan']);
        $this->assertSame('', $items[0]['semesterItem']);
        $this->assertSame(4, $items[0]['alokasiJp']);
        // Pekan duplikat/melebihi 5 dibuang dan bulan semester Genap diabaikan.
        $this->assertSame([1, 2], $items[0]['distribusi']['Juli']);
        $this->assertSame([1], $items[0]['distribusi']['Agustus']);
        $this->assertArrayNotHasKey('Januari', $items[0]['distribusi']);
    }

    public function test_prota_menyimpan_penempatan_semester_dan_urutan(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/program/item', [
            'jenis' => 'prota',
            'tahunPelajaran' => '2026/2027',
            'semester' => '',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
            ...$this->item(['tujuanPembelajaran' => 'Tujuan pertama']),
        ])->assertStatus(201);

        $this->postJson('/api/program/item', [
            'jenis' => 'prota',
            'tahunPelajaran' => '2026/2027',
            'semester' => '',
            'mapel' => 'Matematika',
            'kelas' => 'VII-A',
            ...$this->item(['tujuanPembelajaran' => 'Tujuan kedua', 'semesterItem' => 'Genap']),
        ])->assertStatus(201);

        $items = $this->getJson(
            '/api/program?jenis=prota&tahunPelajaran=2026/2027&mapel=Matematika&kelas=VII-A',
        )->json('items');

        $this->assertCount(2, $items);
        $this->assertSame('Tujuan pertama', $items[0]['tujuanPembelajaran']);
        $this->assertSame('Ganjil', $items[0]['semesterItem']);
        $this->assertSame('Tujuan kedua', $items[1]['tujuanPembelajaran']);
        $this->assertSame('Genap', $items[1]['semesterItem']);
        $this->assertSame(2, $items[1]['urutan']);
    }

    public function test_item_hanya_bisa_diubah_pemiliknya(): void
    {
        $owner = $this->guru('pemilik');
        $this->actingAs($owner);

        $id = $this->postJson('/api/program/item', [
            ...$this->prosemHeader(),
            ...$this->item(),
        ])->json('id');

        $this->putJson("/api/program/item/{$id}", $this->item(['tujuanPembelajaran' => 'Revisi']))
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->actingAs($this->guru('guru-lain'));

        $this->putJson("/api/program/item/{$id}", $this->item(['tujuanPembelajaran' => 'Diambil alih']))
            ->assertStatus(404);

        $this->deleteJson("/api/program/item/{$id}")->assertStatus(404);
    }

    public function test_item_terakhir_dihapus_program_ikut_dibersihkan(): void
    {
        $this->actingAs($this->guru());

        $id = $this->postJson('/api/program/item', [
            ...$this->prosemHeader(),
            ...$this->item(),
        ])->json('id');

        $this->deleteJson("/api/program/item/{$id}")
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertSame(0, DB::table('program_pembelajaran')->count());
        $this->assertSame(0, DB::table('program_pembelajaran_item')->count());
    }

    public function test_tujuan_pembelajaran_wajib_diisi(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/program/item', [
            ...$this->prosemHeader(),
            ...$this->item(['tujuanPembelajaran' => '']),
        ])->assertStatus(422);
    }

    public function test_daftar_mapel_publik_tersedia_untuk_halaman_guru(): void
    {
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

        $this->actingAs($this->guru());

        $this->getJson('/api/lembaga/mapel')
            ->assertOk()
            ->assertJson([
                'ok' => true,
                'items' => [['nama' => 'Matematika', 'jjm' => 4]],
            ]);
    }
}
