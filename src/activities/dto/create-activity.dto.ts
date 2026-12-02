import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ActivityType } from '../../generated/prisma/enums.js';

/**
 * Request body for POST /activities.
 * The decorators are validation rules; ValidationPipe checks them before the controller runs.
 */
export class CreateActivityDto {
  @ApiProperty({ example: 'Sunset yacht cruise' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ enum: ActivityType, example: ActivityType.yacht })
  @IsEnum(ActivityType)
  type: ActivityType;

  @ApiProperty({
    example: 120.5,
    description: 'Price per seat, max 2 decimal places',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiProperty({ example: 10, description: 'Seats available per day' })
  @IsInt()
  @Min(1)
  capacity: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
