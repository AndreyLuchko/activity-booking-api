# Activity Booking API — Design

Date: 2026-11-30 · Status: approved

## Intent

A small, clean learning REST API built with NestJS + PostgreSQL + Prisma. It shows backend
skills on GitHub for a Junior Full Stack (React + Node.js/Nest) role. The company builds
an activity booking platform (yachts, diving, tours), and the domain mirrors it.
The author comes from frontend (React/Next.js) and must be able to explain every line
in an interview.

## Goals

- Activities: `GET /activities`, `GET /activities/:id`, `POST /activities`.
- Bookings: full CRUD — `GET /bookings` (filters `status`, `activityId`; `limit`/`offset`),
  `GET /bookings/:id`, `POST /bookings`, `PATCH /bookings/:id`, `DELETE /bookings/:id`.
- Business rule: seats taken (non-`cancelled` bookings) + new seats ≤ capacity for that
  activity on that date, otherwise `409 Conflict` with a clear message.
- Concurrency-safe capacity check (`SELECT ... FOR UPDATE`).
- Report: `GET /reports/activities` — confirmed bookings count and revenue per activity.
- Swagger at `/docs`, unit + e2e tests, README in English that is honest about this being a learning project.

## Non-goals / anti-goals

- No auth, queues, microservices, frontend, or deployment.
- No code the author can't explain in plain words. Being clear matters more than being clever.
- Nothing is pushed to GitHub without explicit confirmation.

## Constraints

- Node.js 24 LTS (`.nvmrc`, `engines`), TypeScript strict mode.
- NestJS 12, Prisma 7.x stable (not 8 RC) with `@prisma/adapter-pg` and `prisma.config.ts`.
- PostgreSQL 16 via Docker Compose (`postgres:16-alpine`, works on Apple Silicon).
- `@nestjs/config` + `.env`; `.env.example` committed, `.env` ignored.
- Small English commits; each plan step ends in a working state.

## Approaches considered (race condition)

- **A. Transaction + row lock (chosen):** `prisma.$transaction` →
  `SELECT id FROM activities WHERE id = $1 FOR UPDATE` → sum seats → insert/update.
  Concurrent bookings for the same activity are serialized. About 10 extra lines, and the
  author can demonstrate the fix rather than only describe it.
- B. Plain check in the service, with the race documented in the README only. This is simpler,
  but the interview answer would be theory only.
- (Rejected) SERIALIZABLE isolation + retry: more moving parts (retry loop on 40001) and
  harder to explain.

## Design

### Data model (Prisma)

- `Activity`: `id Int @id`, `title String`, `type ActivityType (yacht|diving|tour)`,
  `price Decimal(10,2)`, `capacity Int`, `isActive Boolean @default(true)`,
  `createdAt DateTime @default(now())`. Tables/columns mapped to snake_case (`@@map`, `@map`).
- `Booking`: `id`, `activityId → Activity`, `customerName`, `customerEmail`,
  `date DateTime @db.Date`, `seats Int`, `status BookingStatus (pending|confirmed|cancelled)
  @default(pending)`, `createdAt`. Index on `(activity_id, date)`.
- Seed: a few activities of each type plus some bookings.

### Modules

- `PrismaModule` (global) exports `PrismaService` (extends `PrismaClient`, connects on
  module init).
- `ActivitiesModule`, `BookingsModule`, `ReportsModule` — each has a controller, a service, and DTOs.

### Rules and HTTP behavior

- Global `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`; `ParseIntPipe` for ids.
- 201 on create, 204 on delete, 404 for a missing activity/booking, 409 for not enough seats
  or an inactive activity.
- Capacity check runs on `POST` and on `PATCH` when `seats`, `date`, or `activityId`
  changes, or when status moves from `cancelled` to an active status. On PATCH the booking's own
  seats are excluded from the sum.
- Pagination: `limit` default 20, max 100; `offset` default 0. Response
  `{ items, total, limit, offset }`.
- `DELETE` is a hard delete.
- Price is serialized as a string (`"120.00"`) to keep decimal precision.

### Report

Raw SQL through `$queryRaw` so the JOIN/GROUP BY is visible:
`activities LEFT JOIN bookings ON ... AND status = 'confirmed'`,
`COUNT(b.id)` confirmed bookings and `COALESCE(SUM(a.price * b.seats), 0)` revenue,
grouped by activity.

### Tests

- Unit: `BookingsService` with a mocked `PrismaService` (including `$transaction`).
  Written TDD-first: capacity OK, capacity exceeded → 409, cancelled bookings ignored,
  missing activity → 404, PATCH excludes its own seats.
- e2e (supertest): create a booking → 201; overbook → 409. Runs against a separate
  database `activity_booking_test` in the same container, migrated before tests.

## Left to the builder

Exact file layout, DTO details, Swagger decorators, seed contents, and README wording.
After every step, give a short Ukrainian explanation of *why this is done this way in NestJS*.
