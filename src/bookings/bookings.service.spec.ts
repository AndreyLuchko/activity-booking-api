import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

describe('BookingsService', () => {
  // `tx` is the transaction client that Prisma passes into the $transaction callback
  const tx = {
    $queryRaw: vi.fn(),
    booking: {
      aggregate: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(),
    booking: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  };
  let service: BookingsService;

  // A plain object (not a class instance) that matches CreateBookingDto
  const dto = {
    activityId: 1,
    customerName: 'Olena Koval',
    customerEmail: 'olena@example.com',
    date: '2026-12-15',
    seats: 3,
  } satisfies CreateBookingDto;

  /** Configures the locked activity row and the seats already taken. */
  function givenActivity(
    capacity: number,
    taken: number | null,
    isActive = true,
  ) {
    tx.$queryRaw.mockResolvedValue([{ id: 1, capacity, is_active: isActive }]);
    tx.booking.aggregate.mockResolvedValue({ _sum: { seats: taken } });
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    // Run the callback right away with our fake transaction client
    prisma.$transaction.mockImplementation(
      (cb: (client: typeof tx) => unknown) => cb(tx),
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = moduleRef.get(BookingsService);
  });

  describe('create', () => {
    it('creates booking when seats fit', async () => {
      givenActivity(10, 7);
      const created = { id: 5, ...dto };
      tx.booking.create.mockResolvedValue(created);

      await expect(service.create(dto)).resolves.toBe(created);
      expect(tx.booking.create).toHaveBeenCalledWith({
        data: { ...dto, date: new Date('2026-12-15') },
      });
    });

    it('throws ConflictException when seats exceed what is left', async () => {
      givenActivity(10, 8);

      const promise = service.create(dto);
      await expect(promise).rejects.toBeInstanceOf(ConflictException);
      await expect(promise).rejects.toThrow(
        'Not enough seats for activity 1 on 2026-12-15: 2 left, 3 requested',
      );
      expect(tx.booking.create).not.toHaveBeenCalled();
    });

    it('treats no existing bookings as zero seats taken', async () => {
      givenActivity(3, null);
      tx.booking.create.mockResolvedValue({ id: 1 });

      await expect(service.create(dto)).resolves.toEqual({ id: 1 });
    });

    it('ignores cancelled bookings', async () => {
      givenActivity(10, 0);
      tx.booking.create.mockResolvedValue({ id: 1 });

      await service.create(dto);

      const [args] = tx.booking.aggregate.mock.calls[0];
      expect(args.where.status).toEqual({ not: 'cancelled' });
      expect(args.where.activityId).toBe(1);
      expect(args.where.date).toEqual(new Date('2026-12-15'));
    });

    it('throws NotFoundException for unknown activity', async () => {
      tx.$queryRaw.mockResolvedValue([]);

      await expect(service.create(dto)).rejects.toThrow(
        new NotFoundException('Activity 1 not found'),
      );
      expect(tx.booking.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException for inactive activity', async () => {
      givenActivity(10, 0, false);

      await expect(service.create(dto)).rejects.toThrow(
        new ConflictException('Activity 1 is not active'),
      );
      expect(tx.booking.create).not.toHaveBeenCalled();
    });

    it('locks the activity row', async () => {
      givenActivity(10, 0);
      tx.booking.create.mockResolvedValue({ id: 1 });

      await service.create(dto);

      expect(prisma.$transaction).toHaveBeenCalled();
      // A tagged template passes its static parts as the first argument
      const [strings, ...values] = tx.$queryRaw.mock.calls[0];
      expect(strings.join('?')).toContain('FOR UPDATE');
      expect(values).toEqual([1]);
    });
  });

  describe('findAll', () => {
    it('findAll passes filters, take/skip and returns total', async () => {
      const items = [{ id: 1 }, { id: 2 }];
      prisma.booking.findMany.mockResolvedValue(items);
      prisma.booking.count.mockResolvedValue(42);

      const result = await service.findAll({
        status: 'confirmed',
        activityId: 3,
        limit: 2,
        offset: 10,
      });

      const where = { status: 'confirmed', activityId: 3 };
      expect(prisma.booking.findMany).toHaveBeenCalledWith({
        where,
        orderBy: { id: 'asc' },
        take: 2,
        skip: 10,
      });
      expect(prisma.booking.count).toHaveBeenCalledWith({ where });
      expect(result).toEqual({ items, total: 42, limit: 2, offset: 10 });
    });
  });

  describe('findOne', () => {
    it('returns the booking when it exists', async () => {
      const booking = { id: 7 };
      prisma.booking.findUnique.mockResolvedValue(booking);

      await expect(service.findOne(7)).resolves.toBe(booking);
      expect(prisma.booking.findUnique).toHaveBeenCalledWith({
        where: { id: 7 },
      });
    });

    it('findOne throws NotFoundException', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(service.findOne(99)).rejects.toThrow(
        new NotFoundException('Booking 99 not found'),
      );
    });
  });

  describe('update', () => {
    const existing = {
      id: 5,
      activityId: 1,
      customerName: 'Olena Koval',
      customerEmail: 'olena@example.com',
      date: new Date('2026-12-15'),
      seats: 2,
      status: 'pending',
    };

    it('update excludes the booking own seats', async () => {
      tx.booking.findUnique.mockResolvedValue(existing);
      givenActivity(10, 6);
      tx.booking.update.mockResolvedValue({ ...existing, seats: 4 });

      await expect(service.update(5, { seats: 4 })).resolves.toEqual({
        ...existing,
        seats: 4,
      });

      const [args] = tx.booking.aggregate.mock.calls[0];
      expect(args.where.id).toEqual({ not: 5 });
      expect(args.where.date).toEqual(new Date('2026-12-15'));
      expect(tx.booking.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { seats: 4 },
      });
    });

    it('rejects an update that does not fit', async () => {
      tx.booking.findUnique.mockResolvedValue(existing);
      givenActivity(10, 8);

      await expect(service.update(5, { seats: 3 })).rejects.toThrow(
        'Not enough seats for activity 1 on 2026-12-15: 2 left, 3 requested',
      );
      expect(tx.booking.update).not.toHaveBeenCalled();
    });

    it('re-checks capacity when the date changes', async () => {
      tx.booking.findUnique.mockResolvedValue(existing);
      givenActivity(10, 0);
      tx.booking.update.mockResolvedValue({});

      await service.update(5, { date: '2026-12-20' });

      const [args] = tx.booking.aggregate.mock.calls[0];
      expect(args.where.date).toEqual(new Date('2026-12-20'));
      expect(tx.booking.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { date: new Date('2026-12-20') },
      });
    });

    it('update to cancelled skips capacity check', async () => {
      tx.booking.findUnique.mockResolvedValue(existing);
      tx.booking.update.mockResolvedValue({ ...existing, status: 'cancelled' });

      await service.update(5, { status: 'cancelled', seats: 50 });

      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.booking.update).toHaveBeenCalled();
    });

    it('update from cancelled to pending re-checks capacity', async () => {
      tx.booking.findUnique.mockResolvedValue({
        ...existing,
        status: 'cancelled',
      });
      givenActivity(10, 9);

      await expect(service.update(5, { status: 'pending' })).rejects.toThrow(
        'Not enough seats for activity 1 on 2026-12-15: 1 left, 2 requested',
      );
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.booking.update).not.toHaveBeenCalled();
    });

    it('update of customerName only skips capacity check', async () => {
      tx.booking.findUnique.mockResolvedValue(existing);
      tx.booking.update.mockResolvedValue({
        ...existing,
        customerName: 'O.K.',
      });

      await service.update(5, { customerName: 'O.K.' });

      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.booking.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { customerName: 'O.K.' },
      });
    });

    it('throws NotFoundException for unknown booking', async () => {
      tx.booking.findUnique.mockResolvedValue(null);

      await expect(service.update(99, { seats: 1 })).rejects.toThrow(
        new NotFoundException('Booking 99 not found'),
      );
      expect(tx.booking.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('remove deletes after findOne', async () => {
      prisma.booking.findUnique.mockResolvedValue({ id: 5 });
      prisma.booking.delete.mockResolvedValue({ id: 5 });

      await expect(service.remove(5)).resolves.toBeUndefined();
      expect(prisma.booking.delete).toHaveBeenCalledWith({ where: { id: 5 } });
    });

    it('remove of unknown id throws NotFoundException', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);

      await expect(service.remove(99)).rejects.toThrow(
        new NotFoundException('Booking 99 not found'),
      );
      expect(prisma.booking.delete).not.toHaveBeenCalled();
    });
  });
});
