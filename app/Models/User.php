<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

class User extends Authenticatable
{
    protected $table = 'users';

    public $timestamps = false;

    protected $fillable = [
        'username',
        'password_hash',
        'nama',
        'mapel',
        'role',
        'jabatan',
        'status',
    ];

    protected $hidden = [
        'password_hash',
    ];

    /**
     * Aplikasi lama menyimpan hash pada kolom password_hash.
     */
    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isActive(): bool
    {
        return $this->status === 'Aktif';
    }
}
