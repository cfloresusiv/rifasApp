<?php

namespace App\Enums;

enum TicketStatus: string
{
    case Available = 'available';
    case Reserved = 'reserved';
    case Paid = 'paid';
    case Blocked = 'blocked';

    public function label(): string
    {
        return match ($this) {
            self::Available => 'Disponible',
            self::Reserved => 'Reservado',
            self::Paid => 'Pagado',
            self::Blocked => 'Bloqueado',
        };
    }
}
