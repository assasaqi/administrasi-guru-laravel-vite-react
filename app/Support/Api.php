<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class Api
{
    public const ROLES = ['guru', 'wali_kelas', 'waka', 'admin'];

    public const JABATAN_BY_ROLE = [
        'guru' => 'Guru Mata Pelajaran',
        'wali_kelas' => 'Wali Kelas',
        'waka' => 'Wakil Kepala Madrasah',
        'admin' => 'Admin / Operator',
    ];

    public const MAPEL_OPTIONS = [
        "Al-Qur'an Hadis",
        'Akidah Akhlak',
        'Fiqih',
        'Sejarah Kebudayaan Islam (SKI)',
        'Bahasa Arab',
        'Matematika',
        'Bahasa Indonesia',
        'Bahasa Inggris',
        'IPA',
        'IPS',
        'PKn',
        'PJOK',
        'Seni Budaya',
        'Informatika',
        'Muatan Lokal',
    ];

    public const KELAS_OPTIONS = ['VII-A', 'VII-B', 'VIII-A', 'VIII-B', 'IX-A', 'IX-B'];

    public const SISWA_STATUSES = ['Aktif', 'Mutasi', 'Alumni'];

    /**
     * Aturan validasi URL eksternal yang aman (http://, https://, atau unggahan lokal /api/uploads/).
     *
     * @return list<string>
     */
    public static function httpUrlRules(): array
    {
        return ['nullable', 'string', 'max:512', 'regex:/^(?:https?:\/\/.+|\/api\/uploads\/(?:foto|dokumen)\/[a-zA-Z0-9_.-]+)$/i'];
    }

    /**
     * Aturan validasi foto profil: URL http(s) atau path lokal berawalan `/`.
     *
     * @return list<string>
     */
    public static function safePhotoUrlRules(): array
    {
        return ['nullable', 'string', 'max:512', 'regex:/^(?:https?:\/\/.+|\/[^\/].*)$/i'];
    }

    /**
     * Parameter paginasi opsional tanpa memutus kontrak lama `{ ok, items }`.
     *
     * @return array{paginated: bool, page: int, perPage: int, offset: int}
     */
    public static function pagination(\Illuminate\Http\Request $request, int $defaultLimit = 1000, int $maxLimit = 1000): array
    {
        $hasPage = $request->query->has('page') || $request->query->has('perPage');
        $page = max(1, (int) $request->query('page', 1));
        $perPage = max(1, min($maxLimit, (int) $request->query('perPage', $hasPage ? 50 : $defaultLimit)));

        return [
            'paginated' => $hasPage,
            'page' => $page,
            'perPage' => $perPage,
            'offset' => ($page - 1) * $perPage,
        ];
    }

    public static function parseRole(mixed $raw): string
    {
        return is_string($raw) && in_array($raw, self::ROLES, true) ? $raw : 'guru';
    }

    public static function parseId(mixed $raw): ?int
    {
        if (is_int($raw)) {
            return $raw > 0 ? $raw : null;
        }
        if (! is_string($raw) || $raw === '' || ! ctype_digit($raw)) {
            return null;
        }
        $id = (int) $raw;

        return $id > 0 ? $id : null;
    }

    /**
     * Mata pelajaran akun masih kosong / placeholder "-".
     */
    public static function isMissingMapel(?string $mapel): bool
    {
        $value = trim((string) $mapel);

        return $value === '' || $value === '-';
    }

    /**
     * Jabatan guru masih umum (kosong / "Guru" / "Guru Mata Pelajaran"),
     * sehingga aman diisi otomatis dari mata pelajaran jadwal.
     */
    public static function isGenericJabatan(?string $jabatan): bool
    {
        $value = mb_strtolower(trim((string) $jabatan));

        return in_array($value, ['', 'guru', 'guru mata pelajaran'], true);
    }

    public static function userPayload(User $user): array
    {
        return [
            'id' => (int) $user->id,
            'username' => (string) $user->username,
            'nama' => (string) $user->nama,
            'mapel' => (string) ($user->mapel ?? ''),
            'role' => self::parseRole($user->role),
            'jabatan' => (string) ($user->jabatan ?? ''),
            'kelasBinaan' => self::kelasBinaanNames($user),
        ];
    }

    /**
     * Nama kelas yang tercatat dibina (wali kelas) oleh pengguna di lembaga_kelas.
     *
     * @return list<string>
     */
    public static function kelasBinaanNames(User $user): array
    {
        $nama = mb_strtolower(trim((string) $user->nama));
        if ($nama === '') {
            return [];
        }

        try {
            return DB::table('lembaga_kelas')
                ->whereRaw('LOWER(TRIM(wali_kelas)) = ?', [$nama])
                ->where('wali_kelas', '<>', '')
                ->orderBy('tingkat')
                ->orderBy('nama')
                ->pluck('nama')
                ->map(fn ($value) => (string) $value)
                ->values()
                ->all();
        } catch (\Throwable) {
            return [];
        }
    }

    public static function jurnal(mixed $r): array
    {
        return [
            'id' => (int) $r->id,
            'createdAt' => (string) ($r->created_at ?? ''),
            'username' => (string) $r->username,
            'namaGuru' => (string) $r->nama_guru,
            'tanggal' => (string) $r->tanggal,
            'mapel' => (string) $r->mapel,
            'kelas' => (string) $r->kelas,
            'jamKe' => (string) $r->jam_ke,
            'tujuanPembelajaran' => (string) $r->tujuan_pembelajaran,
            'bahanAjar' => (string) $r->bahan_ajar,
            'lkpd' => (string) $r->lkpd,
            'tautan' => (string) ($r->tautan ?? ''),
            'totalSiswa' => (int) $r->total_siswa,
            'siswaHadir' => (int) $r->siswa_hadir,
            'siswaTidakHadir' => (int) $r->siswa_tidak_hadir,
            'daftarTidakHadir' => (string) $r->daftar_tidak_hadir,
            'statusKeterlaksanaan' => (string) $r->status_keterlaksanaan,
            'catatanKhusus' => (string) ($r->catatan_khusus ?? ''),
        ];
    }

    public static function siswa(mixed $r): array
    {
        return [
            'id' => (int) $r->id,
            'kelas' => (string) $r->kelas,
            'nis' => (string) ($r->nis ?? '-'),
            'nisn' => (string) ($r->nisn ?? ''),
            'nama' => (string) $r->nama,
            'jk' => $r->jk === 'P' ? 'P' : 'L',
            'tempatLahir' => (string) ($r->tempat_lahir ?? ''),
            'tanggalLahir' => (string) ($r->tanggal_lahir ?? ''),
            'status' => in_array($r->status ?? '', self::SISWA_STATUSES, true) ? (string) $r->status : 'Aktif',
            'fotoUrl' => (string) ($r->foto_url ?? ''),
            'tahunPelajaran' => (string) ($r->tahun_pelajaran ?? ''),
        ];
    }

    public static function jadwal(mixed $r): array
    {
        return [
            'id' => (int) $r->id,
            'guruNama' => (string) $r->guru_nama,
            'hari' => (string) $r->hari,
            'jamKe' => (string) $r->jam_ke,
            'kelas' => (string) $r->kelas,
            'mapel' => (string) $r->mapel,
            'keterangan' => (string) ($r->keterangan ?? ''),
            'tahunPelajaran' => (string) ($r->tahun_pelajaran ?? ''),
            'semester' => (string) ($r->semester ?? ''),
        ];
    }

    public static function intOrZero(mixed $value): int
    {
        return is_numeric($value) ? (int) $value : 0;
    }

    public static function computeTidakHadir(int $totalSiswa, int $siswaHadir): int
    {
        return max(0, $totalSiswa - $siswaHadir);
    }
}
