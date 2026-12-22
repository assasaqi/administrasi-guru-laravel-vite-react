<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Pencabutan sesi database milik pengguna tertentu (mis. saat akun
 * dinonaktifkan, dihapus, password direset admin, atau ganti password).
 */
final class UserSessions
{
    public static function revoke(int $userId, ?string $exceptSessionId = null): void
    {
        if (config('session.driver') !== 'database') {
            return;
        }

        $table = (string) config('session.table', 'sessions');
        if ($table === '') {
            return;
        }

        try {
            $query = DB::connection(config('session.connection'))
                ->table($table)
                ->where('user_id', $userId);

            if ($exceptSessionId !== null && $exceptSessionId !== '') {
                $query->where('id', '!=', $exceptSessionId);
            }

            $query->delete();
        } catch (\Throwable) {
            // Abaikan bila tabel sesi belum tersedia (mis. lingkungan pengujian tertentu).
        }
    }
}
