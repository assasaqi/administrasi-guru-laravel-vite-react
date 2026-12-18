<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DaftarGuruTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create([
            'username' => 'operator-guru',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Operator Madrasah',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Admin / Operator',
            'status' => 'Aktif',
        ]);
    }

    public function test_edit_daftar_guru_menyinkronkan_mapel_dan_jabatan_ke_akun(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => 'guru-lama',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Lama',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        $guruId = DB::table('data_guru')->insertGetId([
            'user_id' => $userId,
            'nuptk_nik' => 'guru-lama',
            'nama' => 'Guru Lama',
            'mapel' => 'Matematika',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $this->putJson("/api/admin/daftar-guru/{$guruId}", [
            'nuptkNik' => 'guru-lama',
            'nama' => 'Guru Lama',
            'mapel' => 'IPA',
            'jabatan' => 'Wakil Kepala Madrasah',
            'status' => 'Aktif',
        ])->assertOk()->assertJson(['ok' => true]);

        $user = DB::table('users')->where('id', $userId)->first();
        $guru = DB::table('data_guru')->where('id', $guruId)->first();

        $this->assertSame('IPA', $user->mapel);
        $this->assertSame('Wakil Kepala Madrasah', $user->jabatan);
        $this->assertSame('IPA', $guru->mapel);
        $this->assertSame('Wakil Kepala Madrasah', $guru->jabatan);
    }

    public function test_edit_daftar_guru_tanpa_mapel_tidak_menghapus_data_lama(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => 'guru-tetap',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Tetap',
            'mapel' => 'Fiqih',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        $guruId = DB::table('data_guru')->insertGetId([
            'user_id' => $userId,
            'nuptk_nik' => 'guru-tetap',
            'nama' => 'Guru Tetap',
            'mapel' => 'Fiqih',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $this->putJson("/api/admin/daftar-guru/{$guruId}", [
            'nuptkNik' => 'guru-tetap',
            'nama' => 'Guru Tetap',
            'mapel' => '',
            'jabatan' => '',
        ])->assertOk();

        $user = DB::table('users')->where('id', $userId)->first();
        $this->assertSame('Fiqih', $user->mapel);
        $this->assertSame('Guru Mata Pelajaran', $user->jabatan);
    }

    public function test_edit_akun_guru_turut_menyinkronkan_daftar_guru(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => 'guru-akun',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Akun',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Wakil Kepala Madrasah',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        $guruId = DB::table('data_guru')->insertGetId([
            'user_id' => $userId,
            'nuptk_nik' => 'guru-akun',
            'nama' => 'Guru Akun',
            'mapel' => 'Matematika',
            'jabatan' => 'Wakil Kepala Madrasah',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $this->putJson("/api/admin/guru/{$userId}", [
            'username' => 'guru-akun',
            'nama' => 'Guru Akun',
            'mapel' => 'Bahasa Arab',
            'role' => 'guru',
            'status' => 'Aktif',
        ])->assertOk()->assertJson(['ok' => true]);

        $guru = DB::table('data_guru')->where('id', $guruId)->first();

        $this->assertSame('Bahasa Arab', $guru->mapel);
        $this->assertSame('guru-akun', $guru->nuptk_nik);
        // Jabatan manual di Daftar Guru tidak boleh ter-reset saat edit akun.
        $this->assertSame('Wakil Kepala Madrasah', $guru->jabatan);
    }

    public function test_admin_dapat_reset_password_guru_dan_guru_dapat_login_dengan_password_baru(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => '99887766',
            'password_hash' => bcrypt('lama1234'),
            'nama' => 'Guru Reset',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        $guruId = DB::table('data_guru')->insertGetId([
            'user_id' => $userId,
            'nuptk_nik' => '99887766',
            'nama' => 'Guru Reset',
            'mapel' => 'Matematika',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $res = $this->postJson("/api/admin/daftar-guru/{$guruId}/reset-password")
            ->assertOk()
            ->assertJson(['ok' => true, 'username' => '99887766']);

        $newPassword = $res->json('generatedPassword');
        $this->assertNotEmpty($newPassword);
        $this->assertSame('', (string) DB::table('data_guru')->where('id', $guruId)->value('password_enc'));

        // Endpoint intip password terenkripsi lama sudah dipensiunkan (404)
        $this->getJson("/api/admin/daftar-guru/{$guruId}/password")->assertStatus(404);

        $this->postJson('/api/auth/login', [
            'username' => '99887766',
            'password' => $newPassword,
        ])->assertOk()->assertJsonPath('user.username', '99887766');
    }
}
