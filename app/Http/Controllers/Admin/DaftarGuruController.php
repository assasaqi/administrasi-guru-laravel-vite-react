<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Api;
use App\Support\UserSessions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;

class DaftarGuruController extends Controller
{
    public function index(): JsonResponse
    {
        $guruRows = DB::table('data_guru')->orderBy('nama')->orderByDesc('id')->get();
        $classRows = DB::table('lembaga_kelas')->select(['nama', 'nama_alias', 'wali_kelas'])->get();

        $waliMap = [];
        foreach ($classRows as $class) {
            $key = $this->normalize((string) $class->wali_kelas);
            if ($key === '') {
                continue;
            }
            $label = trim((string) $class->nama_alias) !== '' ? (string) $class->nama_alias : (string) $class->nama;
            $waliMap[$key][] = ['nama' => (string) $class->nama, 'label' => $label];
        }
        foreach ($waliMap as &$entries) {
            usort($entries, fn ($a, $b) => strcmp($a['nama'], $b['nama']));
        }
        unset($entries);

        $items = $guruRows->map(function ($row) use ($waliMap) {
            $key = $this->normalize((string) $row->nama);
            $wali = implode(', ', array_map(fn ($entry) => $entry['label'], $waliMap[$key] ?? []));

            return [
                'id' => (int) $row->id,
                'nuptkNik' => (string) ($row->nuptk_nik ?? ''),
                'nip' => $row->nip && $row->nip !== '-' ? (string) $row->nip : '',
                'nama' => (string) $row->nama,
                'jk' => in_array($row->jk, ['L', 'P'], true) ? $row->jk : '',
                'pendidikan' => (string) ($row->pendidikan ?? ''),
                'tempatLahir' => (string) ($row->tempat_lahir ?? ''),
                'tanggalLahir' => (string) ($row->tanggal_lahir ?? ''),
                'waliKelas' => $wali,
                'fotoUrl' => (string) ($row->foto_url ?? ''),
                'mapel' => (string) ($row->mapel ?? '-'),
                'jabatan' => (string) ($row->jabatan ?? 'Guru Mata Pelajaran'),
                'status' => $row->status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
                'createdAt' => (string) ($row->created_at ?? ''),
            ];
        })->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        $username = strtolower(trim($data['nuptkNik']));
        $generatedPassword = null;
        $rawPassword = (string) ($data['password'] ?? '');
        if ($rawPassword === '') {
            $generatedPassword = $this->randomPassword();
            $rawPassword = $generatedPassword;
        }

        $passwordHash = Hash::make($rawPassword);

        $created = DB::transaction(function () use ($username, $data, $passwordHash) {
            if (DB::table('users')->whereRaw('LOWER(username) = ?', [$username])->exists()) {
                return false;
            }

            $userId = DB::table('users')->insertGetId([
                'username' => $username,
                'password_hash' => $passwordHash,
                'nama' => $data['nama'],
                'mapel' => ($data['mapel'] ?? '') ?: '-',
                'role' => 'guru',
                'jabatan' => ($data['jabatan'] ?? '') ?: 'Guru Mata Pelajaran',
                'status' => ($data['status'] ?? '') ?: 'Aktif',
                'created_at' => now(),
            ]);

            DB::table('data_guru')->insert([
                'user_id' => $userId,
                'nuptk_nik' => $data['nuptkNik'],
                'nip' => $data['nip'] ?? '',
                'nama' => $data['nama'],
                'jk' => $data['jk'] ?? '',
                'pendidikan' => $data['pendidikan'] ?? '',
                'tempat_lahir' => $data['tempatLahir'] ?? '',
                'tanggal_lahir' => $data['tanggalLahir'] ?? '',
                'wali_kelas' => $data['waliKelas'] ?? '',
                'foto_url' => $data['fotoUrl'] ?? '',
                'password_hash' => $passwordHash,
                'password_enc' => '',
                'mapel' => ($data['mapel'] ?? '') ?: '-',
                'jabatan' => ($data['jabatan'] ?? '') ?: 'Guru Mata Pelajaran',
                'status' => ($data['status'] ?? '') ?: 'Aktif',
                'created_at' => now(),
            ]);

            return true;
        });

        if (! $created) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('NUPTK/NIK "%s" sudah digunakan sebagai akun login.', $data['nuptkNik']),
            ], 409);
        }

        $payload = [
            'ok' => true,
            'message' => sprintf(
                'Guru "%s" berhasil ditambahkan dan akun login (%s) telah dibuat.',
                $data['nama'],
                $username,
            ),
            'username' => $username,
        ];
        if ($generatedPassword !== null) {
            $payload['generatedPassword'] = $generatedPassword;
        }

        return response()->json($payload, 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $guruId = Api::parseId($id);
        if (! $guruId) {
            return response()->json(['ok' => false, 'message' => 'ID guru tidak valid.'], 400);
        }

        $data = $this->validated($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }

        $existing = DB::table('data_guru')->where('id', $guruId)->first();
        if (! $existing) {
            return response()->json(['ok' => false, 'message' => 'Data guru tidak ditemukan.'], 404);
        }

        $username = strtolower(trim($data['nuptkNik']));
        $linkedUserId = $existing->user_id ? (int) $existing->user_id : null;

        $shouldRevokeSession = false;

        $updated = DB::transaction(function () use ($guruId, $existing, $linkedUserId, $username, $data, &$shouldRevokeSession) {
            $dupQuery = DB::table('users')->whereRaw('LOWER(username) = ?', [$username]);
            if ($linkedUserId) {
                $dupQuery->where('id', '!=', $linkedUserId);
            }
            if ($dupQuery->exists()) {
                return 'duplicate';
            }

            // Mapel & jabatan dipakai bersama oleh data guru dan akun login.
            // Nilai kosong berarti tidak diubah, bukan dihapus.
            $mapel = trim((string) ($data['mapel'] ?? '')) !== ''
                ? (string) $data['mapel']
                : ((string) ($existing->mapel ?? '') ?: '-');
            $jabatan = trim((string) ($data['jabatan'] ?? '')) !== ''
                ? (string) $data['jabatan']
                : ((string) ($existing->jabatan ?? '') ?: 'Guru Mata Pelajaran');
            $status = match ($data['status'] ?? '') {
                'Aktif' => 'Aktif',
                'Nonaktif' => 'Nonaktif',
                default => $existing->status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
            };

            $newPassword = (string) ($data['password'] ?? '');
            $newPasswordHash = $newPassword !== '' ? Hash::make($newPassword) : null;

            if ($linkedUserId) {
                $userValues = [
                    'username' => $username,
                    'nama' => $data['nama'],
                    'mapel' => $mapel,
                    'jabatan' => $jabatan,
                    'status' => $status,
                ];
                if ($newPasswordHash) {
                    $userValues['password_hash'] = $newPasswordHash;
                }
                DB::table('users')->where('id', $linkedUserId)->update($userValues);
                if ($newPasswordHash || $status === 'Nonaktif') {
                    $shouldRevokeSession = true;
                }
            } else {
                $effectiveHash = $newPasswordHash
                    ?: ((string) ($existing->password_hash ?? '') !== ''
                        ? (string) $existing->password_hash
                        : Hash::make($this->randomPassword()));

                $linkedUserId = DB::table('users')->insertGetId([
                    'username' => $username,
                    'password_hash' => $effectiveHash,
                    'nama' => $data['nama'],
                    'mapel' => $mapel,
                    'role' => 'guru',
                    'jabatan' => $jabatan,
                    'status' => $status,
                    'created_at' => now(),
                ]);
            }

            $guruValues = [
                'user_id' => $linkedUserId,
                'nuptk_nik' => $data['nuptkNik'],
                'nip' => $data['nip'] ?? '',
                'nama' => $data['nama'],
                'jk' => $data['jk'] ?? '',
                'pendidikan' => $data['pendidikan'] ?? '',
                'tempat_lahir' => $data['tempatLahir'] ?? '',
                'tanggal_lahir' => $data['tanggalLahir'] ?? '',
                'wali_kelas' => $data['waliKelas'] ?? '',
                'foto_url' => $data['fotoUrl'] ?? '',
                'mapel' => $mapel,
                'jabatan' => $jabatan,
                'status' => $status,
            ];
            if ($newPasswordHash) {
                $guruValues['password_hash'] = $newPasswordHash;
                $guruValues['password_enc'] = '';
            }

            DB::table('data_guru')->where('id', $guruId)->update($guruValues);

            $oldName = trim((string) ($existing->nama ?? ''));
            $newName = trim((string) $data['nama']);
            if ($oldName !== '' && $oldName !== $newName) {
                DB::table('lembaga_kelas')
                    ->whereRaw('LOWER(TRIM(wali_kelas)) = LOWER(TRIM(?))', [$oldName])
                    ->update(['wali_kelas' => $newName]);
            }

            return 'ok';
        });

        if ($updated === 'duplicate') {
            return response()->json([
                'ok' => false,
                'message' => sprintf('NUPTK/NIK "%s" sudah digunakan akun lain.', $data['nuptkNik']),
            ], 409);
        }

        if ($shouldRevokeSession && $linkedUserId) {
            UserSessions::revoke($linkedUserId);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Data guru dan akun login "%s" berhasil diperbarui.', $data['nama']),
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $guruId = Api::parseId($id);
        if (! $guruId) {
            return response()->json(['ok' => false, 'message' => 'ID guru tidak valid.'], 400);
        }

        /** @var User $admin */
        $admin = $request->user();
        $row = DB::table('data_guru')->where('id', $guruId)->first();
        if (! $row) {
            return response()->json(['ok' => false, 'message' => 'Data guru tidak ditemukan.'], 404);
        }

        $linkedUserId = $row->user_id ? (int) $row->user_id : null;

        DB::transaction(function () use ($guruId, $linkedUserId, $admin) {
            DB::table('data_guru')->where('id', $guruId)->delete();
            if ($linkedUserId && $linkedUserId !== (int) $admin->id) {
                DB::table('users')->where('id', $linkedUserId)->delete();
            }
        });

        if ($linkedUserId && $linkedUserId !== (int) $admin->id) {
            UserSessions::revoke($linkedUserId);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Data guru dan akun login terkait berhasil dihapus.',
        ]);
    }

    public function resetPassword(Request $request, string $id): JsonResponse
    {
        $guruId = Api::parseId($id);
        if (! $guruId) {
            return response()->json(['ok' => false, 'message' => 'ID guru tidak valid.'], 400);
        }

        $customPassword = trim((string) $request->input('password', ''));
        if ($customPassword !== '' && strlen($customPassword) < 6) {
            return response()->json([
                'ok' => false,
                'message' => 'Password baru minimal 6 karakter.',
            ], 400);
        }

        $existing = DB::table('data_guru')->where('id', $guruId)->first();
        if (! $existing) {
            return response()->json(['ok' => false, 'message' => 'Data guru tidak ditemukan.'], 404);
        }

        $nextPassword = $customPassword !== '' ? $customPassword : $this->randomPassword();
        $passwordHash = Hash::make($nextPassword);
        $username = strtolower(trim((string) ($existing->nuptk_nik ?? '')));

        $revokedUserId = null;

        DB::transaction(function () use ($guruId, $existing, $passwordHash, $username, &$revokedUserId) {
            $linkedUserId = $existing->user_id ? (int) $existing->user_id : null;

            if ($linkedUserId) {
                DB::table('users')->where('id', $linkedUserId)->update(['password_hash' => $passwordHash]);
                $revokedUserId = $linkedUserId;
            } elseif ($username !== '') {
                $matchedUser = DB::table('users')
                    ->select(['id'])
                    ->whereRaw('LOWER(username) = ?', [$username])
                    ->first();
                if ($matchedUser) {
                    $linkedUserId = (int) $matchedUser->id;
                    DB::table('users')->where('id', $linkedUserId)->update(['password_hash' => $passwordHash]);
                    DB::table('data_guru')->where('id', $guruId)->update(['user_id' => $linkedUserId]);
                    $revokedUserId = $linkedUserId;
                }
            }

            DB::table('data_guru')->where('id', $guruId)->update([
                'password_hash' => $passwordHash,
                'password_enc' => '',
            ]);
        });

        if ($revokedUserId) {
            UserSessions::revoke($revokedUserId);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Password untuk %s berhasil direset.', (string) $existing->nama),
            'username' => $username,
            'generatedPassword' => $nextPassword,
        ]);
    }

    public function toggleStatus(Request $request, string $id): JsonResponse
    {
        $guruId = Api::parseId($id);
        if (! $guruId) {
            return response()->json(['ok' => false, 'message' => 'ID guru tidak valid.'], 400);
        }

        $nextStatus = $request->input('status') === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
        $row = DB::table('data_guru')->where('id', $guruId)->first();
        if (! $row) {
            return response()->json(['ok' => false, 'message' => 'Data guru tidak ditemukan.'], 404);
        }

        $linkedUserId = $row->user_id ? (int) $row->user_id : null;
        DB::transaction(function () use ($guruId, $linkedUserId, $nextStatus) {
            DB::table('data_guru')->where('id', $guruId)->update(['status' => $nextStatus]);
            if ($linkedUserId) {
                DB::table('users')->where('id', $linkedUserId)->update(['status' => $nextStatus]);
            }
        });

        if ($linkedUserId && $nextStatus === 'Nonaktif') {
            UserSessions::revoke($linkedUserId);
        }

        return response()->json([
            'ok' => true,
            'message' => sprintf('Status guru berhasil diubah menjadi %s.', $nextStatus),
        ]);
    }

    public function import(Request $request): JsonResponse
    {
        $rawRows = $request->input('rows');
        if (! is_array($rawRows) || $rawRows === []) {
            return response()->json([
                'ok' => false,
                'message' => 'Tidak ada baris data guru yang dikirim.',
            ], 400);
        }
        if (count($rawRows) > 200) {
            return response()->json([
                'ok' => false,
                'message' => 'Maksimal 200 data guru per unggahan.',
            ], 400);
        }

        $inserted = 0;
        $skipped = 0;

        DB::transaction(function () use ($rawRows, &$inserted, &$skipped) {
            foreach ($rawRows as $raw) {
                $validator = Validator::make(is_array($raw) ? $raw : [], $this->rules());
                if ($validator->fails()) {
                    $skipped++;
                    continue;
                }

                $data = $validator->validated();
                $username = strtolower(trim((string) $data['nuptkNik']));
                if (DB::table('users')->whereRaw('LOWER(username) = ?', [$username])->exists()) {
                    $skipped++;
                    continue;
                }

                $rawPass = (string) ($data['password'] ?? '');
                if ($rawPass === '' || strlen($rawPass) < 6) {
                    $rawPass = $this->randomPassword();
                }
                $passwordHash = Hash::make($rawPass);

                $userId = DB::table('users')->insertGetId([
                    'username' => $username,
                    'password_hash' => $passwordHash,
                    'nama' => $data['nama'],
                    'mapel' => ($data['mapel'] ?? '') ?: '-',
                    'role' => 'guru',
                    'jabatan' => ($data['jabatan'] ?? '') ?: 'Guru Mata Pelajaran',
                    'status' => 'Aktif',
                    'created_at' => now(),
                ]);

                DB::table('data_guru')->insert([
                    'user_id' => $userId,
                    'nuptk_nik' => $data['nuptkNik'],
                    'nip' => $data['nip'] ?? '',
                    'nama' => $data['nama'],
                    'jk' => $data['jk'] ?? '',
                    'pendidikan' => $data['pendidikan'] ?? '',
                    'tempat_lahir' => $data['tempatLahir'] ?? '',
                    'tanggal_lahir' => $data['tanggalLahir'] ?? '',
                    'wali_kelas' => $data['waliKelas'] ?? '',
                    'foto_url' => $data['fotoUrl'] ?? '',
                    'password_hash' => $passwordHash,
                    'password_enc' => '',
                    'mapel' => ($data['mapel'] ?? '') ?: '-',
                    'jabatan' => ($data['jabatan'] ?? '') ?: 'Guru Mata Pelajaran',
                    'status' => 'Aktif',
                    'created_at' => now(),
                ]);

                $inserted++;
            }
        });

        $message = sprintf('Berhasil mengimpor %d guru', $inserted);
        if ($skipped > 0) {
            $message .= sprintf(' (%d baris dilewati karena tidak valid atau duplikat)', $skipped);
        }

        return response()->json([
            'ok' => true,
            'message' => $message.'.',
            'inserted' => $inserted,
            'skipped' => $skipped,
        ]);
    }

    /**
     * @return array<string, mixed>|JsonResponse
     */
    private function validated(Request $request): array|JsonResponse
    {
        $data = $request->validate($this->rules(), [
            'nuptkNik.required' => 'NUPTK/NIK wajib diisi minimal 3 karakter sebagai username login.',
            'nuptkNik.min' => 'NUPTK/NIK wajib diisi minimal 3 karakter sebagai username login.',
            'nuptkNik.regex' => 'NUPTK/NIK hanya boleh berisi huruf, angka, titik, strip, atau garis bawah.',
            'nama.required' => 'Nama guru wajib diisi.',
            'nama.min' => 'Nama guru wajib diisi.',
            'fotoUrl.regex' => 'Foto profil harus berupa URL http(s):// atau path lokal berawalan /.',
        ]);

        $password = (string) ($data['password'] ?? '');
        if ($password !== '' && strlen($password) < 6) {
            return response()->json([
                'ok' => false,
                'message' => 'Password minimal 6 karakter.',
            ], 400);
        }

        return $data;
    }

    /**
     * @return array<string, array<int, string>>
     */
    private function rules(): array
    {
        return [
            'nuptkNik' => ['required', 'string', 'min:3', 'regex:/^[a-zA-Z0-9_.-]+$/'],
            'nip' => ['nullable', 'string'],
            'nama' => ['required', 'string', 'min:2'],
            'jk' => ['nullable', 'in:L,P,'],
            'pendidikan' => ['nullable', 'string'],
            'tempatLahir' => ['nullable', 'string'],
            'tanggalLahir' => ['nullable', 'string'],
            'waliKelas' => ['nullable', 'string'],
            'fotoUrl' => Api::safePhotoUrlRules(),
            'password' => ['nullable', 'string'],
            'mapel' => ['nullable', 'string'],
            'jabatan' => ['nullable', 'string'],
            'status' => ['nullable', 'in:Aktif,Nonaktif'],
        ];
    }

    private function randomPassword(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(6)), '+/', '-_'), '=');
    }

    private function normalize(string $value): string
    {
        return strtolower(trim($value));
    }
}
