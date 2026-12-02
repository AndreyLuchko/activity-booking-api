import { ApiProperty } from '@nestjs/swagger';
import { ActivityType } from '../../generated/prisma/enums.js';

/**
 * One row of GET /reports/activities.
 * A class (not just an interface) so Swagger can describe the response.
 */
export class ActivityReportDto {
  @ApiProperty({ example: 1 })
  activityId!: number;

  @ApiProperty({ example: 'Sunset yacht cruise' })
  title!: string;

  @ApiProperty({ enum: ActivityType, example: ActivityType.yacht })
  type!: ActivityType;

  @ApiProperty({ example: 3, description: 'Number of confirmed bookings' })
  confirmedBookings!: number;

  @ApiProperty({
    example: '600.00',
    description:
      'Sum of price × seats over confirmed bookings, as a string to keep decimal precision',
  })
  revenue!: string;
}
