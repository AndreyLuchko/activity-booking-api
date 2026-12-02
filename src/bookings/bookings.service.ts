import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { ListBookingsQueryDto } from './dto/list-bookings.query.dto.js';
import { UpdateBookingDto } from './dto/update-booking.dto.js';

/** What the capacity check needs to know about the booking being saved. */
interface CapacityCheck {
  activityId: number;
  date: Date;
  seats: number;
  /** On update: leave the booking's own current seats out of the sum. */
  excludeBookingId?: number;
}

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateBookingDto): Promise<Booking> {
    const date = toDate(dto.date);
    // Check and insert in one transaction, so the lock lives until the insert is committed
    return this.prisma.$transaction(async (tx) => {
      await this.assertCapacity(tx, {
        activityId: dto.activityId,
        date,
        seats: dto.seats,
      });
      return tx.booking.create({
        data: {
          activityId: dto.activityId,
          customerName: dto.customerName,
          customerEmail: dto.customerEmail,
          date,
          seats: dto.seats,
          status: dto.status,
        },
      });
    });
  }

  async findAll(q: ListBookingsQueryDto): Promise<{
    items: Booking[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const where: Prisma.BookingWhereInput = {
      status: q.status,
      activityId: q.activityId,
    };
    // Two independent queries: one page of rows and the total count for pagination
    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: { id: 'asc' },
        take: q.limit,
        skip: q.offset,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items, total, limit: q.limit, offset: q.offset };
  }

  async findOne(id: number): Promise<Booking> {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    if (!booking) {
      throw new NotFoundException(`Booking ${id} not found`);
    }
    return booking;
  }

  update(id: number, dto: UpdateBookingDto): Promise<Booking> {
    const data = {
      activityId: dto.activityId,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail,
      date: dto.date ? toDate(dto.date) : undefined,
      seats: dto.seats,
      status: dto.status,
    };

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(`Booking ${id} not found`);
      }

      // The booking as it will look after the update
      const next = {
        activityId: data.activityId ?? existing.activityId,
        date: data.date ?? existing.date,
        seats: data.seats ?? existing.seats,
        status: data.status ?? existing.status,
      };

      const takesSeats = next.status !== 'cancelled';
      const seatsChanged =
        next.activityId !== existing.activityId ||
        next.date.getTime() !== existing.date.getTime() ||
        next.seats !== existing.seats ||
        existing.status === 'cancelled';

      // Cancelling or renaming never needs a free seat, so it is never blocked
      if (takesSeats && seatsChanged) {
        await this.assertCapacity(tx, { ...next, excludeBookingId: id });
      }

      return tx.booking.update({ where: { id }, data: stripUndefined(data) });
    });
  }

  async remove(id: number): Promise<void> {
    await this.findOne(id);
    await this.prisma.booking.delete({ where: { id } });
  }

  /**
   * Throws unless the activity exists, is active and has `seats` free on `date`.
   * Must run inside a transaction: FOR UPDATE locks the activity row, so two
   * parallel requests for the same activity check the seats one after another.
   */
  private async assertCapacity(
    tx: Prisma.TransactionClient,
    { activityId, date, seats, excludeBookingId }: CapacityCheck,
  ): Promise<void> {
    const rows = await tx.$queryRaw<
      { id: number; capacity: number; is_active: boolean }[]
    >`SELECT id, capacity, is_active FROM activities WHERE id = ${activityId} FOR UPDATE`;

    const activity = rows[0];
    if (!activity) {
      throw new NotFoundException(`Activity ${activityId} not found`);
    }
    if (!activity.is_active) {
      throw new ConflictException(`Activity ${activityId} is not active`);
    }

    const { _sum } = await tx.booking.aggregate({
      _sum: { seats: true },
      where: {
        activityId,
        date,
        status: { not: 'cancelled' },
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
      },
    });
    const taken = _sum.seats ?? 0;

    if (taken + seats > activity.capacity) {
      const left = Math.max(activity.capacity - taken, 0);
      throw new ConflictException(
        `Not enough seats for activity ${activityId} on ${formatDate(date)}: ` +
          `${left} left, ${seats} requested`,
      );
    }
  }
}

/** '2026-12-15' → Date at UTC midnight, which is what a Postgres DATE column stores. */
function toDate(value: string): Date {
  return new Date(value);
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Drops keys whose value is undefined, so only the sent fields reach the UPDATE. */
function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}
