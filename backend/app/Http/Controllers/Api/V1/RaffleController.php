<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Models\Booklet;
use App\Models\Prize;
use App\Models\Raffle;
use App\Models\Student;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RaffleController extends Controller
{
    public function index(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $query = Raffle::query()->orderByDesc('id');

        if (!$user->isAdmin()) {
            $query->where('owner_user_id', $user->id);
        }

        $raffles = $query->with('owner:id,name,email')->get();

        return response()->json(['raffles' => $raffles]);
    }

    public function store(Request $request)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();

        $data = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string'],
            'visibility' => ['required', 'in:public,private'],
            'draw_at' => ['required', 'date'],
            'ticket_value_amount' => ['required', 'integer', 'min:1'],
            'currency' => ['nullable', 'string', 'size:3'],
            'reserve_ttl_minutes' => ['nullable', 'integer', 'min:1', 'max:1440'],
        ]);

        $slugBase = Str::slug($data['title']);
        $slug = $slugBase;
        $i = 1;
        while (Raffle::query()->where('slug', $slug)->exists()) {
            $i++;
            $slug = $slugBase.'-'.$i;
        }

        $raffle = Raffle::create([
            ...$data,
            'owner_user_id' => $user->id,
            'slug' => $slug,
            'currency' => $data['currency'] ?? 'CLP',
            'reserve_ttl_minutes' => $data['reserve_ttl_minutes'] ?? 60,
        ]);

        return response()->json(['raffle' => $raffle], 201);
    }

    public function show(Raffle $raffle, Request $request)
    {
        $this->authorize('view', $raffle);

        $raffle->load([
            'students.booklets',
            'students.booklets.tickets' => fn ($q) => $q->select('id', 'booklet_id', 'number', 'status'),
            'prizes' => fn ($q) => $q->orderBy('prize_order'),
            'reservations' => fn ($q) => $q->where('status', 'active')->orWhere('status', 'confirmed'),
            'payments' => fn ($q) => $q->orderByDesc('id'),
            'payments.reservation',
        ]);

        return response()->json(['raffle' => $raffle]);
    }

    public function update(Raffle $raffle, Request $request)
    {
        $this->authorize('update', $raffle);

        $data = $request->validate([
            'title' => ['sometimes', 'string', 'max:140'],
            'description' => ['sometimes', 'nullable', 'string'],
            'visibility' => ['sometimes', 'in:public,private'],
            'draw_at' => ['sometimes', 'date'],
            'ticket_value_amount' => ['sometimes', 'integer', 'min:1'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'reserve_ttl_minutes' => ['sometimes', 'integer', 'min:1', 'max:1440'],
        ]);

        $raffle->fill($data);
        $raffle->save();

        return response()->json(['raffle' => $raffle]);
    }

    public function destroy(Raffle $raffle, Request $request)
    {
        $this->authorize('update', $raffle);

        $raffle->delete();

        return response()->json(['ok' => true]);
    }

    public function addStudent(Raffle $raffle, Request $request)
    {
        $this->authorize('manageStudents', $raffle);

        $data = $request->validate([
            'display_name' => ['required', 'string', 'max:120'],
        ]);

        $student = Student::create([
            'raffle_id' => $raffle->id,
            'display_name' => $data['display_name'],
            'active' => true,
        ]);

        return response()->json(['student' => $student], 201);
    }

    public function addBooklet(Student $student, Request $request)
    {
        /** @var \App\Models\User $user */
        $user = $request->user();
        $raffle = $student->raffle()->firstOrFail();
        abort_unless($user->can('manageBooklets', $raffle), 403);

        $data = $request->validate([
            'ticket_count' => ['required', 'integer', 'min:1', 'max:10000'],
            'label' => ['nullable', 'string', 'max:120'],
        ]);

        $result = DB::transaction(function () use ($raffle, $student, $data) {
            $sequence = (int) (Booklet::query()
                ->where('student_id', $student->id)
                ->max('sequence') ?? 0) + 1;

            $label = $data['label'] ?? ($student->display_name.' '.$sequence);

            $booklet = Booklet::create([
                'raffle_id' => $raffle->id,
                'student_id' => $student->id,
                'sequence' => $sequence,
                'label' => $label,
            ]);

            $tickets = [];
            for ($n = 1; $n <= (int) $data['ticket_count']; $n++) {
                $tickets[] = [
                    'raffle_id' => $raffle->id,
                    'student_id' => $student->id,
                    'booklet_id' => $booklet->id,
                    'number' => $n,
                    'value_amount' => $raffle->ticket_value_amount,
                    'status' => TicketStatus::Available->value,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            }

            Ticket::query()->insert($tickets);

            return $booklet->loadCount('tickets');
        });

        return response()->json(['booklet' => $result], 201);
    }

    public function addPrize(Raffle $raffle, Request $request)
    {
        $this->authorize('managePrizes', $raffle);

        $data = $request->validate([
            'prize_order' => ['required', 'integer', 'min:1'],
            'title' => ['required', 'string', 'max:140'],
            'description' => ['nullable', 'string'],
            'al_agua_offset' => ['required', 'integer', 'min:0', 'max:50'],
        ]);

        $prize = Prize::create([
            'raffle_id' => $raffle->id,
            ...$data,
        ]);

        return response()->json(['prize' => $prize], 201);
    }
}
