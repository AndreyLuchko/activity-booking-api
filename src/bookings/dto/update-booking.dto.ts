import { PartialType } from '@nestjs/swagger';
import { CreateBookingDto } from './create-booking.dto.js';

/**
 * Request body for PATCH /bookings/:id.
 * PartialType copies every field from CreateBookingDto as optional,
 * keeping both the validation rules and the Swagger docs.
 */
export class UpdateBookingDto extends PartialType(CreateBookingDto) {}
