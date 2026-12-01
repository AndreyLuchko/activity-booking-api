import { Injectable, NotFoundException } from '@nestjs/common';
import type { Activity } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateActivityDto } from './dto/create-activity.dto.js';

@Injectable()
export class ActivitiesService {
  // Dependency injection: Nest sees the PrismaService type and passes the shared instance
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<Activity[]> {
    return this.prisma.activity.findMany({ orderBy: { id: 'asc' } });
  }

  async findOne(id: number): Promise<Activity> {
    const activity = await this.prisma.activity.findUnique({ where: { id } });
    if (!activity) {
      // Nest turns this exception into an HTTP 404 response
      throw new NotFoundException(`Activity ${id} not found`);
    }
    return activity;
  }

  create(dto: CreateActivityDto): Promise<Activity> {
    return this.prisma.activity.create({ data: dto });
  }
}
