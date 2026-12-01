import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { setupApp } from '../src/setup-app.js';

describe('Bookings (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let activityId: number;

  const booking = (overrides: Record<string, unknown> = {}) => ({
    activityId,
    customerName: 'Olena Koval',
    customerEmail: 'olena@example.com',
    date: '2026-12-15',
    seats: 1,
    ...overrides,
  });

  beforeAll(async () => {
    // The real AppModule with the real database, and the same setupApp as main.ts
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE bookings, activities RESTART IDENTITY CASCADE`;
    const activity = await prisma.activity.create({
      data: {
        title: 'Sunset yacht cruise',
        type: 'yacht',
        price: '100.00',
        capacity: 4,
      },
    });
    activityId = activity.id;
  });

  it('POST /bookings → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/bookings')
      .send(booking({ seats: 2 }))
      .expect(201);

    expect(res.body).toMatchObject({
      id: 1,
      activityId,
      customerName: 'Olena Koval',
      seats: 2,
      status: 'pending',
    });
  });

  it('POST overbooking → 409', async () => {
    const server = app.getHttpServer();
    await request(server)
      .post('/bookings')
      .send(booking({ seats: 3 }))
      .expect(201);

    const res = await request(server)
      .post('/bookings')
      .send(booking({ seats: 2 }))
      .expect(409);

    expect(res.body.message).toContain('1 left');
  });

  it.each([
    ['seats 0', { seats: 0 }],
    ['seats -1', { seats: -1 }],
    ['seats 1.5', { seats: 1.5 }],
    ['seats "2" as a string', { seats: '2' }],
    ['impossible date', { date: '2026-13-45' }],
    ['date as a word', { date: 'tomorrow' }],
    ['unknown status', { status: 'done' }],
    ['extra field', { foo: 'bar' }],
  ])('rejects invalid payload (%s) → 400', async (_name, overrides) => {
    await request(app.getHttpServer())
      .post('/bookings')
      .send(booking(overrides))
      .expect(400);
  });

  it.each([
    '/bookings?limit=500',
    '/bookings?limit=0',
    '/bookings?offset=-1',
    '/bookings/abc',
  ])('GET %s → 400', async (url) => {
    await request(app.getHttpServer()).get(url).expect(400);
  });

  it('POST for an unknown activity → 404', async () => {
    await request(app.getHttpServer())
      .post('/bookings')
      .send(booking({ activityId: 999 }))
      .expect(404);
  });

  it('DELETE → 204, then GET → 404', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/bookings')
      .send(booking())
      .expect(201);

    await request(server).delete(`/bookings/${created.body.id}`).expect(204);
    await request(server).get(`/bookings/${created.body.id}`).expect(404);
  });

  it('concurrent bookings for last seats: exactly one succeeds', async () => {
    const server = app.getHttpServer();
    // Capacity 4, two parallel requests for 3 seats each: the row lock
    // (SELECT ... FOR UPDATE) makes the second one wait and then see 3 taken
    const results = await Promise.all([
      request(server)
        .post('/bookings')
        .send(booking({ seats: 3 })),
      request(server)
        .post('/bookings')
        .send(booking({ seats: 3 })),
    ]);

    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
  });

  it('report counts only confirmed bookings', async () => {
    const other = await prisma.activity.create({
      data: { title: 'Reef dive', type: 'diving', price: '80.00', capacity: 6 },
    });
    const base = {
      activityId,
      customerName: 'Olena Koval',
      customerEmail: 'olena@example.com',
      date: new Date('2026-12-15'),
    };
    await prisma.booking.createMany({
      data: [
        { ...base, seats: 2, status: 'confirmed' },
        { ...base, seats: 1, status: 'pending' },
        { ...base, seats: 1, status: 'cancelled' },
      ],
    });

    const res = await request(app.getHttpServer())
      .get('/reports/activities')
      .expect(200);

    // Ordered by revenue DESC, then activityId
    expect(res.body).toEqual([
      {
        activityId,
        title: 'Sunset yacht cruise',
        type: 'yacht',
        confirmedBookings: 1,
        revenue: '200.00',
      },
      {
        activityId: other.id,
        title: 'Reef dive',
        type: 'diving',
        confirmedBookings: 0,
        revenue: '0.00',
      },
    ]);
  });
});
