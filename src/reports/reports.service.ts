import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivityReportDto } from './dto/activity-report.dto.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Confirmed bookings and revenue per activity.
   * Raw SQL on purpose, so the JOIN / GROUP BY is visible. The status filter sits in the
   * JOIN condition (not in WHERE), so activities without confirmed bookings still appear with 0.
   * $queryRaw is a tagged template: any ${values} would become bind parameters, not string concat.
   */
  activities(): Promise<ActivityReportDto[]> {
    return this.prisma.$queryRaw<ActivityReportDto[]>`
      SELECT
        a.id                                                     AS "activityId",
        a.title                                                  AS "title",
        a.type::text                                             AS "type",
        COUNT(b.id)::int                                         AS "confirmedBookings",
        COALESCE(SUM(a.price * b.seats), 0)::numeric(12, 2)::text AS "revenue"
      FROM activities a
      LEFT JOIN bookings b
        ON b.activity_id = a.id
       AND b.status = 'confirmed'
      GROUP BY a.id
      -- Sort by the number, not by the "revenue" text alias ('90.00' > '200.00' as text)
      ORDER BY COALESCE(SUM(a.price * b.seats), 0) DESC, a.id
    `;
  }
}
