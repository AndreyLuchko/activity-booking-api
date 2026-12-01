import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  // Start from a clean state so the seed can be run many times
  // and restart ids from 1, so README examples like /activities/1 always work
  await prisma.$executeRaw`TRUNCATE bookings, activities RESTART IDENTITY CASCADE`;

  const [sunsetYacht, , reefDive, , cityTour] = await Promise.all([
    prisma.activity.create({
      data: {
        title: 'Sunset yacht cruise',
        type: 'yacht',
        price: '120.00',
        capacity: 10,
      },
    }),
    prisma.activity.create({
      data: {
        title: 'Private yacht day',
        type: 'yacht',
        price: '950.00',
        capacity: 6,
      },
    }),
    prisma.activity.create({
      data: {
        title: 'Coral reef dive',
        type: 'diving',
        price: '85.50',
        capacity: 8,
      },
    }),
    prisma.activity.create({
      data: {
        title: 'Night dive',
        type: 'diving',
        price: '110.00',
        capacity: 4,
        isActive: false,
      },
    }),
    prisma.activity.create({
      data: {
        title: 'Old town walking tour',
        type: 'tour',
        price: '25.00',
        capacity: 20,
      },
    }),
    prisma.activity.create({
      data: {
        title: 'Wine country tour',
        type: 'tour',
        price: '70.00',
        capacity: 12,
      },
    }),
  ]);

  const date = new Date('2026-12-15');
  await prisma.booking.createMany({
    data: [
      {
        activityId: sunsetYacht.id,
        customerName: 'Olena Koval',
        customerEmail: 'olena@example.com',
        date,
        seats: 4,
        status: 'confirmed',
      },
      {
        activityId: sunsetYacht.id,
        customerName: 'John Smith',
        customerEmail: 'john@example.com',
        date,
        seats: 3,
        status: 'pending',
      },
      {
        activityId: sunsetYacht.id,
        customerName: 'Anna Berg',
        customerEmail: 'anna@example.com',
        date,
        seats: 2,
        status: 'cancelled',
      },
      {
        activityId: reefDive.id,
        customerName: 'Marco Rossi',
        customerEmail: 'marco@example.com',
        date,
        seats: 2,
        status: 'confirmed',
      },
      {
        activityId: reefDive.id,
        customerName: 'Taras Melnyk',
        customerEmail: 'taras@example.com',
        date: new Date('2026-12-16'),
        seats: 1,
        status: 'confirmed',
      },
      {
        activityId: cityTour.id,
        customerName: 'Sara Lee',
        customerEmail: 'sara@example.com',
        date,
        seats: 5,
        status: 'pending',
      },
    ],
  });

  const [activities, bookings] = await Promise.all([
    prisma.activity.count(),
    prisma.booking.count(),
  ]);
  console.log(`Seeded ${activities} activities and ${bookings} bookings`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
