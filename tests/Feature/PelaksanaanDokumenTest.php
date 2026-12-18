<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PelaksanaanDokumenTest extends TestCase
{
    use RefreshDatabase;

    private function guru(string $username = 'guru-pelaksanaan'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Pelaksanaan',
            'mapel' => 'Al-Qur\'an Hadis',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_bahan_ajar_menyimpan_isi_terstruktur_dan_merapikan_data(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/bahan-ajar', [
            'kelas' => 'VII-A',
            'judul' => '  Hukum Bacaan Mad  ',
            'jenis' => 'Bahan Cetak',
            'tautan' => '',
            'keterangan' => 'Bab 3',
            'data' => [
                'alokasi' => '  2 x 40 menit ',
                'tujuan' => '  Menjelaskan hukum bacaan mad.  ',
                'uraian' => 'Mad thabi\'i dan mad far\'i.',
                'rangkuman' => 'Mad dibaca panjang.',
                'sumber' => 'Buku siswa halaman 40',
                'kolomAsing' => 'dibuang',
            ],
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $items = $this->getJson('/api/bahan-ajar')->assertOk()->json('items');

        $this->assertCount(1, $items);
        $this->assertSame('Hukum Bacaan Mad', $items[0]['judul']);
        $this->assertSame('2 x 40 menit', $items[0]['data']['alokasi']);
        $this->assertSame('Menjelaskan hukum bacaan mad.', $items[0]['data']['tujuan']);
        $this->assertArrayNotHasKey('kolomAsing', $items[0]['data']);
    }

    public function test_lkpd_menyimpan_isi_terstruktur_dan_merapikan_data(): void
    {
        $this->actingAs($this->guru());

        $this->postJson('/api/lkpd', [
            'kelas' => 'VIII-B',
            'judul' => '  Praktik Tajwid  ',
            'jenis' => 'Praktik',
            'tautan' => '',
            'deskripsi' => 'Kerjakan berpasangan.',
            'data' => [
                'alokasi' => ' 1 x 40 menit ',
                'tujuan' => 'Menerapkan hukum mad.',
                'alatBahan' => 'Mushaf Al-Qur\'an',
                'langkahKerja' => '1. Baca ayat.\n2. Tandai mad.',
                'pertanyaan' => 'Sebutkan contoh mad thabi\'i.',
                'kesimpulan' => 'Mad thabi\'i dibaca 2 harakat.',
                'kolomAsing' => 'dibuang',
            ],
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $items = $this->getJson('/api/lkpd')->assertOk()->json('items');

        $this->assertCount(1, $items);
        $this->assertSame('Praktik Tajwid', $items[0]['judul']);
        $this->assertSame('1 x 40 menit', $items[0]['data']['alokasi']);
        $this->assertSame('Mushaf Al-Qur\'an', $items[0]['data']['alatBahan']);
        $this->assertArrayNotHasKey('kolomAsing', $items[0]['data']);
    }

    public function test_guru_lain_tidak_bisa_mengubah_bahan_ajar_milik_guru_pemilik(): void
    {
        $owner = $this->guru('pemilik-bahan');

        $this->actingAs($owner)->postJson('/api/bahan-ajar', [
            'kelas' => 'VII-A',
            'judul' => 'Materi Pemilik',
            'jenis' => 'Bahan Cetak',
        ])->assertStatus(201);

        $bahanId = $this->getJson('/api/bahan-ajar')->json('items.0.id');

        $this->actingAs($this->guru('guru-lain'))->putJson("/api/bahan-ajar/{$bahanId}", [
            'kelas' => 'VII-A',
            'judul' => 'Diubah Guru Lain',
            'jenis' => 'Bahan Cetak',
        ])->assertStatus(404);
    }

    public function test_tautan_skema_berbahaya_ditolak_di_bahan_ajar_lkpd_dan_penilaian(): void
    {
        $this->actingAs($this->guru('guru-xss'));

        $this->postJson('/api/bahan-ajar', [
            'kelas' => 'VII-A',
            'judul' => 'Materi Uji',
            'jenis' => 'Bahan Cetak',
            'tautan' => 'javascript:alert(1)',
        ])->assertStatus(422)->assertJsonValidationErrors(['tautan']);

        $this->postJson('/api/lkpd', [
            'kelas' => 'VII-A',
            'judul' => 'LKPD Uji',
            'jenis' => 'Praktik',
            'tautan' => 'data:text/html,<script>alert(1)</script>',
        ])->assertStatus(422)->assertJsonValidationErrors(['tautan']);

        $this->postJson('/api/penilaian', [
            'jenis' => 'Kisi-Kisi Soal',
            'kelas' => 'VII-A',
            'tautan' => 'vbscript:msgbox(1)',
        ])->assertStatus(422)->assertJsonValidationErrors(['tautan']);
    }
}
