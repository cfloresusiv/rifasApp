<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Raffle;
use App\Models\Ticket;
use Illuminate\Http\Request;

class PublicRaffleController extends Controller
{
    public function index()
    {
        $raffles = Raffle::query()
            ->where('visibility', 'public')
            ->orderByDesc('id')
            ->get(['id', 'slug', 'title', 'description', 'draw_at', 'ticket_value_amount', 'currency']);

        return response()->json(['raffles' => $raffles]);
    }

    public function show(Raffle $raffle)
    {
        abort_unless($raffle->visibility === 'public', 404);

        $raffle->load([
            'prizes' => fn ($q) => $q->orderBy('prize_order'),
            'students' => fn ($q) => $q->where('active', true)->orderBy('display_name'),
            'students.booklets' => fn ($q) => $q->orderBy('sequence'),
        ]);

        return response()->json(['raffle' => $raffle]);
    }

    public function tickets(Raffle $raffle, Request $request)
    {
        abort_unless($raffle->visibility === 'public', 404);

        $data = $request->validate([
            'booklet_id' => ['nullable', 'integer'],
        ]);

        $query = Ticket::query()
            ->where('raffle_id', $raffle->id)
            ->select(['id', 'student_id', 'booklet_id', 'number', 'status']);

        if (!empty($data['booklet_id'])) {
            $query->where('booklet_id', (int) $data['booklet_id']);
        }

        $tickets = $query
            ->orderBy('booklet_id')
            ->orderBy('number')
            ->get();

        return response()->json(['tickets' => $tickets]);
    }
}
