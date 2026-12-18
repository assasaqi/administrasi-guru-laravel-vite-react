<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\View\View;
use Illuminate\Http\JsonResponse;

class SpaController extends Controller
{
    /**
     * Semua permintaan non-API dilayani oleh SPA React.
     */
    public function index(): View|JsonResponse
    {
        if (request()->is('api/*')) {
            return response()->json([
                'ok' => false,
                'message' => 'Endpoint tidak ditemukan.',
            ], 404);
        }

        return view('app');
    }
}
