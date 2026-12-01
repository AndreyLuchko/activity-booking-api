import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ActivityReportDto } from './dto/activity-report.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('activities')
  @ApiOkResponse({ type: ActivityReportDto, isArray: true })
  activities(): Promise<ActivityReportDto[]> {
    return this.reports.activities();
  }
}
