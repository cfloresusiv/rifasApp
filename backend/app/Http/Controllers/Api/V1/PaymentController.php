<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PaymentStatus;
use App\Enums\ReservationStatus;
use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\PaymentItem;
use App\Models\Reservation;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentController extends Controller
{
    public function storeFromReservation(Reservation $reservation, Request $request)
    {
        $data = $request->validate([
            'reference' => ['nullable', 'string', 'max:140'],
        ]);

        if ($reservation->status !== ReservationStatus::Active->value || $reservation->expires_at->isPast()) {
            throw new BusinessException('Reserva expirada');
        }

        $payment = DB::transaction(function () use ($reservation, $data) {
            $reservation->load('items');
            $ticketIds = $reservation->items->pluck('ticket_id')->all();

            $payment = Payment::create([
                'raffle_id' => $reservation->raffle_id,
                'reservation_id' => $reservation->id,
                'method' => 'deposit',
                'reference' => $data['reference'] ?? null,
                'status' => PaymentStatus::Pending->value,
            ]);

            $items = array_map(fn ($ticketId) => [
                'payment_id' => $payment->id,
                'ticket_id' => $ticketId,
                'created_at' => now(),
                'updated_at' => now(),
            ], $ticketIds);

            PaymentItem::query()->insert($items);

            return $payment;
        });

        return response()->json(['payment' => $payment], 201);
    }

    public function validatePayment(Payment $payment, Request $request)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();
        abort_unless($user->can('validatePayments', $payment->raffle), 403);

        $result = DB::transaction(function () use ($payment, $user) {
            $payment->load(['items', 'reservation']);

            if ($payment->status === PaymentStatus::Validated->value) {
                return $payment;
            }

            $ticketIds = $payment->items->pluck('ticket_id')->all();

            Ticket::query()
                ->whereIn('id', $ticketIds)
                ->lockForUpdate()
                ->update([
                    'status' => TicketStatus::Paid->value,
                    'reserved_until' => null,
                    'updated_at' => now(),
                ]);

            if ($payment->reservation) {
                $payment->reservation->update(['status' => ReservationStatus::Confirmed->value]);
            }

            $payment->update([
                'status' => PaymentStatus::Validated->value,
                'validated_by_user_id' => $user->id,
                'validated_at' => now(),
            ]);

            return $payment;
        });

        return response()->json(['payment' => $result]);
    }
}
