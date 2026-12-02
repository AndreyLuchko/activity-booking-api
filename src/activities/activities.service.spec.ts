import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivitiesService } from './activities.service.js';

describe('ActivitiesService', () => {
  const prisma = {
    activity: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  };
  let service: ActivitiesService;

  beforeEach(async () => {
    vi.resetAllMocks();
    // Nest testing module: the same DI container as the real app,
    // but PrismaService is replaced with our fake object
    const moduleRef = await Test.createTestingModule({
      providers: [
        ActivitiesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(ActivitiesService);
  });

  it('findOne returns the activity when it exists', async () => {
    const activity = { id: 1, title: 'Sunset yacht cruise' };
    prisma.activity.findUnique.mockResolvedValue(activity);

    await expect(service.findOne(1)).resolves.toBe(activity);
    expect(prisma.activity.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
    });
  });

  it('findOne throws NotFoundException when the activity does not exist', async () => {
    prisma.activity.findUnique.mockResolvedValue(null);

    await expect(service.findOne(42)).rejects.toThrow(
      new NotFoundException('Activity 42 not found'),
    );
  });
});
