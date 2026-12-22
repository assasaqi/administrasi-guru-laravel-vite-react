<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'ok' => false,
                'message' => 'Sesi berakhir. Silakan login kembali.',
            ], 401);
        }

        if (! $user->isActive()) {
            return response()->json([
                'ok' => false,
                'message' => 'Akun Anda sedang nonaktif. Hubungi admin madrasah.',
            ], 403);
        }

        if (! $user->isAdmin()) {
            return response()->json([
                'ok' => false,
                'message' => 'Akses ditolak. Khusus operator/admin.',
            ], 403);
        }

        return $next($request);
    }
}
