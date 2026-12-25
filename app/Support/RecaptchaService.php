<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

/**
 * Layanan enkripsi kunci rahasia dan verifikasi token Google reCAPTCHA v2.
 */
final class RecaptchaService
{
    private const VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

    /**
     * Enkripsi ringkas AES-256-GCM agar aman di database dan muat di kolom VARCHAR(255).
     */
    public static function encryptSecret(string $plain): string
    {
        $appKey = (string) config('app.key');
        if ($appKey === '') {
            throw new \RuntimeException('APP_KEY belum dikonfigurasi.');
        }

        $key = hash('sha256', $appKey, true);
        $iv = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
        if ($cipher === false) {
            throw new \RuntimeException('Gagal mengenkripsi kunci rahasia.');
        }

        return 'v1:'.base64_encode($iv.$tag.$cipher);
    }

    public static function decryptSecret(string $stored): ?string
    {
        $trimmed = trim($stored);
        if ($trimmed === '') {
            return null;
        }

        if (! str_starts_with($trimmed, 'v1:')) {
            return null;
        }

        $appKey = (string) config('app.key');
        if ($appKey === '') {
            return null;
        }

        $raw = base64_decode(substr($trimmed, 3), true);
        if ($raw === false || strlen($raw) <= 28) {
            return null;
        }

        $iv = substr($raw, 0, 12);
        $tag = substr($raw, 12, 16);
        $cipher = substr($raw, 28);
        $key = hash('sha256', $appKey, true);

        $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);

        return $plain === false ? null : $plain;
    }

    /**
     * Mengambil konfigurasi publik reCAPTCHA untuk halaman login.
     *
     * @return array{enabled: bool, siteKey: string}
     */
    public static function publicConfig(?object $row = null): array
    {
        if ($row === null) {
            try {
                $row = DB::table('lembaga_profil')->where('id', 1)->first([
                    'recaptcha_aktif',
                    'recaptcha_site_key',
                    'recaptcha_secret_key',
                ]);
            } catch (\Throwable) {
                $row = null;
            }
        }

        $aktif = (bool) ($row->recaptcha_aktif ?? false);
        $siteKey = trim((string) ($row->recaptcha_site_key ?? ''));
        $secretRaw = trim((string) ($row->recaptcha_secret_key ?? ''));
        $enabled = $aktif && $siteKey !== '' && $secretRaw !== '';

        return [
            'enabled' => $enabled,
            'siteKey' => $enabled ? $siteKey : '',
        ];
    }

    /**
     * Memverifikasi respons token Google reCAPTCHA v2 saat login.
     *
     * @return array{ok: bool, status: int, message: string}
     */
    public static function verify(?string $token, ?string $ip = null): array
    {
        try {
            $row = DB::table('lembaga_profil')->where('id', 1)->first([
                'recaptcha_aktif',
                'recaptcha_site_key',
                'recaptcha_secret_key',
            ]);
        } catch (\Throwable) {
            $row = null;
        }

        if (! (bool) ($row->recaptcha_aktif ?? false)) {
            return ['ok' => true, 'status' => 200, 'message' => ''];
        }

        $siteKey = trim((string) ($row->recaptcha_site_key ?? ''));
        $secret = self::decryptSecret((string) ($row->recaptcha_secret_key ?? ''));

        if ($siteKey === '' || $secret === null || trim($secret) === '') {
            return [
                'ok' => false,
                'status' => 422,
                'message' => 'Konfigurasi Google reCAPTCHA belum lengkap. Silakan simpan ulang Site Key dan Secret Key di Pengaturan.',
            ];
        }

        $cleanToken = trim((string) $token);
        if ($cleanToken === '') {
            return [
                'ok' => false,
                'status' => 422,
                'message' => 'Silakan centang verifikasi reCAPTCHA terlebih dahulu.',
            ];
        }

        try {
            $payload = [
                'secret' => $secret,
                'response' => $cleanToken,
            ];
            if ($ip !== null && $ip !== '') {
                $payload['remoteip'] = $ip;
            }

            $response = Http::asForm()
                ->timeout(8)
                ->post(self::VERIFY_URL, $payload);

            if (! $response->successful() || ! (bool) $response->json('success')) {
                return [
                    'ok' => false,
                    'status' => 422,
                    'message' => 'Verifikasi reCAPTCHA gagal atau kedaluwarsa. Silakan centang ulang kotak reCAPTCHA.',
                ];
            }

            return ['ok' => true, 'status' => 200, 'message' => ''];
        } catch (\Throwable) {
            return [
                'ok' => false,
                'status' => 503,
                'message' => 'Gagal menghubungi layanan Google reCAPTCHA. Pastikan server terhubung ke internet lalu coba lagi.',
            ];
        }
    }
}
