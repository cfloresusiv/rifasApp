<?php

namespace Database\Seeders;

use App\Enums\TicketStatus;
use App\Models\Booklet;
use App\Models\Prize;
use App\Models\Raffle;
use App\Models\Student;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $admin = User::query()->firstOrCreate(
            ['email' => 'admin@rifas.local'],
            [
                'name' => 'Admin',
                'password' => Hash::make('password'),
                'role' => 'admin',
            ],
        );

        User::query()->firstOrCreate(
            ['email' => 'organizador@rifas.local'],
            [
                'name' => 'Organizador Demo',
                'password' => Hash::make('password'),
                'role' => 'organizer',
            ],
        );

        $raffle = Raffle::query()->firstOrCreate(
            ['slug' => 'rifa-curso-demo'],
            [
                'owner_user_id' => $admin->id,
                'title' => 'Rifa Curso (Demo)',
                'description' => 'Rifa de ejemplo para pruebas locales',
                'visibility' => 'public',
                'draw_at' => now()->addDays(7),
                'ticket_value_amount' => 1000,
                'currency' => 'CLP',
                'reserve_ttl_minutes' => 60,
            ],
        );

        $students = collect(['Leon', 'Rafa'])->map(function (string $name) use ($raffle) {
            return Student::query()->firstOrCreate(
                ['raffle_id' => $raffle->id, 'display_name' => $name],
                ['active' => true],
            );
        });

        foreach ($students as $student) {
            $booklet = Booklet::query()->firstOrCreate(
                ['student_id' => $student->id, 'sequence' => 1],
                [
                    'raffle_id' => $raffle->id,
                    'label' => $student->display_name.' 1',
                ],
            );

            if (!Ticket::query()->where('booklet_id', $booklet->id)->exists()) {
                $tickets = [];
                for ($n = 1; $n <= 20; $n++) {
                    $tickets[] = [
                        'raffle_id' => $raffle->id,
                        'student_id' => $student->id,
                        'booklet_id' => $booklet->id,
                        'number' => $n,
                        'value_amount' => $raffle->ticket_value_amount,
                        'status' => $n <= 3 ? TicketStatus::Paid->value : TicketStatus::Available->value,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ];
                }
                Ticket::query()->insert($tickets);
            }
        }

        Prize::query()->firstOrCreate(
            ['raffle_id' => $raffle->id, 'prize_order' => 1],
            [
                'title' => 'Premio 1 (Demo)',
                'description' => 'Ejemplo con 2 al agua',
                'al_agua_offset' => 2,
            ],
        );
    }
}
