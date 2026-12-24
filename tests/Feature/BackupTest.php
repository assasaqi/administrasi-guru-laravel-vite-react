<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use ZipArchive;

class BackupTest extends TestCase
{
    use DatabaseMigrations;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function admin(string $username = 'admin-backup'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Operator Backup',
            'mapel' => 'Semua Mapel',
            'role' => 'admin',
            'jabatan' => 'Administrator',
            'status' => 'Aktif',
        ]);
    }

    private function guru(string $username = 'guru-backup'): User
    {
        return User::create([
            'username' => $username,
            'password_hash' => Hash::make('secret123'),
            'nama' => 'Guru Backup',
            'mapel' => 'Matematika',
            'role' => 'guru',
            'jabatan' => 'Guru Mata Pelajaran',
            'status' => 'Aktif',
        ]);
    }

    private function siswa(string $nama, string $nis): int
    {
        return (int) DB::table('siswa')->insertGetId([
            'kelas' => '7A',
            'nis' => $nis,
            'nama' => $nama,
            'created_at' => now(),
        ]);
    }

    private function program(int $userId, string $jenis, string $semester, string $kelas): int
    {
        return (int) DB::table('program_pembelajaran')->insertGetId([
            'user_id' => $userId,
            'nama_guru' => 'Guru Backup',
            'jenis' => $jenis,
            'tahun_pelajaran' => '2026/2027',
            'semester' => $semester,
            'mapel' => 'Matematika',
            'kelas' => $kelas,
            'created_at' => now(),
        ]);
    }

    private function jurnal(int $userId, string $namaGuru, string $tanggal): int
    {
        return (int) DB::table('jurnal_kbm')->insertGetId([
            'user_id' => $userId,
            'username' => 'guru-backup',
            'nama_guru' => $namaGuru,
            'tanggal' => $tanggal,
            'mapel' => 'Matematika',
            'kelas' => '7A',
            'jam_ke' => '1-2',
            'tujuan_pembelajaran' => 'Tujuan',
            'bahan_ajar' => 'Bahan',
            'lkpd' => 'LKPD',
            'tautan' => '',
            'total_siswa' => 1,
            'siswa_hadir' => 1,
            'siswa_tidak_hadir' => 0,
            'daftar_tidak_hadir' => '-',
            'status_keterlaksanaan' => 'Terlaksana',
            'catatan_khusus' => '-',
            'created_at' => now(),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function readManifest(string $filename): array
    {
        $zip = new ZipArchive();
        $this->assertTrue($zip->open(Storage::disk('local')->path('backups/'.$filename)));
        $manifest = json_decode((string) $zip->getFromName('manifest.json'), true);
        $zip->close();

        return is_array($manifest) ? $manifest : [];
    }

    public function test_hanya_admin_yang_dapat_mengakses_backup(): void
    {
        $this->actingAs($this->guru());

        $this->getJson('/api/admin/backup')->assertForbidden();
        $this->postJson('/api/admin/backup', ['scope' => 'admin'])->assertForbidden();
        $this->postJson('/api/admin/backup/restore', ['filename' => 'x.zip'])->assertForbidden();
        $this->postJson('/api/admin/backup/restore-chunked', [
            'uploadId' => str_repeat('a', 32),
            'totalChunks' => 1,
            'filename' => 'x.zip',
        ])->assertForbidden();
    }

    public function test_admin_melihat_daftar_backup_kosong(): void
    {
        $this->actingAs($this->admin())
            ->getJson('/api/admin/backup')
            ->assertOk()
            ->assertJson(['ok' => true, 'items' => []]);
    }

    public function test_admin_membuat_mengunduh_dan_menghapus_backup_database(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);

        $res = $this->postJson('/api/admin/backup', ['scope' => 'admin'])
            ->assertStatus(201)
            ->assertJson(['ok' => true, 'message' => 'Backup DB Admin berhasil dibuat.']);

        $name = (string) $res->json('item.name');
        $this->assertMatchesRegularExpression('/^SAPGBackup_Admin_\d{8}_\d{6}_[a-f0-9]{8}\.zip$/', $name);
        Storage::disk('local')->assertExists('backups/'.$name);

        $list = $this->getJson('/api/admin/backup')->assertOk()->json('items');
        $this->assertCount(1, $list);
        $this->assertSame($name, $list[0]['name']);
        $this->assertSame('admin', $list[0]['type']);
        $this->assertGreaterThan(0, $list[0]['size']);

        $download = $this->get('/api/admin/backup/'.$name.'/download');
        $download->assertOk();
        $this->assertStringContainsString($name, (string) $download->headers->get('content-disposition'));

        $this->deleteJson('/api/admin/backup/'.$name)
            ->assertOk()
            ->assertJson(['ok' => true, 'message' => 'File backup berhasil dihapus.']);
        Storage::disk('local')->assertMissing('backups/'.$name);
        $this->assertSame([], $this->getJson('/api/admin/backup')->json('items'));
    }

    public function test_backup_admin_hanya_berisi_data_admin_dan_tidak_menimpa_data_guru(): void
    {
        $admin = $this->admin();
        $guru = $this->guru('guru-sebelum');
        $this->actingAs($admin);

        $this->siswa('Siti Awal', '1001');
        $kalenderId = (int) DB::table('kalender_pendidikan')->insertGetId([
            'user_id' => $admin->id,
            'tanggal_mulai' => '2026-07-01',
            'tanggal_selesai' => '2026-07-01',
            'judul' => 'Awal Tahun Ajaran',
            'kategori' => 'Kegiatan',
            'keterangan' => '',
            'created_at' => now(),
        ]);
        $programId = $this->program($guru->id, 'prota', '', '7A');
        DB::table('program_pembelajaran_item')->insert([
            'program_id' => $programId,
            'urutan' => 1,
            'elemen' => 'Bilangan',
            'tujuan_pembelajaran' => 'Tujuan awal',
            'created_at' => now(),
        ]);
        $jurnalId = $this->jurnal($guru->id, 'Guru Sebelum', '2026-07-15');

        $create = $this->postJson('/api/admin/backup', ['scope' => 'admin'])->assertStatus(201);
        $name = (string) $create->json('item.name');

        $manifest = $this->readManifest($name);
        $this->assertSame('admin', $manifest['scope']);
        foreach (['users', 'data_guru', 'siswa', 'siswa_riwayat', 'lembaga_profil', 'lembaga_kelas', 'lembaga_mapel', 'jam_belajar', 'kalender_pendidikan', 'jadwal_mengajar', 'checklist_supervisi'] as $table) {
            $this->assertContains($table, $manifest['tableNames']);
        }
        foreach (['rpe_pengaturan', 'rincian_pekan_efektif', 'program_pembelajaran', 'program_pembelajaran_item', 'perangkat_dokumen', 'perencanaan_pembelajaran', 'jurnal_kbm', 'presensi_siswa', 'detail_presensi_siswa', 'bahan_ajar', 'lkpd_guru', 'penilaian_asesmen', 'penilaian_nilai', 'penilaian_nilai_item', 'catatan_wali_kelas'] as $table) {
            $this->assertNotContains($table, $manifest['tableNames']);
        }

        // Perubahan setelah backup: data admin.
        $this->guru('guru-sesudah');
        $this->siswa('Siswa Sesudah', '1002');
        DB::table('siswa')->where('nis', '1001')->update(['nama' => 'Siti Diubah']);
        DB::table('kalender_pendidikan')->where('id', $kalenderId)->update(['judul' => 'Diubah']);
        // Perubahan setelah backup: data akun guru.
        $programBaru = $this->program($guru->id, 'prosem', 'Ganjil', '7A');
        DB::table('program_pembelajaran_item')
            ->where('program_id', $programId)
            ->update(['tujuan_pembelajaran' => 'Tujuan diubah']);
        $this->jurnal($guru->id, 'Guru Sesudah', '2026-07-16');

        $restore = $this->postJson('/api/admin/backup/restore', ['filename' => $name])
            ->assertOk()
            ->assertJson(['ok' => true, 'result' => ['scope' => 'admin', 'restoredUploads' => 0]]);
        $this->assertStringStartsWith('Restore data admin berhasil.', (string) $restore->json('message'));
        $this->assertStringStartsWith('SAPGBackup_Auto_', (string) $restore->json('result.safetyBackup'));

        // Data admin kembali ke kondisi saat backup.
        $this->assertDatabaseHas('users', ['username' => 'admin-backup']);
        $this->assertDatabaseHas('users', ['username' => 'guru-sebelum']);
        $this->assertDatabaseMissing('users', ['username' => 'guru-sesudah']);
        $this->assertDatabaseHas('siswa', ['nis' => '1001', 'nama' => 'Siti Awal']);
        $this->assertDatabaseMissing('siswa', ['nis' => '1002']);
        $this->assertDatabaseHas('kalender_pendidikan', ['id' => $kalenderId, 'judul' => 'Awal Tahun Ajaran']);

        // Data akun guru tidak ikut tertimpa.
        $this->assertDatabaseHas('program_pembelajaran', ['id' => $programBaru, 'jenis' => 'prosem']);
        $this->assertDatabaseHas('program_pembelajaran_item', ['program_id' => $programId, 'tujuan_pembelajaran' => 'Tujuan diubah']);
        $this->assertDatabaseHas('jurnal_kbm', ['id' => $jurnalId, 'tanggal' => '2026-07-15']);
        $this->assertSame(2, DB::table('jurnal_kbm')->count());
    }

    public function test_backup_guru_berisi_data_akun_guru_dan_restore_tidak_menimpa_data_admin(): void
    {
        $admin = $this->admin();
        $guru = $this->guru();
        $siswaId = $this->siswa('Siti Awal', '1001');
        $this->actingAs($admin);

        Storage::disk('local')->put('uploads/foto/foto-siswa.png', 'foto-v1');
        Storage::disk('local')->put('uploads/dokumen/u1-modul.pdf', 'doc-v1');
        Storage::disk('local')->put('uploads/dokumen/u2-bahan.pdf', 'bahan-v1');

        $programId = $this->program($guru->id, 'prota', '', '7A');
        DB::table('program_pembelajaran_item')->insert([
            'program_id' => $programId,
            'urutan' => 1,
            'elemen' => 'Bilangan',
            'tujuan_pembelajaran' => 'Tujuan awal',
            'created_at' => now(),
        ]);
        $jurnalId = $this->jurnal($guru->id, 'Guru Backup', '2026-07-15');
        $nilaiId = (int) DB::table('penilaian_nilai')->insertGetId([
            'user_id' => $guru->id,
            'nama_guru' => 'Guru Backup',
            'tahun_pelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => '7A',
            'judul' => 'Penilaian Awal',
            'created_at' => now(),
        ]);
        DB::table('penilaian_nilai_item')->insert([
            'penilaian_id' => $nilaiId,
            'siswa_id' => $siswaId,
            'nis' => '1001',
            'nama_siswa' => 'Siti Awal',
            'nilai' => 85,
        ]);
        $perangkatId = (int) DB::table('perangkat_dokumen')->insertGetId([
            'user_id' => $guru->id,
            'nama_guru' => 'Guru Backup',
            'jenis' => 'atp',
            'tahun_pelajaran' => '2026/2027',
            'semester' => 'Ganjil',
            'mapel' => 'Matematika',
            'kelas' => '7A',
            'judul' => '',
            'data' => '{}',
            'created_at' => now(),
        ]);

        $create = $this->postJson('/api/admin/backup', ['scope' => 'guru'])
            ->assertStatus(201)
            ->assertJson([
                'ok' => true,
                'message' => 'Backup DB Guru berhasil dibuat.',
            ]);
        $name = (string) $create->json('item.name');
        $this->assertStringStartsWith('SAPGBackup_Guru_', $name);

        $zipPath = Storage::disk('local')->path('backups/'.$name);
        $zip = new ZipArchive();
        $this->assertTrue($zip->open($zipPath));
        $this->assertFalse($zip->locateName('uploads/foto/foto-siswa.png'));
        $this->assertNotFalse($zip->locateName('uploads/dokumen/u1-modul.pdf'));
        $this->assertNotFalse($zip->locateName('uploads/dokumen/u2-bahan.pdf'));
        $zip->close();

        $manifest = $this->readManifest($name);
        $this->assertSame('guru', $manifest['scope']);
        $this->assertSame(2, $manifest['files']);
        foreach (['rpe_pengaturan', 'rincian_pekan_efektif', 'program_pembelajaran', 'program_pembelajaran_item', 'perangkat_dokumen', 'perencanaan_pembelajaran', 'jurnal_kbm', 'presensi_siswa', 'detail_presensi_siswa', 'bahan_ajar', 'lkpd_guru', 'penilaian_asesmen', 'penilaian_nilai', 'penilaian_nilai_item', 'catatan_wali_kelas'] as $table) {
            $this->assertContains($table, $manifest['tableNames']);
        }
        foreach (['users', 'data_guru', 'siswa', 'siswa_riwayat', 'lembaga_profil', 'lembaga_kelas', 'lembaga_mapel', 'jam_belajar', 'kalender_pendidikan', 'jadwal_mengajar', 'checklist_supervisi'] as $table) {
            $this->assertNotContains($table, $manifest['tableNames']);
        }

        // Ubah data akun guru setelah backup.
        Storage::disk('local')->put('uploads/dokumen/u1-modul.pdf', 'doc-v2');
        Storage::disk('local')->delete('uploads/dokumen/u2-bahan.pdf');
        Storage::disk('local')->put('uploads/dokumen/u3-baru.pdf', 'baru');
        $programBaru = $this->program($guru->id, 'prosem', 'Ganjil', '7A');
        DB::table('jurnal_kbm')->where('id', $jurnalId)->delete();
        $jurnalBaru = $this->jurnal($guru->id, 'Guru Sesudah', '2026-07-16');
        DB::table('penilaian_nilai')->where('id', $nilaiId)->update(['judul' => 'Penilaian Diubah']);
        DB::table('perangkat_dokumen')->where('id', $perangkatId)->delete();

        // Ubah data admin setelah backup.
        Storage::disk('local')->put('uploads/foto/foto-siswa.png', 'foto-v2');
        Storage::disk('local')->put('uploads/foto/foto-baru-admin.png', 'baru-admin');
        $guruBaru = $this->guru('guru-sesudah-guru');
        $siswaBaruId = $this->siswa('Siswa Sesudah', '1002');
        DB::table('siswa')->where('id', $siswaId)->update(['nama' => 'Siti Diubah']);
        $kalenderId = (int) DB::table('kalender_pendidikan')->insertGetId([
            'user_id' => $admin->id,
            'tanggal_mulai' => '2026-08-17',
            'tanggal_selesai' => '2026-08-17',
            'judul' => 'HUT RI',
            'kategori' => 'Libur',
            'keterangan' => '',
            'created_at' => now(),
        ]);

        $restore = $this->postJson('/api/admin/backup/restore', ['filename' => $name])
            ->assertOk()
            ->assertJson(['ok' => true, 'result' => ['scope' => 'guru', 'restoredUploads' => 2]]);
        $this->assertStringStartsWith(
            'Restore data akun guru dan 2 file unggahan berhasil.',
            (string) $restore->json('message'),
        );
        $this->assertStringStartsWith('SAPGBackup_Auto_', (string) $restore->json('result.safetyBackup'));
        Storage::disk('local')->assertExists('backups/'.$restore->json('result.safetyBackup'));

        // Dokumen unggahan & data pembelajaran kembali ke kondisi saat backup.
        $this->assertSame('doc-v1', Storage::disk('local')->get('uploads/dokumen/u1-modul.pdf'));
        $this->assertSame('bahan-v1', Storage::disk('local')->get('uploads/dokumen/u2-bahan.pdf'));
        Storage::disk('local')->assertMissing('uploads/dokumen/u3-baru.pdf');

        $this->assertDatabaseHas('program_pembelajaran_item', ['program_id' => $programId, 'tujuan_pembelajaran' => 'Tujuan awal']);
        $this->assertDatabaseMissing('program_pembelajaran', ['id' => $programBaru]);
        $this->assertDatabaseHas('jurnal_kbm', ['id' => $jurnalId, 'tanggal' => '2026-07-15']);
        $this->assertDatabaseMissing('jurnal_kbm', ['id' => $jurnalBaru]);
        $this->assertDatabaseHas('penilaian_nilai', ['id' => $nilaiId, 'judul' => 'Penilaian Awal']);
        $this->assertDatabaseHas('penilaian_nilai_item', ['penilaian_id' => $nilaiId, 'nilai' => 85]);
        $this->assertDatabaseHas('perangkat_dokumen', ['id' => $perangkatId]);

        // Data & foto admin tidak ikut tertimpa.
        $this->assertSame('foto-v2', Storage::disk('local')->get('uploads/foto/foto-siswa.png'));
        Storage::disk('local')->assertExists('uploads/foto/foto-baru-admin.png');
        $this->assertDatabaseHas('users', ['id' => $guruBaru->id, 'username' => 'guru-sesudah-guru']);
        $this->assertDatabaseHas('users', ['id' => $admin->id, 'username' => 'admin-backup']);
        $this->assertDatabaseHas('siswa', ['id' => $siswaId, 'nama' => 'Siti Diubah']);
        $this->assertDatabaseHas('siswa', ['id' => $siswaBaruId]);
        $this->assertDatabaseHas('kalender_pendidikan', ['id' => $kalenderId, 'judul' => 'HUT RI']);

        $types = collect($this->getJson('/api/admin/backup')->json('items'))->pluck('type')->all();
        $this->assertContains('auto', $types);
        $this->assertContains('guru', $types);
    }

    public function test_backup_admin_dan_guru_tidak_menyertakan_logo_lembaga_dan_restore_tidak_mengubahnya(): void
    {
        $this->actingAs($this->admin());

        DB::table('lembaga_profil')->insert([
            'id' => 1,
            'nama_madrasah' => 'MTs Uji',
            'logo_url' => '/api/uploads/foto/logo-madrasah.png',
            'alamat' => '',
        ]);
        Storage::disk('local')->put('uploads/foto/logo-madrasah.png', 'logo-asli');
        Storage::disk('local')->put('uploads/foto/foto-guru.png', 'foto-v1');
        Storage::disk('local')->put('uploads/dokumen/u1-modul.pdf', 'doc-v1');

        // Backup DB Admin: hanya foto admin, tanpa logo lembaga & dokumen guru.
        $adminCreate = $this->postJson('/api/admin/backup', ['scope' => 'admin'])->assertStatus(201);
        $adminName = (string) $adminCreate->json('item.name');

        $adminZip = new ZipArchive();
        $this->assertTrue($adminZip->open(Storage::disk('local')->path('backups/'.$adminName)));
        $this->assertFalse($adminZip->locateName('uploads/foto/logo-madrasah.png'));
        $this->assertNotFalse($adminZip->locateName('uploads/foto/foto-guru.png'));
        $this->assertFalse($adminZip->locateName('uploads/dokumen/u1-modul.pdf'));
        // Simulasikan arsip lama yang masih membawa logo lembaga.
        $adminZip->addFromString('uploads/foto/logo-madrasah.png', 'logo-dari-arsip');
        $adminZip->close();

        $this->assertSame(1, $this->readManifest($adminName)['files']);

        Storage::disk('local')->put('uploads/foto/foto-baru.png', 'baru');
        Storage::disk('local')->put('uploads/foto/foto-guru.png', 'foto-v2');

        $this->postJson('/api/admin/backup/restore', ['filename' => $adminName])
            ->assertOk()
            ->assertJson(['ok' => true, 'result' => ['scope' => 'admin', 'restoredUploads' => 1]]);

        // Logo lembaga tidak tertimpa/terhapus, foto admin dipulihkan, dokumen guru utuh.
        $this->assertSame('logo-asli', Storage::disk('local')->get('uploads/foto/logo-madrasah.png'));
        $this->assertSame('foto-v1', Storage::disk('local')->get('uploads/foto/foto-guru.png'));
        Storage::disk('local')->assertMissing('uploads/foto/foto-baru.png');
        $this->assertSame('doc-v1', Storage::disk('local')->get('uploads/dokumen/u1-modul.pdf'));

        // Backup DB Guru: hanya dokumen guru, tanpa logo lembaga & foto admin.
        $guruCreate = $this->postJson('/api/admin/backup', ['scope' => 'guru'])->assertStatus(201);
        $guruName = (string) $guruCreate->json('item.name');

        $guruZip = new ZipArchive();
        $this->assertTrue($guruZip->open(Storage::disk('local')->path('backups/'.$guruName)));
        $this->assertFalse($guruZip->locateName('uploads/foto/logo-madrasah.png'));
        $this->assertFalse($guruZip->locateName('uploads/foto/foto-guru.png'));
        $this->assertNotFalse($guruZip->locateName('uploads/dokumen/u1-modul.pdf'));
        $guruZip->close();

        $this->assertSame(1, $this->readManifest($guruName)['files']);

        Storage::disk('local')->put('uploads/foto/foto-guru.png', 'foto-v3');
        Storage::disk('local')->put('uploads/dokumen/u1-modul.pdf', 'doc-v2');
        Storage::disk('local')->put('uploads/dokumen/u2-baru.pdf', 'baru');

        $this->postJson('/api/admin/backup/restore', ['filename' => $guruName])
            ->assertOk()
            ->assertJson(['ok' => true, 'result' => ['scope' => 'guru', 'restoredUploads' => 1]]);

        $this->assertSame('logo-asli', Storage::disk('local')->get('uploads/foto/logo-madrasah.png'));
        $this->assertSame('foto-v3', Storage::disk('local')->get('uploads/foto/foto-guru.png'));
        $this->assertSame('doc-v1', Storage::disk('local')->get('uploads/dokumen/u1-modul.pdf'));
        Storage::disk('local')->assertMissing('uploads/dokumen/u2-baru.pdf');
    }

    public function test_restore_dari_file_zip_yang_diunggah(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);

        $create = $this->postJson('/api/admin/backup', ['scope' => 'admin'])->assertStatus(201);
        $name = (string) $create->json('item.name');
        $absPath = Storage::disk('local')->path('backups/'.$name);

        $this->guru();
        $this->assertDatabaseHas('users', ['username' => 'guru-backup']);

        $upload = new UploadedFile($absPath, 'backup-saya.zip', 'application/zip', null, true);
        $this->post('/api/admin/backup/restore', ['file' => $upload], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertDatabaseMissing('users', ['username' => 'guru-backup']);
        $this->assertDatabaseHas('users', ['username' => 'admin-backup']);
    }

    public function test_restore_dari_file_besar_melalui_unggahan_bertahap(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);
        $this->siswa('Siti Awal', '1001');

        $create = $this->postJson('/api/admin/backup', ['scope' => 'admin'])->assertStatus(201);
        $name = (string) $create->json('item.name');
        $bytes = (string) file_get_contents(Storage::disk('local')->path('backups/'.$name));

        // Ubah data setelah backup.
        $this->siswa('Siswa Sesudah', '1002');
        DB::table('siswa')->where('nis', '1001')->update(['nama' => 'Siti Diubah']);

        $uploadId = str_repeat('ab', 16);
        $parts = str_split($bytes, max(1, (int) ceil(strlen($bytes) / 3)));
        $total = count($parts);
        foreach ($parts as $index => $part) {
            $tmp = tempnam(sys_get_temp_dir(), 'chunk-');
            file_put_contents($tmp, $part);
            $chunk = new UploadedFile($tmp, 'part-'.$index.'.bin', 'application/octet-stream', null, true);
            $this->post('/api/admin/backup/restore-chunk', [
                'uploadId' => $uploadId,
                'chunkIndex' => $index,
                'totalChunks' => $total,
                'filename' => 'backup-admin.zip',
                'chunk' => $chunk,
            ], ['Accept' => 'application/json'])
                ->assertOk()
                ->assertJson(['ok' => true, 'received' => $index + 1, 'total' => $total]);
            @unlink($tmp);
        }

        Storage::disk('local')->assertExists('backup-uploads/'.$uploadId.'/chunk-0.part');

        $restore = $this->postJson('/api/admin/backup/restore-chunked', [
            'uploadId' => $uploadId,
            'totalChunks' => $total,
            'filename' => 'backup-admin.zip',
        ])->assertOk()->assertJson(['ok' => true, 'result' => ['scope' => 'admin']]);

        $this->assertStringStartsWith('Restore data admin berhasil.', (string) $restore->json('message'));
        $this->assertStringStartsWith('SAPGBackup_Auto_', (string) $restore->json('result.safetyBackup'));
        // Data kembali seperti saat backup.
        $this->assertDatabaseHas('siswa', ['nis' => '1001', 'nama' => 'Siti Awal']);
        $this->assertDatabaseMissing('siswa', ['nis' => '1002']);
        // Berkas bagian sementara sudah dibersihkan.
        Storage::disk('local')->assertMissing('backup-uploads/'.$uploadId.'/chunk-0.part');
    }

    public function test_unggahan_bertahap_menolak_bagian_tidak_lengkap_dan_format_salah(): void
    {
        $this->actingAs($this->admin());
        $uploadId = str_repeat('cd', 16);

        // Belum ada bagian sama sekali.
        $this->postJson('/api/admin/backup/restore-chunked', [
            'uploadId' => $uploadId,
            'totalChunks' => 2,
            'filename' => 'backup.zip',
        ])->assertStatus(422)
            ->assertJson(['ok' => false, 'message' => 'Bagian file backup tidak lengkap. Silakan ulangi unggah.']);
        Storage::disk('local')->assertMissing('backup-uploads/'.$uploadId);

        // Format & sesi tidak valid.
        $this->postJson('/api/admin/backup/restore-chunked', [
            'uploadId' => 'bukan-hex',
            'totalChunks' => 1,
            'filename' => 'backup.zip',
        ])->assertStatus(422);
        $this->postJson('/api/admin/backup/restore-chunked', [
            'uploadId' => $uploadId,
            'totalChunks' => 1,
            'filename' => 'backup.txt',
        ])->assertStatus(422)->assertJson(['ok' => false, 'message' => 'Format file backup harus .zip atau .sql.']);

        $tmp = tempnam(sys_get_temp_dir(), 'chunk-');
        file_put_contents($tmp, 'sebagian');
        $chunk = new UploadedFile($tmp, 'part.bin', 'application/octet-stream', null, true);
        $this->post('/api/admin/backup/restore-chunk', [
            'uploadId' => $uploadId,
            'chunkIndex' => 2,
            'totalChunks' => 2,
            'filename' => 'backup.zip',
            'chunk' => $chunk,
        ], ['Accept' => 'application/json'])->assertStatus(422);
        @unlink($tmp);
    }

    public function test_restore_menolak_nama_file_tidak_valid_dan_arsip_rusak(): void
    {
        $this->actingAs($this->admin());

        $this->postJson('/api/admin/backup/restore', ['filename' => '../.env'])
            ->assertStatus(422)
            ->assertJson(['ok' => false]);

        $this->postJson('/api/admin/backup/restore', ['filename' => 'SAPGBackup_DB_20260101_000000_deadbeef.zip'])
            ->assertStatus(404);

        $badPath = tempnam(sys_get_temp_dir(), 'bad-backup-');
        file_put_contents($badPath, 'bukan-zip');
        $bad = new UploadedFile($badPath, 'rusak.zip', 'application/zip', null, true);
        $this->post('/api/admin/backup/restore', ['file' => $bad], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJson(['ok' => false]);

        $txtPath = tempnam(sys_get_temp_dir(), 'bad-ext-');
        file_put_contents($txtPath, 'catatan');
        $txt = new UploadedFile($txtPath, 'catatan.txt', 'text/plain', null, true);
        $this->post('/api/admin/backup/restore', ['file' => $txt], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $this->deleteJson('/api/admin/backup/bukan-backup.zip')->assertNotFound();
    }

    public function test_restore_gagal_mengembalikan_kondisi_semula(): void
    {
        $admin = $this->admin();
        $guru = $this->guru('guru-sebelum-restore');
        $this->actingAs($admin);

        $this->siswa('Siswa Sebelum', '1001');
        $jurnalId = $this->jurnal($guru->id, 'Guru Sebelum', '2026-07-15');

        $zipPath = tempnam(sys_get_temp_dir(), 'broken-sql-').'.zip';
        $zip = new ZipArchive();
        $this->assertTrue($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE));
        $zip->addFromString('manifest.json', json_encode(['scope' => 'db']));
        // Hapus data guru/siswa & data pembelajaran lalu gagal di tengah jalan.
        $zip->addFromString('database.sql', "DROP TABLE users;\nDROP TABLE jurnal_kbm;\nTHIS IS NOT VALID SQL;\n");
        $zip->close();

        $upload = new UploadedFile($zipPath, 'rusak.zip', 'application/zip', null, true);
        $this->post('/api/admin/backup/restore', ['file' => $upload], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJson(['ok' => false]);

        $this->assertDatabaseHas('users', ['username' => 'guru-sebelum-restore']);
        $this->assertDatabaseHas('users', ['username' => 'admin-backup']);
        $this->assertSame(1, DB::table('users')->where('username', 'admin-backup')->count());
        $this->assertDatabaseHas('siswa', ['nama' => 'Siswa Sebelum']);
        $this->assertDatabaseHas('jurnal_kbm', ['id' => $jurnalId, 'nama_guru' => 'Guru Sebelum']);
    }
}
