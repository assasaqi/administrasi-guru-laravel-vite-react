<?php

return [
    /*
     * Kunci enkripsi password guru yang bisa dilihat operator.
     * Dibuat kompatibel dengan aplikasi Node.js sebelumnya: default memakai
     * DB_PASSWORD, sehingga data lama tetap dapat didekripsi.
     */
    'secret' => env('MADRASAH_SECRET', env('DB_PASSWORD', 'madrasah-default-key')),

    /*
     * Akun operator yang dibuat seeder saat database masih kosong.
     * Ubah lewat .env sebelum menjalankan db:seed di server produksi.
     */
    'seed_admin_username' => env('SEED_ADMIN_USERNAME', 'admin'),
    'seed_admin_password' => env('SEED_ADMIN_PASSWORD', 'admin123'),

    'timezone' => env('APP_TIMEZONE', 'Asia/Jakarta'),
];
