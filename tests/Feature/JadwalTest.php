<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class JadwalTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create([
            'username' => 'operator-jadwal',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Operator Madrasah',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Administrator',
            'status' => 'Aktif',
        ]);
    }

    private function guru(): User
    {
        return User::create([
            'username' => 'guru-jadwal',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Guru Jadwal',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    public function test_jadwal_yang_dibuat_operator_tertaut_ke_akun_guru(): void
    {
        $guru = $this->guru();

        $this->actingAs($this->admin())
            ->postJson('/api/admin/jadwal', [
                'guruNama' => 'Guru Jadwal',
                'hari' => 'Senin',
                'jamKe' => 'Jam ke-1, Jam ke-2',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
                'keterangan' => '',
            ])
            ->assertStatus(201)
            ->assertJson(['ok' => true]);

        $this->assertSame(
            $guru->id,
            (int) DB::table('jadwal_mengajar')->value('user_id'),
        );
    }

    public function test_guru_tidak_bisa_menulis_jadwal(): void
    {
        $this->actingAs($this->guru())
            ->postJson('/api/jadwal', [
                'hari' => 'Senin',
                'jamKe' => 'Jam ke-1',
                'kelas' => 'VII-A',
                'mapel' => 'Matematika',
            ])
            ->assertStatus(403);
    }

    public function test_saving_schedule_fills_missing_mapel_and_generic_teacher_jabatan(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => 'guru-baru',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'AKMALUL AMRI, S.Pd',
            'mapel' => '-',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        $guruId = DB::table('data_guru')->insertGetId([
            'user_id' => $userId,
            'nuptk_nik' => 'guru-baru',
            'nama' => 'AKMALUL AMRI, S.Pd',
            'mapel' => '-',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $this->postJson('/api/admin/jadwal', [
            'guruNama' => 'AKMALUL AMRI, S.Pd',
            'hari' => 'Senin',
            'jamKe' => 'Jam ke-1, Jam ke-2',
            'kelas' => 'VII-A',
            'mapel' => 'PKn',
            'keterangan' => '',
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $user = DB::table('users')->where('id', $userId)->first();
        $guru = DB::table('data_guru')->where('id', $guruId)->first();

        $this->assertSame('PKn', $user->mapel);
        $this->assertSame('Guru PKn', $user->jabatan);
        $this->assertSame('PKn', $guru->mapel);
        $this->assertSame('Guru PKn', $guru->jabatan);
    }

    public function test_structural_jabatan_is_not_overwritten_when_saving_schedule(): void
    {
        $this->actingAs($this->admin());

        $userId = DB::table('users')->insertGetId([
            'username' => 'kepala-madrasah',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Kepala Madrasah, M.Pd',
            'mapel' => '-',
            'role' => 'guru',
            'jabatan' => 'Kepala Madrasah',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        DB::table('data_guru')->insert([
            'user_id' => $userId,
            'nuptk_nik' => 'kepala-madrasah',
            'nama' => 'Kepala Madrasah, M.Pd',
            'mapel' => '-',
            'jabatan' => 'Kepala Madrasah',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $this->postJson('/api/admin/jadwal', [
            'guruNama' => 'Kepala Madrasah, M.Pd',
            'hari' => 'Selasa',
            'jamKe' => 'Jam ke-1',
            'kelas' => 'VII-A',
            'mapel' => 'PKn',
            'keterangan' => '',
        ])->assertStatus(201)->assertJson(['ok' => true]);

        $user = DB::table('users')->where('id', $userId)->first();
        $guru = DB::table('data_guru')->where('user_id', $userId)->first();

        $this->assertSame('PKn', $user->mapel);
        $this->assertSame('Kepala Madrasah', $user->jabatan);
        $this->assertSame('PKn', $guru->mapel);
        $this->assertSame('Kepala Madrasah', $guru->jabatan);
    }

    public function test_backfill_migration_fills_missing_mapel_and_generic_jabatan_from_existing_schedules(): void
    {
        $genericUserId = DB::table('users')->insertGetId([
            'username' => 'guru-lama',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'AKMALUL AMRI, S.Pd',
            'mapel' => '-',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        DB::table('data_guru')->insert([
            'user_id' => $genericUserId,
            'nuptk_nik' => 'guru-lama',
            'nama' => 'AKMALUL AMRI, S.Pd',
            'mapel' => '-',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        $waliUserId = DB::table('users')->insertGetId([
            'username' => 'wali-lama',
            'password_hash' => bcrypt('secret123'),
            'nama' => 'Wali Kelas, S.Pd',
            'mapel' => '',
            'role' => 'wali_kelas',
            'jabatan' => 'Wali Kelas',
            'status' => 'Aktif',
            'created_at' => now(),
        ]);

        DB::table('data_guru')->insert([
            'user_id' => $waliUserId,
            'nuptk_nik' => 'wali-lama',
            'nama' => 'Wali Kelas, S.Pd',
            'mapel' => '',
            'jabatan' => 'Wali Kelas',
            'status' => 'Aktif',
            'password_enc' => '',
        ]);

        DB::table('jadwal_mengajar')->insert([
            [
                'user_id' => $genericUserId,
                'guru_nama' => 'AKMALUL AMRI, S.Pd',
                'hari' => 'Senin',
                'jam_ke' => 'Jam ke-1, Jam ke-2',
                'kelas' => 'VII-A',
                'mapel' => 'PKn',
                'keterangan' => '',
                'created_at' => now(),
            ],
            [
                'user_id' => $waliUserId,
                'guru_nama' => 'Wali Kelas, S.Pd',
                'hari' => 'Rabu',
                'jam_ke' => 'Jam ke-3',
                'kelas' => 'VIII-A',
                'mapel' => 'IPS',
                'keterangan' => '',
                'created_at' => now(),
            ],
        ]);

        $migration = require database_path('migrations/2026_12_18_000001_sync_guru_profile_from_jadwal.php');
        $migration->up();

        $user = DB::table('users')->where('id', $genericUserId)->first();
        $guru = DB::table('data_guru')->where('user_id', $genericUserId)->first();
        $this->assertSame('PKn', $user->mapel);
        $this->assertSame('Guru PKn', $user->jabatan);
        $this->assertSame('PKn', $guru->mapel);
        $this->assertSame('Guru PKn', $guru->jabatan);

        $waliUser = DB::table('users')->where('id', $waliUserId)->first();
        $waliGuru = DB::table('data_guru')->where('user_id', $waliUserId)->first();
        $this->assertSame('IPS', $waliUser->mapel);
        $this->assertSame('Wali Kelas', $waliUser->jabatan);
        $this->assertSame('IPS', $waliGuru->mapel);
        $this->assertSame('Wali Kelas', $waliGuru->jabatan);
    }
}
