<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\Api;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LoginLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $limit = (int) $request->query('limit', 20);
        $limit = max(1, min($limit, 100));

        $items = DB::table('login_logs')
            ->orderByDesc('logged_in_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'userId' => $row->user_id !== null ? (int) $row->user_id : null,
                'username' => (string) $row->username,
                'nama' => (string) $row->nama,
                'role' => Api::parseRole($row->role),
                'ipAddress' => $row->ip_address !== null ? (string) $row->ip_address : null,
                'loggedInAt' => (string) $row->logged_in_at,
                'loggedOutAt' => $row->logged_out_at !== null ? (string) $row->logged_out_at : null,
            ])
            ->all();

        return response()->json([
            'ok' => true,
            'items' => $items,
            'total' => DB::table('login_logs')->count(),
        ]);
    }
}
