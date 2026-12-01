import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { BookingStatus } from '../../generated/prisma/enums.js';

/** Request body for POST /bookings. */
export class CreateBookingDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  activityId: number;

  @ApiProperty({ example: 'Olena Koval' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  customerName: string;

  @ApiProperty({ example: 'olena@example.com' })
  @IsEmail()
  customerEmail: string;

  @ApiProperty({
    example: '2026-12-15',
    description: 'Day of the activity, YYYY-MM-DD',
  })
  // strict: rejects impossible dates like 2026-02-30; Matches: rejects full timestamps
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in YYYY-MM-DD format',
  })
  date: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  seats: number;

  @ApiPropertyOptional({ enum: BookingStatus, default: BookingStatus.pending })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;
}
