<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        try {
            DB::select('SELECT 1');

            return response()->json([
                'ok' => true,
                'db' => DB::connection()->getDriverName(),
                'timestamp' => now()->toIso8601String(),
            ]);
        } catch (\Throwable) {
            return response()->json(['ok' => false, 'db' => 'disconnected'], 503);
        }
    }
}
