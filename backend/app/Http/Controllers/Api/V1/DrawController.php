<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Draw;
use App\Models\DrawResult;
use App\Models\Raffle;
use App\Services\DrawService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DrawController extends Controller
{
    public function run(Raffle $raffle, Request $request, DrawService $drawService)
    {
        $this->authorize('runDraws', $raffle);

        $data = $request->validate([
            'seed' => ['nullable', 'string', 'max:120'],
        ]);

        $seed = $data['seed'] ?? Str::uuid()->toString();

        $draw = DB::transaction(function () use ($raffle, $request, $seed, $drawService) {
            /** @var \App\Models\User $user */
            $user = $request->user();

            $draw = Draw::create([
                'raffle_id' => $raffle->id,
                'executed_by_user_id' => $user->id,
                'seed' => $seed,
                'created_at' => now(),
            ]);

            $prizes = $raffle->prizes()->orderBy('prize_order')->get();
            foreach ($prizes as $prize) {
                $pick = $drawService->drawPrize($raffle, $prize, $seed);

                DrawResult::create([
                    'draw_id' => $draw->id,
                    'prize_id' => $prize->id,
                    'student_id' => $pick['student']->id,
                    'booklet_id' => $pick['ticket']->booklet_id,
                    'ticket_id' => $pick['ticket']->id,
                    'raw_index' => $pick['rawIndex'],
                    'applied_offset' => (int) $prize->al_agua_offset,
                    'created_at' => now(),
                ]);
            }

            return $draw;
        });

        $draw->load(['results.prize', 'results.student', 'results.ticket']);

        return response()->json(['draw' => $draw]);
    }
}
