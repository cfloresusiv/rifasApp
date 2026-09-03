<?php

namespace App\Services;

use App\Models\Prize;
use App\Models\Raffle;
use App\Models\Student;
use App\Models\Ticket;

class DrawService
{
    public function applyOffset(int $rawIndex, int $offset, int $count): int
    {
        if ($count <= 0) {
            throw new \InvalidArgumentException('count must be > 0');
        }

        $normalized = $rawIndex % $count;
        if ($normalized < 0) {
            $normalized += $count;
        }

        $offsetNorm = $offset % $count;
        if ($offsetNorm < 0) {
            $offsetNorm += $count;
        }

        return ($normalized + $offsetNorm) % $count;
    }

    /**
     * @return array{student: Student, ticket: Ticket, rawIndex: int, appliedIndex: int}
     */
    public function drawPrize(Raffle $raffle, Prize $prize, string $seed): array
    {
        $students = Student::query()
            ->where('raffle_id', $raffle->id)
            ->where('active', true)
            ->whereHas('tickets', fn ($q) => $q->where('status', 'paid'))
            ->orderBy('id')
            ->get();

        if ($students->isEmpty()) {
            throw new \RuntimeException('No hay alumnos con números pagados');
        }

        $rawStudentIndex = $this->deterministicIndex($seed.'|student|'.$prize->id, $students->count());
        $student = $students[$rawStudentIndex];

        $tickets = Ticket::query()
            ->where('raffle_id', $raffle->id)
            ->where('student_id', $student->id)
            ->where('status', 'paid')
            ->orderBy('booklet_id')
            ->orderBy('number')
            ->get();

        if ($tickets->isEmpty()) {
            throw new \RuntimeException('El alumno sorteado no tiene números pagados');
        }

        $rawIndex = $this->deterministicIndex($seed.'|ticket|'.$prize->id.'|'.$student->id, $tickets->count());
        $appliedIndex = $this->applyOffset($rawIndex, (int) $prize->al_agua_offset, $tickets->count());

        return [
            'student' => $student,
            'ticket' => $tickets[$appliedIndex],
            'rawIndex' => $rawIndex,
            'appliedIndex' => $appliedIndex,
        ];
    }

    private function deterministicIndex(string $input, int $count): int
    {
        $bytes = hash('sha256', $input, true);
        $num = unpack('N', substr($bytes, 0, 4))[1];

        return (int) ($num % $count);
    }
}
