<?php

/*
|--------------------------------------------------------------------------
| Front controller untuk cPanel (aplikasi di luar public_html)
|--------------------------------------------------------------------------
| Gunakan file ini HANYA bila document root tidak bisa diarahkan ke folder
| "public" milik Laravel. Salin isi folder public/ ke public_html, lalu ganti
| index.php dengan file ini.
|
| Default di bawah mengasumsikan struktur:
|   /home/USERNAME/administrasi-guru   <- aplikasi Laravel
|   /home/USERNAME/public_html         <- document root
|
| Ubah $appDir bila nama/lokasi folder aplikasi berbeda.
*/

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

$appDir = dirname(__DIR__).'/administrasi-guru';

if (file_exists($maintenance = $appDir.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $appDir.'/vendor/autoload.php';

(require_once $appDir.'/bootstrap/app.php')
    ->handleRequest(Request::capture());
