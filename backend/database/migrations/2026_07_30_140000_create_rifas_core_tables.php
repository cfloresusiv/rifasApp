<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('raffles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('owner_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('slug')->unique();
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('visibility')->default('private');
            $table->timestampTz('draw_at');
            $table->integer('ticket_value_amount');
            $table->string('currency', 3)->default('CLP');
            $table->integer('reserve_ttl_minutes')->default(60);
            $table->timestampsTz();
        });

        Schema::create('students', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->string('display_name');
            $table->boolean('active')->default(true);
            $table->timestampsTz();
        });

        Schema::create('booklets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->integer('sequence');
            $table->string('label')->nullable();
            $table->timestampsTz();

            $table->unique(['student_id', 'sequence']);
        });

        Schema::create('tickets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignId('booklet_id')->constrained('booklets')->cascadeOnDelete();
            $table->integer('number');
            $table->integer('value_amount');
            $table->string('status')->default('available');
            $table->timestampTz('reserved_until')->nullable();
            $table->timestampsTz();

            $table->unique(['booklet_id', 'number']);
            $table->index(['raffle_id', 'status']);
            $table->index(['raffle_id', 'student_id']);
        });

        Schema::create('prizes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->integer('prize_order');
            $table->string('title');
            $table->text('description')->nullable();
            $table->integer('al_agua_offset')->default(0);
            $table->timestampsTz();

            $table->unique(['raffle_id', 'prize_order']);
        });

        Schema::create('reservations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->string('buyer_name');
            $table->string('buyer_email')->nullable();
            $table->string('buyer_phone')->nullable();
            $table->string('status')->default('active');
            $table->timestampTz('expires_at');
            $table->timestampsTz();

            $table->index(['raffle_id', 'status']);
        });

        Schema::create('reservation_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('reservation_id')->constrained('reservations')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->timestampsTz();

            $table->unique(['reservation_id', 'ticket_id']);
            $table->index(['ticket_id']);
        });

        Schema::create('payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->foreignId('reservation_id')->nullable()->constrained('reservations')->nullOnDelete();
            $table->string('method')->default('deposit');
            $table->string('reference')->nullable();
            $table->string('status')->default('pending');
            $table->string('proof_path')->nullable();
            $table->foreignId('validated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('validated_at')->nullable();
            $table->timestampsTz();

            $table->index(['raffle_id', 'status']);
        });

        Schema::create('payment_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payment_id')->constrained('payments')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->timestampsTz();

            $table->unique(['payment_id', 'ticket_id']);
            $table->index(['ticket_id']);
        });

        Schema::create('draws', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('raffle_id')->constrained('raffles')->cascadeOnDelete();
            $table->foreignId('executed_by_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('seed');
            $table->timestampTz('created_at');

            $table->index(['raffle_id', 'created_at']);
        });

        Schema::create('draw_results', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('draw_id')->constrained('draws')->cascadeOnDelete();
            $table->foreignId('prize_id')->constrained('prizes')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignId('booklet_id')->constrained('booklets')->cascadeOnDelete();
            $table->foreignId('ticket_id')->constrained('tickets')->cascadeOnDelete();
            $table->integer('raw_index');
            $table->integer('applied_offset');
            $table->timestampTz('created_at');

            $table->unique(['draw_id', 'prize_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('draw_results');
        Schema::dropIfExists('draws');
        Schema::dropIfExists('payment_items');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('reservation_items');
        Schema::dropIfExists('reservations');
        Schema::dropIfExists('prizes');
        Schema::dropIfExists('tickets');
        Schema::dropIfExists('booklets');
        Schema::dropIfExists('students');
        Schema::dropIfExists('raffles');
    }
};
