<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class UploadTest extends TestCase
{
    use RefreshDatabase;

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-upload',
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Upload',
            'mapel' => 'IPA',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_upload_foto_dan_dokumen_valid_dapat_diakses_dengan_header_aman(): void
    {
        Storage::fake('local');
        $this->actingAs($this->guru());

        $png = UploadedFile::fake()->image('avatar.png', 100, 100);
        $fotoRes = $this->post('/api/uploads', [
            'kind' => 'foto',
            'file' => $png,
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $fotoUrl = (string) $fotoRes->json('url');
        $this->assertStringStartsWith('/api/uploads/foto/', $fotoUrl);

        $this->get($fotoUrl)
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $pdf = UploadedFile::fake()->create('modul.pdf', 120, 'application/pdf');
        $docRes = $this->post('/api/uploads', [
            'kind' => 'dokumen',
            'file' => $pdf,
        ], ['Accept' => 'application/json'])->assertStatus(201);

        $this->assertStringStartsWith('/api/uploads/dokumen/', (string) $docRes->json('url'));
    }

    public function test_upload_menolak_svg_dan_ekstensi_berbahaya(): void
    {
        Storage::fake('local');
        $this->actingAs($this->guru());

        $svg = UploadedFile::fake()->create('xss.svg', 10, 'image/svg+xml');
        $this->post('/api/uploads', [
            'kind' => 'foto',
            'file' => $svg,
        ], ['Accept' => 'application/json'])->assertStatus(422);

        $phpFile = UploadedFile::fake()->create('shell.php', 10, 'application/x-php');
        $this->post('/api/uploads', [
            'kind' => 'dokumen',
            'file' => $phpFile,
        ], ['Accept' => 'application/json'])->assertStatus(422);
    }
}
