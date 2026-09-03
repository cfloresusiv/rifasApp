<?php

namespace App\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Organizer = 'organizer';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrador',
            self::Organizer => 'Organizador',
        };
    }
}
