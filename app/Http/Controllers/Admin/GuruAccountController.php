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

class GuruAccountController extends Controller
{
    public function index(): JsonResponse
    {
        $rows = DB::table('users')
            ->select(['id', 'username', 'nama', 'mapel', 'role', 'status', 'created_at'])
            ->orderBy('nama')
            ->orderBy('id')
            ->get();

        $items = $rows->map(fn ($row) => [
            'id' => (int) $row->id,
            'username' => (string) $row->username,
            'nama' => (string) $row->nama,
            'mapel' => (string) ($row->mapel ?? ''),
            'role' => Api::parseRole($row->role),
            'status' => $row->status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
            'createdAt' => (string) ($row->created_at ?? ''),
        ])->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $password = (string) ($data['password'] ?? '');
        if ($password === '' || strlen($password) < 6) {
            return response()->json([
                'ok' => false,
                'message' => 'Password minimal 6 karakter untuk akun baru.',
            ], 400);
        }

        $username = strtolower(trim($data['username']));
        if (DB::table('users')->whereRaw('LOWER(username) = ?', [$username])->exists()) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Username "%s" sudah terdaftar.', $username),
            ], 409);
        }

        DB::table('users')->insert([
            'username' => $username,
            'password_hash' => Hash::make($password),
            'nama' => $data['nama'],
            'mapel' => $data['mapel'] ?? '-',
            'role' => $data['role'] ?? 'guru',
            'jabatan' => Api::JABATAN_BY_ROLE[$data['role'] ?? 'guru'] ?? 'Guru Mata Pelajaran',
            'status' => $data['status'] ?? 'Aktif',
            'created_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'message' => 'Akun pengguna baru berhasil ditambahkan.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $userId = Api::parseId($id);
        if (! $userId) {
            return response()->json(['ok' => false, 'message' => 'ID akun tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $username = strtolower(trim($data['username']));

        if (DB::table('users')->whereRaw('LOWER(username) = ?', [$username])->where('id', '!=', $userId)->exists()) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Username "%s" sudah dipakai akun lain.', $username),
            ], 409);
        }

        $existing = DB::table('users')->where('id', $userId)->first();
        if (! $existing) {
            return response()->json(['ok' => false, 'message' => 'Akun tidak ditemukan.'], 404);
        }

        $role = $data['role'] ?? 'guru';
        $status = $data['status'] ?? 'Aktif';

        /** @var User $current */
        $current = $request->user();
        if ($userId === (int) $current->id) {
            if ($role !== 'admin') {
                return response()->json([
                    'ok' => false,
                    'message' => 'Tidak dapat menurunkan role akun yang sedang login.',
                ], 400);
            }
            if ($status === 'Nonaktif') {
                return response()->json([
                    'ok' => false,
                    'message' => 'Tidak dapat menonaktifkan akun yang sedang login.',
                ], 400);
            }
        }

        // Jabatan yang diubah manual di Daftar Guru dipertahankan; hanya
        // pergantian role yang mengganti jabatan ke nilai bakunya.
        $roleChanged = strtolower(trim((string) $existing->role)) !== $role;
        $jabatan = $roleChanged
            ? (Api::JABATAN_BY_ROLE[$role] ?? 'Guru Mata Pelajaran')
            : ((string) ($existing->jabatan ?? '') ?: (Api::JABATAN_BY_ROLE[$role] ?? 'Guru Mata Pelajaran'));

        $values = [
            'username' => $username,
            'nama' => $data['nama'],
            'mapel' => $data['mapel'] ?? '-',
            'role' => $role,
            'jabatan' => $jabatan,
            'status' => $status,
        ];

        $password = (string) ($data['password'] ?? '');
        if ($password !== '') {
            if (strlen($password) < 6) {
                return response()->json([
                    'ok' => false,
                    'message' => 'Password baru minimal 6 karakter.',
                ], 400);
            }
            $values['password_hash'] = Hash::make($password);
        }

        DB::transaction(function () use ($userId, $values, $existing, $password) {
            DB::table('users')->where('id', $userId)->update($values);

            // Jaga agar data guru tetap sama dengan akun login yang tertaut.
            $guru = DB::table('data_guru')->where('user_id', $userId)->first();
            if (! $guru) {
                return;
            }

            $guruValues = [
                'nama' => $values['nama'],
                'mapel' => $values['mapel'],
                'jabatan' => $values['jabatan'],
                'status' => $values['status'],
            ];

            // NUPTK/NIK dipakai sebagai username login; samakan bila belum
            // pernah diubah manual (kosong atau masih sama dengan username lama).
            $oldUsername = strtolower(trim((string) $existing->username));
            $guruNuptk = strtolower(trim((string) $guru->nuptk_nik));
            if ($guruNuptk === '' || $guruNuptk === $oldUsername) {
                $guruValues['nuptk_nik'] = $values['username'];
            }

            if ($password !== '') {
                $guruValues['password_hash'] = $values['password_hash'];
                $guruValues['password_enc'] = '';
            }

            DB::table('data_guru')->where('id', $guru->id)->update($guruValues);
        });

        if ($password !== '' || $status === 'Nonaktif' || $roleChanged) {
            UserSessions::revoke(
                $userId,
                $userId === (int) $current->id ? $request->session()->getId() : null,
            );
        }

        return response()->json([
            'ok' => true,
            'message' => 'Akun pengguna berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $userId = Api::parseId($id);
        if (! $userId) {
            return response()->json(['ok' => false, 'message' => 'ID akun tidak valid.'], 400);
        }

        /** @var User $current */
        $current = $request->user();
        if ($userId === (int) $current->id) {
            return response()->json([
                'ok' => false,
                'message' => 'Tidak dapat menghapus akun yang sedang login.',
            ], 400);
        }

        DB::table('users')->where('id', $userId)->delete();
        UserSessions::revoke($userId);

        return response()->json([
            'ok' => true,
            'message' => 'Akun berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'username' => ['required', 'string', 'min:3', 'regex:/^[a-zA-Z0-9_.-]+$/'],
            'password' => ['nullable', 'string'],
            'nama' => ['required', 'string', 'min:2'],
            'mapel' => ['nullable', 'string'],
            'role' => ['nullable', 'in:guru,wali_kelas,waka,admin'],
            'status' => ['nullable', 'in:Aktif,Nonaktif'],
        ], [
            'username.required' => 'Username wajib diisi.',
            'username.min' => 'Username minimal 3 karakter.',
            'username.regex' => 'Username hanya boleh huruf, angka, titik, atau garis bawah.',
            'nama.required' => 'Nama lengkap wajib diisi.',
            'nama.min' => 'Nama lengkap wajib diisi.',
            'role.in' => 'Role tidak valid.',
            'status.in' => 'Status tidak valid.',
        ]);
    }
}
