import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { ListBookingsQueryDto } from './dto/list-bookings.query.dto.js';
import { UpdateBookingDto } from './dto/update-booking.dto.js';

// HTTP layer only: the global ValidationPipe checks the DTOs before these
// methods run, and the service throws Nest HTTP exceptions (404/409) itself.
@ApiTags('bookings')
@ApiBadRequestResponse({ description: 'Validation failed' })
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  findAll(@Query() query: ListBookingsQueryDto) {
    return this.bookings.findAll(query);
  }

  @Get(':id')
  @ApiNotFoundResponse({ description: 'Booking not found' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.bookings.findOne(id);
  }

  @Post()
  @ApiNotFoundResponse({ description: 'Activity not found' })
  @ApiConflictResponse({ description: 'Not enough seats or activity inactive' })
  create(@Body() dto: CreateBookingDto) {
    return this.bookings.create(dto);
  }

  @Patch(':id')
  @ApiNotFoundResponse({ description: 'Booking or activity not found' })
  @ApiConflictResponse({ description: 'Not enough seats or activity inactive' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookingDto) {
    return this.bookings.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT) // DELETE has no body to return
  @ApiNoContentResponse({ description: 'Booking deleted' })
  @ApiNotFoundResponse({ description: 'Booking not found' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bookings.remove(id);
  }
}
