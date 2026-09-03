<?php

namespace Tests\Unit;

use App\Services\DrawService;
use PHPUnit\Framework\TestCase;

class DrawServiceTest extends TestCase
{
    public function test_apply_offset_wraps_correctly(): void
    {
        $service = new DrawService();

        $this->assertSame(0, $service->applyOffset(0, 0, 5));
        $this->assertSame(1, $service->applyOffset(0, 1, 5));
        $this->assertSame(0, $service->applyOffset(4, 1, 5));
        $this->assertSame(2, $service->applyOffset(4, 3, 5));
        $this->assertSame(4, $service->applyOffset(4, 5, 5));
    }
}
