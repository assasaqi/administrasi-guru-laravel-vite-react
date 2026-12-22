<?php

namespace App\Support;

/**
 * Kompatibel dengan enkripsi Node.js lama (aes-256-gcm, format iv:tag:data hex)
 * sehingga password guru yang sudah tersimpan tetap bisa dilihat operator.
 */
final class SecretBox
{
    private static function key(): string
    {
        $raw = trim((string) config('madrasah.secret', ''));
        if ($raw === '') {
            throw new \RuntimeException('Kunci enkripsi MADRASAH_SECRET belum dikonfigurasi.');
        }

        return hash('sha256', $raw, true);
    }

    public static function encrypt(string $plain): string
    {
        if ($plain === '') {
            return '';
        }

        $iv = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($plain, 'aes-256-gcm', self::key(), OPENSSL_RAW_DATA, $iv, $tag, '', 16);

        if ($cipher === false) {
            return '';
        }

        return bin2hex($iv).':'.bin2hex($tag).':'.bin2hex($cipher);
    }

    public static function decrypt(string $stored): ?string
    {
        $parts = explode(':', $stored);
        if (count($parts) !== 3) {
            return null;
        }

        [$ivHex, $tagHex, $dataHex] = $parts;
        if ($ivHex === '' || $tagHex === '' || $dataHex === '') {
            return null;
        }

        $iv = hex2bin($ivHex);
        $tag = hex2bin($tagHex);
        $data = hex2bin($dataHex);
        if ($iv === false || $tag === false || $data === false) {
            return null;
        }

        $plain = openssl_decrypt($data, 'aes-256-gcm', self::key(), OPENSSL_RAW_DATA, $iv, $tag);

        return $plain === false ? null : $plain;
    }
}
