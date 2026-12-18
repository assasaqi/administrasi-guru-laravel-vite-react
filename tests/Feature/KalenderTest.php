<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class KalenderTest extends TestCase
{
    use RefreshDatabase;

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-kalender',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Kalender',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function admin(): User
    {
        return User::create([
            'username' => 'admin-kalender',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Admin Kalender',
            'mapel' => '-',
            'role' => 'admin',
            'jabatan' => 'Administrator',
            'status' => 'Aktif',
        ]);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'tanggalMulai' => '2026-07-06',
            'tanggalSelesai' => '2026-07-11',
            'judul' => 'MPLS',
            'kategori' => 'Kegiatan Madrasah',
            'keterangan' => '',
        ], $overrides);
    }

    public function test_guru_bisa_menambah_agenda_pribadi(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/kalender', $this->payload())
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->getJson('/api/kalender')
            ->assertOk()
            ->assertJsonPath('items.0.bisaEdit', true)
            ->assertJsonPath('items.0.judul', 'MPLS');
    }

    public function test_agenda_admin_terlihat_guru_tetapi_tidak_bisa_diedit(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->postJson('/api/kalender', $this->payload())->assertStatus(201);

        $this->actingAs($this->guru())
            ->getJson('/api/kalender')
            ->assertOk()
            ->assertJsonPath('items.0.bisaEdit', false);

        $this->actingAs($admin)
            ->getJson('/api/kalender')
            ->assertOk()
            ->assertJsonPath('items.0.bisaEdit', true);
    }

    public function test_guru_tidak_bisa_mengubah_atau_menghapus_agenda_admin(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->postJson('/api/kalender', $this->payload())->assertStatus(201);
        $id = $this->getJson('/api/kalender')->json('items.0.id');

        $this->actingAs($this->guru());

        $this->putJson("/api/kalender/{$id}", $this->payload(['judul' => 'Diubah Guru']))
            ->assertStatus(403);
        $this->deleteJson("/api/kalender/{$id}")->assertStatus(403);
    }

    public function test_guru_bisa_mengubah_dan_menghapus_agenda_miliknya(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/kalender', $this->payload())->assertStatus(201);
        $id = $this->getJson('/api/kalender')->json('items.0.id');

        $this->putJson("/api/kalender/{$id}", $this->payload(['judul' => 'MPLS Diperbarui']))
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->deleteJson("/api/kalender/{$id}")->assertOk()->assertJson(['ok' => true]);

        $this->deleteJson("/api/kalender/{$id}")->assertStatus(404);
    }

    public function test_validasi_tanggal_dan_judul_agenda(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/kalender', $this->payload(['tanggalMulai' => '2026-7-6']))
            ->assertStatus(422);

        $this->postJson('/api/kalender', $this->payload([
            'tanggalMulai' => '2026-07-11',
            'tanggalSelesai' => '2026-07-06',
        ]))->assertStatus(422);

        $this->postJson('/api/kalender', $this->payload(['judul' => str_repeat('a', 201)]))
            ->assertStatus(422);
    }
}
