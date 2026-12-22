<?php

use App\Http\Middleware\EnsureActiveUser;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(SecurityHeaders::class);
        $middleware->alias([
            'active' => EnsureActiveUser::class,
            'admin' => EnsureAdmin::class,
        ]);

        /*
         * Endpoint API tidak boleh di-redirect ke halaman login; SPA
         * menangani 401 sendiri.
         */
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/login');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        /*
         * Frontend memakai kontrak { ok: false, message } untuk semua error,
         * jadi error validasi dirapikan menjadi satu pesan yang bisa
         * langsung ditampilkan di form.
         */
        $exceptions->render(function (ValidationException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            $message = collect($e->errors())->flatten()->first() ?: 'Data yang dikirim tidak valid.';

            return response()->json([
                'ok' => false,
                'message' => $message,
                'errors' => $e->errors(),
            ], 422);
        });

        /*
         * Semua respons API memakai bentuk { ok, message } agar SPA dapat
         * menampilkan pesan berbahasa Indonesia.
         */
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'ok' => false,
                'message' => 'Sesi berakhir. Silakan login kembali.',
            ], 401);
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if (! $request->is('api/*') && ! $request->expectsJson()) {
                return null;
            }

            return response()->json([
                'ok' => false,
                'message' => 'Terlalu banyak percobaan. Coba lagi beberapa saat.',
            ], 429);
        });

        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            return response()->json([
                'ok' => false,
                'message' => 'Endpoint tidak ditemukan.',
            ], 404);
        });
    })->create();
