import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiNotFoundResponse, ApiTags } from '@nestjs/swagger';
import { ActivitiesService } from './activities.service.js';
import { CreateActivityDto } from './dto/create-activity.dto.js';

// The controller only maps HTTP to service calls; all logic lives in the service
@ApiTags('activities')
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  findAll() {
    return this.activities.findAll();
  }

  @Get(':id')
  @ApiNotFoundResponse({ description: 'Activity not found' })
  // ParseIntPipe turns "5" into 5, or answers 400 for "abc"
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.activities.findOne(id);
  }

  @Post() // POST answers 201 Created by default
  create(@Body() dto: CreateActivityDto) {
    return this.activities.create(dto);
  }
}
