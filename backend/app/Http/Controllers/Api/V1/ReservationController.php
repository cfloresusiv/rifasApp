<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\ReservationStatus;
use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Models\Raffle;
use App\Models\Reservation;
use App\Models\ReservationItem;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReservationController extends Controller
{
    public function store(Raffle $raffle, Request $request)
    {
        abort_unless($raffle->visibility === 'public', 404);

        $data = $request->validate([
            'buyer_name' => ['required', 'string', 'max:120'],
            'buyer_email' => ['nullable', 'email', 'max:180'],
            'buyer_phone' => ['nullable', 'string', 'max:30'],
            'ticket_ids' => ['required', 'array', 'min:1', 'max:50'],
            'ticket_ids.*' => ['required', 'integer'],
        ]);

        $ttlMinutes = (int) ($raffle->reserve_ttl_minutes ?? 60);
        $now = now();
        $expiresAt = $now->copy()->addMinutes($ttlMinutes);

        $reservation = DB::transaction(function () use ($raffle, $data, $now, $expiresAt) {
            $tickets = Ticket::query()
                ->where('raffle_id', $raffle->id)
                ->whereIn('id', $data['ticket_ids'])
                ->lockForUpdate()
                ->get();

            if ($tickets->count() !== count($data['ticket_ids'])) {
                throw new BusinessException('Algunos números no existen');
            }

            foreach ($tickets as $ticket) {
                if ($ticket->status === TicketStatus::Paid->value || $ticket->status === TicketStatus::Blocked->value) {
                    throw new BusinessException('Algunos números ya no están disponibles');
                }

                if ($ticket->status === TicketStatus::Reserved->value && $ticket->reserved_until && $ticket->reserved_until->isFuture()) {
                    throw new BusinessException('Algunos números están reservados');
                }
            }

            $reservation = Reservation::create([
                'raffle_id' => $raffle->id,
                'buyer_name' => $data['buyer_name'],
                'buyer_email' => $data['buyer_email'] ?? null,
                'buyer_phone' => $data['buyer_phone'] ?? null,
                'status' => ReservationStatus::Active->value,
                'expires_at' => $expiresAt,
            ]);

            Ticket::query()
                ->whereIn('id', $tickets->pluck('id'))
                ->update([
                    'status' => TicketStatus::Reserved->value,
                    'reserved_until' => $expiresAt,
                    'updated_at' => $now,
                ]);

            $items = $tickets->map(fn ($t) => [
                'reservation_id' => $reservation->id,
                'ticket_id' => $t->id,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all();

            ReservationItem::query()->insert($items);

            return $reservation;
        });

        return response()->json(['reservation' => $reservation], 201);
    }
}
