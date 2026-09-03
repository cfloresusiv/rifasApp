<?php

namespace App\Policies;

use App\Models\Raffle;
use App\Models\User;

class RafflePolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function update(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function manageStudents(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function managePrizes(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function manageBooklets(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function validatePayments(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }

    public function runDraws(User $user, Raffle $raffle): bool
    {
        return $user->isAdmin() || $user->id === $raffle->owner_user_id;
    }
}
