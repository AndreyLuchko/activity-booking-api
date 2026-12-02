import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ActivitiesModule } from './activities/activities.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';

@Module({
  imports: [
    // Reads .env into ConfigService. Real environment variables win over .env.
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    ActivitiesModule,
    BookingsModule,
    ReportsModule,
  ],
})
export class AppModule {}
