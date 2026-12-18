<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->seedUsers();
        $this->seedSiswa();
        $this->seedJadwal();
        $this->seedDaftarGuru();
        $this->seedProfil();
        $this->seedMapel();
        $this->seedKelas();
    }

    private function seedUsers(): void
    {
        if (DB::table('users')->count() > 0) {
            return;
        }

        $now = now();
        DB::table('users')->insert([
            [
                'username' => (string) config('madrasah.seed_admin_username', 'admin'),
                'password_hash' => Hash::make((string) config('madrasah.seed_admin_password', 'admin123')),
                'nama' => 'Operator Madrasah',
                'mapel' => 'Semua Mapel',
                'role' => 'admin',
                'jabatan' => 'Admin / Tim Supervisi',
                'status' => 'Aktif',
                'created_at' => $now,
            ],
        ]);
    }

    private function seedSiswa(): void
    {
        if (DB::table('siswa')->count() > 4) {
            return;
        }

        DB::table('siswa')->delete();
        $now = now();
        $rows = [
            ['VII-A', '2026001', 'Ahmad Fauzi', 'L'],
            ['VII-A', '2026002', 'Aisyah Putri', 'P'],
            ['VII-A', '2026003', 'Budi Pratama', 'L'],
            ['VII-A', '2026004', 'Citra Lestari', 'P'],
            ['VII-A', '2026005', 'Muhammad Rizky', 'L'],
            ['VII-A', '2026006', 'Siti Aminah', 'P'],
            ['VII-B', '2026007', 'Dina Rahmawati', 'P'],
            ['VII-B', '2026008', 'Fajar Nugroho', 'L'],
            ['VII-B', '2026009', 'Nabila Zahra', 'P'],
            ['VII-B', '2026010', 'Rafi Akbar', 'L'],
        ];

        DB::table('siswa')->insert(array_map(fn (array $row) => [
            'kelas' => $row[0],
            'nis' => $row[1],
            'nama' => $row[2],
            'jk' => $row[3],
            'created_at' => $now,
        ], $rows));
    }

    private function seedJadwal(): void
    {
        if (DB::table('jadwal_mengajar')->count() > 0) {
            return;
        }

        /*
         * Jadwal contoh hanya dibuat bila sudah ada guru yang terdaftar.
         * Pada instalasi baru, admin menambahkan jadwal lewat panel.
         */
        if (DB::table('data_guru')->count() === 0) {
            return;
        }
    }

    private function seedDaftarGuru(): void
    {
        if (DB::table('data_guru')->count() > 0) {
            return;
        }

        $users = DB::table('users')->where('role', '!=', 'admin')->get();
        $now = now();

        foreach ($users as $user) {
            DB::table('data_guru')->insert([
                'user_id' => $user->id,
                'nuptk_nik' => $user->username,
                'nip' => '-',
                'nama' => $user->nama,
                'mapel' => $user->mapel ?: '-',
                'jabatan' => $user->jabatan,
                'status' => $user->status,
                'password_enc' => '',
                'created_at' => $now,
            ]);
        }
    }

    private function seedProfil(): void
    {
        if (DB::table('lembaga_profil')->count() > 0) {
            return;
        }

        DB::table('lembaga_profil')->insert([
            'id' => 1,
            'nama_madrasah' => 'MTs NW Pendem',
            'nsm' => '',
            'npsn' => '',
            'alamat' => 'Pendem, Lombok Tengah, Nusa Tenggara Barat',
            'telepon' => '',
            'email' => '',
            'kepala_madrasah' => '',
            'nip_kepala' => '',
            'tahun_pelajaran_aktif' => '2026/2027',
            'semester_aktif' => 'Ganjil',
            'updated_at' => now(),
        ]);
    }

    private function seedMapel(): void
    {
        if (DB::table('lembaga_mapel')->count() > 0) {
            return;
        }

        $now = now();
        foreach (\App\Support\Api::MAPEL_OPTIONS as $index => $nama) {
            DB::table('lembaga_mapel')->insert([
                'kode' => 'MP'.($index + 1),
                'nama' => $nama,
                'induk' => '',
                'kelompok' => 'Umum',
                'jurusan' => 'UMUM',
                'kurikulum' => 'Kurikulum Merdeka',
                'mapel_pilihan' => 0,
                'jjm' => 2,
                'urutan' => $index + 1,
                'kkm' => 75,
                'created_at' => $now,
            ]);
        }
    }

    private function seedKelas(): void
    {
        if (DB::table('lembaga_kelas')->count() > 0) {
            return;
        }

        $now = now();
        foreach (\App\Support\Api::KELAS_OPTIONS as $nama) {
            $tingkat = str_starts_with($nama, 'IX') ? 'IX' : (str_starts_with($nama, 'VIII') ? 'VIII' : 'VII');

            DB::table('lembaga_kelas')->insert([
                'tingkat' => $tingkat,
                'nama' => $nama,
                'nama_alias' => '',
                'wali_kelas' => '',
                'kapasitas' => 32,
                'created_at' => $now,
            ]);
        }
    }
}
