<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Api;
use App\Support\Passwords;
use App\Support\RecaptchaService;
use App\Support\UserSessions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function config(): JsonResponse
    {
        $recaptcha = RecaptchaService::publicConfig();

        return response()->json([
            'ok' => true,
            'recaptchaAktif' => $recaptcha['enabled'],
            'recaptchaSiteKey' => $recaptcha['siteKey'],
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
            'recaptchaToken' => ['nullable', 'string'],
        ], [
            'username.required' => 'Username wajib diisi.',
            'password.required' => 'Password wajib diisi.',
        ]);

        $recaptcha = RecaptchaService::verify($data['recaptchaToken'] ?? null, $request->ip());
        if (! $recaptcha['ok']) {
            return response()->json([
                'ok' => false,
                'message' => $recaptcha['message'],
            ], $recaptcha['status']);
        }

        $username = strtolower(trim($data['username']));
        $user = User::whereRaw('LOWER(username) = ?', [$username])->first();

        if (! $user || ! Passwords::check($data['password'], $user->getAuthPassword())) {
            return response()->json([
                'ok' => false,
                'message' => 'Username atau Password tidak sesuai.',
            ], 401);
        }

        if (! $user->isActive()) {
            return response()->json([
                'ok' => false,
                'message' => 'Akun Anda sedang nonaktif. Hubungi admin madrasah.',
            ], 403);
        }

        /*
         * Hash warisan aplikasi Node.js (scrypt) diganti bcrypt setelah
         * login berhasil, sehingga verifikasi berikutnya tidak lagi butuh Node.
         */
        Passwords::upgradeIfNeeded($user, $data['password']);

        Auth::login($user);
        $request->session()->regenerate();

        /*
         * Catat riwayat login untuk panel "Log Login Pengguna" di beranda
         * admin. Kegagalan pencatatan tidak boleh menggagalkan login.
         */
        try {
            $logId = DB::table('login_logs')->insertGetId([
                'user_id' => $user->id,
                'username' => (string) $user->username,
                'nama' => (string) $user->nama,
                'role' => (string) $user->role,
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr((string) $request->userAgent(), 0, 500),
                'logged_in_at' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $request->session()->put('login_log_id', $logId);
        } catch (\Throwable) {
            // Abaikan: log hanya informasi tambahan.
        }

        return response()->json([
            'ok' => true,
            'user' => Api::userPayload($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $logId = $request->session()->get('login_log_id');

        if ($logId) {
            try {
                DB::table('login_logs')->where('id', $logId)->update([
                    'logged_out_at' => now(),
                    'updated_at' => now(),
                ]);
            } catch (\Throwable) {
                // Abaikan: log hanya informasi tambahan.
            }
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['ok' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        $recaptcha = RecaptchaService::publicConfig();

        if (! $user || ! $user->isActive()) {
            if ($user) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }

            // Cek sesi publik: pengguna tamu bukan error, cukup kembalikan user null
            // beserta konfigurasi reCAPTCHA agar halaman login langsung sinkron.
            return response()->json([
                'ok' => false,
                'user' => null,
                'recaptchaAktif' => $recaptcha['enabled'],
                'recaptchaSiteKey' => $recaptcha['siteKey'],
            ]);
        }

        return response()->json([
            'ok' => true,
            'user' => Api::userPayload($user),
            'recaptchaAktif' => $recaptcha['enabled'],
            'recaptchaSiteKey' => $recaptcha['siteKey'],
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'currentPassword' => ['required', 'string'],
            'newPassword' => ['required', 'string', 'min:6'],
        ], [
            'currentPassword.required' => 'Password saat ini wajib diisi.',
            'newPassword.required' => 'Password baru wajib diisi.',
            'newPassword.min' => 'Password baru minimal 6 karakter.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Passwords::check($data['currentPassword'], $user->getAuthPassword())) {
            return response()->json([
                'ok' => false,
                'message' => 'Password saat ini tidak sesuai.',
            ], 400);
        }

        $user->forceFill(['password_hash' => Hash::make($data['newPassword'])])->save();
        $request->session()->regenerate();
        UserSessions::revoke((int) $user->id, $request->session()->getId());

        return response()->json([
            'ok' => true,
            'message' => 'Password berhasil diperbarui.',
        ]);
    }
}
