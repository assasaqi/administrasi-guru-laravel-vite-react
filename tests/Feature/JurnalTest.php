<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class JurnalTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-jurnal'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Jurnal',
            'mapel' => 'Bahasa Indonesia',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(string $tujuan = 'Menulis teks deskripsi', string $tautan = ''): array
    {
        return [
            'tanggal' => '2026-08-12',
            'mapel' => 'Bahasa Indonesia',
            'kelas' => 'VII-A',
            'jamKe' => ['Jam ke-1', 'Jam ke-2'],
            'tujuanPembelajaran' => $tujuan,
            'bahanAjar' => ['Buku Teks Utama Kemenag'],
            'lkpd' => 'LKPD 1',
            'tautan' => $tautan,
            'totalSiswa' => 30,
            'siswaHadir' => 28,
            'daftarTidakHadir' => 'Ahmad (S), Budi (I)',
            'statusKeterlaksanaan' => 'Terlaksana Penuh',
            'catatanKhusus' => '',
        ];
    }

    public function test_jurnal_crud_dan_paginasi_berjalan_benar(): void
    {
        $owner = $this->guru('jurnal-owner');
        $this->actingAs($owner);

        $this->postJson('/api/jurnal', $this->payload('Pertemuan 1', 'https://example.com/materi-1'))
            ->assertStatus(201);
        $this->postJson('/api/jurnal', $this->payload('Pertemuan 2'))
            ->assertStatus(201);
        $this->postJson('/api/jurnal', $this->payload('Pertemuan 3'))
            ->assertStatus(201);

        $page1 = $this->getJson('/api/jurnal?page=1&perPage=2')
            ->assertOk()
            ->assertJsonPath('total', 3)
            ->assertJsonPath('page', 1)
            ->assertJsonPath('perPage', 2);
        $this->assertCount(2, $page1->json('items'));

        $page2 = $this->getJson('/api/jurnal?page=2&perPage=2')
            ->assertOk()
            ->assertJsonPath('total', 3);
        $this->assertCount(1, $page2->json('items'));

        $firstId = $page1->json('items.0.id');
        $this->putJson("/api/jurnal/{$firstId}", $this->payload('Pertemuan Diperbarui'))
            ->assertOk();

        $this->actingAs($this->guru('jurnal-other'))
            ->deleteJson("/api/jurnal/{$firstId}")
            ->assertStatus(404);

        $this->actingAs($owner)
            ->deleteJson("/api/jurnal/{$firstId}")
            ->assertOk();
    }

    public function test_jurnal_update_tanpa_perubahan_tetap_berhasil(): void
    {
        $owner = $this->guru('jurnal-tetap');
        $this->actingAs($owner);

        $id = $this->postJson('/api/jurnal', $this->payload('Pertemuan Tetap'))
            ->assertStatus(201)
            ->json('id');

        // Simpan ulang dengan isi yang sama persis (MySQL: 0 baris berubah).
        $this->putJson("/api/jurnal/{$id}", $this->payload('Pertemuan Tetap'))
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->putJson('/api/jurnal/999999', $this->payload('Pertemuan Tetap'))
            ->assertStatus(404);
    }

    public function test_jurnal_menolak_tautan_skema_berbahaya(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/jurnal', $this->payload('Uji XSS', 'javascript:alert(1)'))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['tautan']);
    }

    public function test_jurnal_merapikan_simbol_tidak_standar_pada_isi_jurnal(): void
    {
        $owner = $this->guru('jurnal-simbol');
        $this->actingAs($owner);

        $payload = $this->payload(
            '[Bab 1 · Pertemuan 2] Peserta didik mampu menjelaskan teks — dengan baik.'
        );
        $payload['lkpd'] = 'LKPD Bab 1–3';
        $payload['catatanKhusus'] = 'Materi 23 Nov–5 Des · selesai.';

        $id = $this->postJson('/api/jurnal', $payload)
            ->assertStatus(201)
            ->json('id');

        $row = \Illuminate\Support\Facades\DB::table('jurnal_kbm')->find($id);

        $this->assertSame(
            'Bab 1, Pertemuan 2: Peserta didik mampu menjelaskan teks - dengan baik.',
            $row->tujuan_pembelajaran
        );
        $this->assertSame('LKPD Bab 1-3', $row->lkpd);
        $this->assertSame('Materi 23 Nov-5 Des - selesai.', $row->catatan_khusus);

        // Update juga dibersihkan dengan aturan yang sama.
        $payload['tujuanPembelajaran'] = '[Evaluasi Semester Ganjil] Pembahasan soal ASAS Gasal.';
        $this->putJson("/api/jurnal/{$id}", $payload)->assertOk();

        $row = \Illuminate\Support\Facades\DB::table('jurnal_kbm')->find($id);
        $this->assertSame(
            'Evaluasi Semester Ganjil: Pembahasan soal ASAS Gasal.',
            $row->tujuan_pembelajaran
        );
    }
}
