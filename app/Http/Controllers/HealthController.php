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
                'timestamp' => now()->toIso8601String(),
            ]);
        } catch (\Throwable) {
            return response()->json(['ok' => false], 503);
        }
    }
}
