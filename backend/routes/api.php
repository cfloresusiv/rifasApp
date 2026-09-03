<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DrawController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\PublicRaffleController;
use App\Http\Controllers\Api\V1\RaffleController;
use App\Http\Controllers\Api\V1\ReservationController;
use App\Http\Controllers\Api\V1\UserController;

Route::prefix('v1')->group(function (): void {
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:5,1');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);

        Route::get('/raffles', [RaffleController::class, 'index']);
        Route::post('/raffles', [RaffleController::class, 'store']);
        Route::get('/raffles/{raffle}', [RaffleController::class, 'show']);
        Route::patch('/raffles/{raffle}', [RaffleController::class, 'update']);
        Route::delete('/raffles/{raffle}', [RaffleController::class, 'destroy']);

        Route::post('/raffles/{raffle}/students', [RaffleController::class, 'addStudent']);
        Route::post('/students/{student}/booklets', [RaffleController::class, 'addBooklet']);
        Route::post('/raffles/{raffle}/prizes', [RaffleController::class, 'addPrize']);

        Route::post('/payments/{payment}/validate', [PaymentController::class, 'validatePayment']);
        Route::post('/raffles/{raffle}/draws', [DrawController::class, 'run']);

        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::patch('/users/{user}/role', [UserController::class, 'updateRole']);
    });

    Route::get('/public/raffles', [PublicRaffleController::class, 'index']);
    Route::get('/public/raffles/{raffle:slug}', [PublicRaffleController::class, 'show']);
    Route::get('/public/raffles/{raffle:slug}/tickets', [PublicRaffleController::class, 'tickets']);
    Route::post('/public/raffles/{raffle:slug}/reservations', [ReservationController::class, 'store']);
    Route::post('/public/reservations/{reservation}/payments', [PaymentController::class, 'storeFromReservation']);
});
