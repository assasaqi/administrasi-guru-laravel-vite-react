<?php

namespace App\Support;

use Illuminate\Support\Facades\Hash;

/**
 * Pemeriksa password yang tetap mengenali hash lama hasil aplikasi Node.js
 * (scrypt dengan format "saltHex:hashHex"). Setelah login berhasil, hash
 * lama otomatis diganti menjadi bcrypt Laravel.
 */
final class Passwords
{
    public static function isLegacy(?string $stored): bool
    {
        if (! is_string($stored)) {
            return false;
        }

        return (bool) preg_match('/^[0-9a-f]{32}:[0-9a-f]{128}$/i', $stored);
    }

    public static function check(string $plain, ?string $stored): bool
    {
        if (! is_string($stored) || $stored === '') {
            return false;
        }

        if (self::isLegacy($stored)) {
            return self::verifyLegacyScrypt($plain, $stored);
        }

        try {
            return Hash::check($plain, $stored);
        } catch (\Throwable) {
            return false;
        }
    }

    /**
     * Password lama diverifikasi memakai Node.js karena build PHP ini tidak
     * menyediakan scrypt dengan salt fleksibel. Bila Node.js tidak tersedia,
     * verifikasi gagal dengan aman (akun tetap bisa direset admin).
     */
    public static function verifyLegacyScrypt(string $plain, string $stored): bool
    {
        [$salt, $hash] = explode(':', $stored, 2);

        $script = <<<'JS'
const crypto = require('crypto');
const salt = Buffer.from(process.env.MADRASAH_SALT, 'hex');
const expected = Buffer.from(process.env.MADRASAH_HASH, 'hex');
const derived = crypto.scryptSync(process.env.MADRASAH_PASSWORD, salt, expected.length, { N: 16384, r: 8, p: 1 });
process.stdout.write(derived.equals(expected) ? '1' : '0');
JS;

        $env = getenv();
        $env['MADRASAH_SALT'] = $salt;
        $env['MADRASAH_HASH'] = $hash;
        $env['MADRASAH_PASSWORD'] = $plain;

        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $process = @proc_open(['node', '-e', $script], $descriptors, $pipes, base_path(), $env);
        if (! is_resource($process)) {
            return false;
        }

        fclose($pipes[0]);
        $output = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exit = proc_close($process);

        return $exit === 0 && trim((string) $output) === '1';
    }

    /**
     * Simpan hash baru bila hash lama warisan Node.js atau butuh rehash.
     */
    public static function upgradeIfNeeded(mixed $user, string $plain): void
    {
        $stored = (string) $user->getAuthPassword();

        if ($stored === '' || self::isLegacy($stored) || Hash::needsRehash($stored)) {
            $user->forceFill(['password_hash' => Hash::make($plain)])->save();
        }
    }
}
