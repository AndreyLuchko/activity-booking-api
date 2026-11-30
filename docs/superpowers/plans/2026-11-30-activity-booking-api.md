# Activity Booking API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small learning REST API (NestJS + PostgreSQL + Prisma) for booking activities, with a concurrency-safe seat-capacity rule, a SQL report, Swagger docs and tests.

**Architecture:** One Nest module per entity (`ActivitiesModule`, `BookingsModule`, `ReportsModule`) plus a global `PrismaModule` exporting `PrismaService`. Controllers handle HTTP only and services hold the logic. The capacity check runs inside a Prisma interactive transaction that locks the activity row with `SELECT ... FOR UPDATE`. `setupApp(app)` applies the global pipe and Swagger, so `main.ts` and the e2e tests share it.

**Tech Stack:** Node 24 LTS, NestJS 12, TypeScript strict, Prisma 7.x (`prisma-client` generator + `@prisma/adapter-pg`), PostgreSQL 16 (Docker Compose), class-validator / class-transformer, @nestjs/config, @nestjs/swagger, Jest, supertest.

**Spec:** `docs/superpowers/specs/2026-11-30-activity-booking-api-design.md`

## Global Constraints

- Node `>=24` (`.nvmrc` = `24`, `package.json` `engines.node`).
- TypeScript `strict: true`.
- Prisma 7.x stable, never 8 RC. Pin with `prisma@^7.10` / `@prisma/client@^7.10`.
- PostgreSQL image `postgres:16-alpine`.
- `.env.example` is committed; `.env` is never committed.
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- HTTP codes: 201 create, 204 delete, 404 missing, 409 capacity / inactive activity, 400 validation.
- Swagger at `/docs`.
- README title "Activity Booking API", subtitle "REST API for booking yachts, diving and tours — NestJS · PostgreSQL · Prisma"; README in English and honest that this is a learning project.
- Commits are small, in English, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never `git push` without the user's explicit confirmation.
- After each task: a 2–4 sentence Ukrainian explanation of what was done and *why this way in NestJS*.

## Review Focus

1. Invalid seats/capacity (`0`, `-1`, `1.5`, `"2"` as a string in JSON) → 400, never a DB error. Pinned in Task 5 e2e.
2. A malformed `date` (`"2026-13-45"`, `"tomorrow"`) or an unknown `status` → 400. Pinned in Task 5 e2e.
3. PATCH that only cancels a booking must never be blocked by capacity; PATCH from `cancelled` back to `pending` must be re-checked. Pinned in Task 4 unit tests.
4. A booking for a non-existent activity → 404 (not 500 from a foreign key violation). Pinned in Task 3 unit tests.
5. `limit=500`, `limit=0`, or `offset=-1` → 400; `GET /bookings/abc` → 400 via `ParseIntPipe`. Pinned in Task 5 e2e.

---

### Task 1: Toolchain and Nest scaffold

**Files:**
- Create: `.nvmrc`, `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `eslint.config.mjs`, `.prettierrc`, `src/main.ts`, `src/app.module.ts`
- Delete (from scaffold): `src/app.controller.ts`, `src/app.service.ts`, `src/app.controller.spec.ts`, `test/app.e2e-spec.ts`
- Keep: existing `README.md`, `.gitignore`

- [ ] **Step 1:** `nvm install 24`, then write `.nvmrc` containing `24`. Verify that `node -v` prints `v24.x`.
- [ ] **Step 2:** Scaffold with `npx @nestjs/cli@12 new activity-booking-api --directory <scratchpad>/scaffold --skip-git --package-manager npm --strict`, then copy everything except `README.md`/`.gitignore` into the repo root. Run `npm install`.
- [ ] **Step 3:** Delete the demo `App*` files listed above. `AppModule` keeps an empty `imports: []`. Add `"engines": { "node": ">=24" }` to `package.json` and make sure `tsconfig.json` has `"strict": true`.
- [ ] **Step 4:** Verify `npm run build` passes and `npm run start` boots with "Nest application successfully started" (then stop it).
- [ ] **Step 5:** Commit `chore: scaffold NestJS project on Node 24`.

### Task 2: Postgres, Prisma schema, config, seed

**Files:**
- Create: `docker-compose.yml`, `docker/init-test-db.sql`, `.env.example`, `prisma/schema.prisma`, `prisma.config.ts`, `prisma/seed.ts`, `src/prisma/prisma.service.ts`, `src/prisma/prisma.module.ts`
- Modify: `src/app.module.ts`, `package.json` (scripts), `.gitignore` (add `src/generated/`)

**Interfaces:**
- Produces: `PrismaService extends PrismaClient` (generated client imported from `src/generated/prisma/client`), injectable anywhere because `PrismaModule` is `@Global()`. Enums `ActivityType` and `BookingStatus` come from the generated client. Models `Activity { id, title, type, price: Decimal, capacity, isActive, createdAt }` and `Booking { id, activityId, customerName, customerEmail, date: Date, seats, status, createdAt }`.

- [ ] **Step 1:** In `docker-compose.yml`, add one `postgres:16-alpine` service with user/password `postgres`, db `activity_booking`, port `5433:5432` (5432 is taken by another local project), a named volume, and a healthcheck (`pg_isready`). Mount `docker/init-test-db.sql` (`CREATE DATABASE activity_booking_test;`) into `/docker-entrypoint-initdb.d/`. Start Docker Desktop if needed, then run `docker compose up -d`. Expected: the container is `healthy` and `psql -l` lists both databases.
- [ ] **Step 2:** Create `.env.example` (and a local `.env` copied from it) with `DATABASE_URL=postgresql://postgres:postgres@localhost:5433/activity_booking`, `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/activity_booking_test`, and `PORT=3000`.
- [ ] **Step 3:** Install `prisma@^7.10 @prisma/client@^7.10 @prisma/adapter-pg pg dotenv @nestjs/config` (dev: `tsx`). Write `schema.prisma`:
  - generator `prisma-client`, `output = "../src/generated/prisma"`, `moduleFormat` matching the Nest project (cjs unless the scaffold is ESM);
  - the two models and two enums from the spec, `@@map("activities")`/`@@map("bookings")`, snake_case `@map` on columns;
  - `price Decimal @db.Decimal(10, 2)`, `date DateTime @db.Date`, `@@index([activityId, date])`.

  In `prisma.config.ts`, load `dotenv/config`, set `schema`, `migrations.seed = "tsx prisma/seed.ts"` and `datasource.url = env("DATABASE_URL")`.
- [ ] **Step 4:** Run `npx prisma migrate dev --name init`. Expected: the migration is created and applied, and the client is generated.
- [ ] **Step 5:** Write `PrismaService` (constructor takes `ConfigService` and passes `new PrismaPg({ connectionString })` as `adapter`; implements `OnModuleInit` → `$connect()` and `OnModuleDestroy` → `$disconnect()`) and a `@Global()` `PrismaModule`. `AppModule` imports `ConfigModule.forRoot({ isGlobal: true })` and `PrismaModule`. `main.ts` listens on `ConfigService.get('PORT') ?? 3000`.
- [ ] **Step 6:** `seed.ts` deletes all bookings and activities, then creates 2 activities per type (one with `isActive: false`) and about 6 bookings with mixed statuses. Run `npx prisma db seed` and expect the reported counts.
- [ ] **Step 7:** Verify that `npm run build` passes and `npm run start` boots without DB errors.
- [ ] **Step 8:** Commit `feat: add Postgres via Docker Compose and Prisma schema with seed`.

### Task 3: Activities module, global pipe, Swagger

**Files:**
- Create: `src/setup-app.ts`, `src/activities/activities.module.ts`, `activities.controller.ts`, `activities.service.ts`, `dto/create-activity.dto.ts`, `src/activities/activities.service.spec.ts`
- Modify: `src/main.ts`, `src/app.module.ts`

**Interfaces:**
- Produces: `setupApp(app: INestApplication): void` applies the global `ValidationPipe` and Swagger at `/docs`. It is used by `main.ts` and the e2e tests. `ActivitiesService.findAll(): Promise<Activity[]>`, `findOne(id: number): Promise<Activity>` (throws `NotFoundException('Activity 42 not found')`), and `create(dto: CreateActivityDto): Promise<Activity>`.

- [ ] **Step 1: Failing test** `activities.service.spec.ts`: `findOne` throws `NotFoundException` when `prisma.activity.findUnique` resolves `null`, and returns the row when found. Use a hand-built mock `{ activity: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() } }` provided as `PrismaService` via `Test.createTestingModule`.
- [ ] **Step 2:** Run `npx jest activities.service` and expect FAIL (service missing).
- [ ] **Step 3:** Implement the service, then `CreateActivityDto` with these rules:
  - `title`: `@IsString @IsNotEmpty @MaxLength(200)`
  - `type`: `@IsEnum(ActivityType)`
  - `price`: `@IsNumber({ maxDecimalPlaces: 2 }) @Min(0)`
  - `capacity`: `@IsInt @Min(1)`
  - `isActive?`: `@IsOptional @IsBoolean`

  Each field also gets `@ApiProperty`. The controller exposes `GET /activities`, `GET /activities/:id` (`ParseIntPipe`) and `POST /activities` (201). Add `setupApp`, wire it into `main.ts`, and install `class-validator class-transformer @nestjs/swagger`.
- [ ] **Step 4:** Run `npx jest activities.service` and expect PASS. Also check manually: `curl localhost:3000/activities` returns the seed data, `curl -i localhost:3000/activities/999` returns 404, and `/docs` loads.
- [ ] **Step 5:** Commit `feat: add activities module with validation and Swagger`.

### Task 4: BookingsService with capacity rule (TDD)

**Files:**
- Create: `src/bookings/bookings.service.ts`, `src/bookings/bookings.service.spec.ts`, `src/bookings/dto/create-booking.dto.ts`, `update-booking.dto.ts`, `list-bookings.query.dto.ts`

**Interfaces:**
- Consumes: `PrismaService` and the `Booking`/`BookingStatus` types from Task 2.
- Produces:
  - `create(dto: CreateBookingDto): Promise<Booking>`
  - `findAll(q: ListBookingsQueryDto): Promise<{ items: Booking[]; total: number; limit: number; offset: number }>`
  - `findOne(id: number): Promise<Booking>`
  - `update(id: number, dto: UpdateBookingDto): Promise<Booking>`
  - `remove(id: number): Promise<void>`
- DTOs:
  - `CreateBookingDto { activityId: int ≥1; customerName: string non-empty ≤200; customerEmail: IsEmail; date: 'YYYY-MM-DD' (IsDateString strict + Matches /^\d{4}-\d{2}-\d{2}$/); seats: int ≥1; status?: BookingStatus }`
  - `UpdateBookingDto = PartialType(CreateBookingDto)` from `@nestjs/swagger`
  - `ListBookingsQueryDto { status?: BookingStatus; activityId?: int ≥1; limit: int 1..100 = 20; offset: int ≥0 = 0 }` (`@Type(() => Number)` for query strings)

**Capacity check:** `private assertCapacity(tx, { activityId, date, seats, excludeBookingId? })` runs inside `this.prisma.$transaction(async (tx) => …)`:
1. `` tx.$queryRaw`SELECT id, capacity, is_active FROM activities WHERE id = ${activityId} FOR UPDATE` ``
2. No row → `NotFoundException`; `is_active = false` → `ConflictException('Activity 3 is not active')`.
3. `tx.booking.aggregate({ _sum: { seats: true }, where: { activityId, date, status: { not: 'cancelled' }, id: excludeBookingId ? { not: excludeBookingId } : undefined } })`
4. If `taken + seats > capacity` → `ConflictException('Not enough seats for activity 1 on 2026-12-15: 2 left, 3 requested')`.

`update` runs the check only when the resulting status is not `cancelled` AND (`seats`, `date` or `activityId` changed OR the old status was `cancelled`). It merges the existing booking with the dto to get the resulting values. `date` strings become `new Date(dto.date)` (UTC midnight).

Mock shape for tests: `tx = { $queryRaw: jest.fn(), booking: { aggregate, create, update, findUnique } }`, `prisma = { $transaction: jest.fn((cb) => cb(tx)), booking: { findMany, count, findUnique, delete } }`.

- [ ] **Step 1: Failing tests for `create`:**
  - `creates booking when seats fit`: capacity 10, taken 7, seats 3 → `tx.booking.create` called, result returned.
  - `throws ConflictException when seats exceed what is left`: capacity 10, taken 8, seats 3 → rejects with `ConflictException` whose message contains `2 left`.
  - `ignores cancelled bookings`: asserts the aggregate `where.status` equals `{ not: 'cancelled' }`.
  - `throws NotFoundException for unknown activity`: `$queryRaw` resolves `[]`.
  - `throws ConflictException for inactive activity`.
  - `locks the activity row`: the `$queryRaw` template text contains `FOR UPDATE`, and `$transaction` was called.
- [ ] **Step 2:** Run `npx jest bookings.service` and expect FAIL.
- [ ] **Step 3:** Implement the DTOs, `create` and `assertCapacity`.
- [ ] **Step 4:** Run the tests and expect PASS. Commit `feat: add booking creation with seat-capacity check`.
- [ ] **Step 5: Failing tests for the rest:**
  - `findAll passes filters, take/skip and returns total`
  - `findOne throws NotFoundException`
  - `update excludes the booking's own seats` (aggregate `where.id` equals `{ not: id }`)
  - `update to cancelled skips capacity check` (`$queryRaw` not called)
  - `update from cancelled to pending re-checks capacity`
  - `update of customerName only skips capacity check`
  - `remove deletes after findOne; unknown id → NotFoundException`
- [ ] **Step 6:** Run, expect FAIL, implement, run, expect PASS.
- [ ] **Step 7:** Commit `feat: add booking list, read, update and delete`.

### Task 5: Bookings controller and e2e tests

**Files:**
- Create: `src/bookings/bookings.controller.ts`, `src/bookings/bookings.module.ts`, `test/bookings.e2e-spec.ts`, `test/global-setup.ts`, `test/setup-env.ts`
- Modify: `test/jest-e2e.json`, `src/app.module.ts`

**Interfaces:**
- Consumes: `BookingsService` (Task 4) and `setupApp` (Task 3).
- Routes:
  - `GET /bookings` (`@Query() ListBookingsQueryDto`)
  - `GET /bookings/:id`
  - `POST /bookings` (201)
  - `PATCH /bookings/:id`
  - `DELETE /bookings/:id` (`@HttpCode(204)`)

  All ids use `ParseIntPipe`, and every route gets Swagger `@ApiTags`/`@ApiResponse` for 404/409.

- [ ] **Step 1:** Write the controller and module and register them in `AppModule`.
- [ ] **Step 2:** e2e env setup:
  - `test/global-setup.ts` loads `.env`, then runs `npx prisma migrate deploy` with `DATABASE_URL = TEST_DATABASE_URL`.
  - `test/setup-env.ts` (jest `setupFiles`) does the same override for test workers. `ConfigModule` lets `process.env` win over `.env`.
- [ ] **Step 3:** In `bookings.e2e-spec.ts`, boot `AppModule` and call `setupApp`. `beforeEach` truncates `bookings, activities RESTART IDENTITY CASCADE` and creates an activity with capacity 4. Tests:
  - `POST /bookings → 201` with body fields
  - `POST overbooking → 409` (book 3, then 2) with message containing `1 left`
  - `rejects invalid payloads → 400` (`it.each` over seats 0, -1, 1.5, "2"; date "2026-13-45"; status "done"; extra field `foo`)
  - `GET /bookings?limit=500 → 400`, `?offset=-1 → 400`, `GET /bookings/abc → 400`
  - `DELETE → 204, then GET → 404`
  - `concurrent bookings for last seats: exactly one succeeds` (`Promise.all` of two POSTs of 3 seats on capacity 4 → statuses sorted `[201, 409]`)
- [ ] **Step 4:** Run `npm run test:e2e` and expect all PASS. Also run `npm test` and expect all unit tests PASS.
- [ ] **Step 5:** Commit `feat: add bookings REST endpoints with e2e tests`.

### Task 6: Reports module

**Files:**
- Create: `src/reports/reports.module.ts`, `reports.controller.ts`, `reports.service.ts`, `dto/activity-report.dto.ts`
- Modify: `src/app.module.ts`, `test/bookings.e2e-spec.ts` (one report test)

**Interfaces:**
- Produces: `GET /reports/activities` → `ActivityReportDto[]` = `{ activityId: number; title: string; type: ActivityType; confirmedBookings: number; revenue: string }`, ordered by `revenue DESC, activityId`.

- [ ] **Step 1: Failing e2e test** `report counts only confirmed bookings`: on activity price `100.00`, create one confirmed booking (2 seats), one pending booking (1 seat) and one cancelled booking. Expect `confirmedBookings: 1`, `revenue: "200.00"`, and a second activity with no bookings at `0` / `"0.00"`.
- [ ] **Step 2:** Run and expect FAIL (404 route).
- [ ] **Step 3:** In `ReportsService.activities()`, use `$queryRaw` with `activities a LEFT JOIN bookings b ON b.activity_id = a.id AND b.status = 'confirmed'`, `COUNT(b.id)::int`, `COALESCE(SUM(a.price * b.seats), 0)::numeric(12,2)::text AS revenue`, and `GROUP BY a.id`.
- [ ] **Step 4:** Run and expect PASS. Commit `feat: add activities revenue report`.

### Task 7: README and final verification

**Files:**
- Modify: `README.md`, `package.json` (add a `db:up` script = `docker compose up -d`)

- [ ] **Step 1:** Rewrite `README.md` with these sections:
  - what this is (learning project, honest)
  - stack
  - getting started: `nvm use`, `cp .env.example .env`, `docker compose up -d`, `npm i`, `npx prisma migrate dev`, `npx prisma db seed`, `npm run start:dev`
  - endpoints table
  - curl examples (create, overbook 409, list with filters, report)
  - how the race condition is handled
  - folder structure
  - tests
  - what I learned
- [ ] **Step 2: Verification (superpowers:verification-before-completion):**
  - `npm run lint`, `npm run build`, `npm test` and `npm run test:e2e` all pass.
  - Fresh `docker compose down -v && docker compose up -d` + migrate + seed works.
  - Real `curl` calls for 201, 409, 404, 400, 204 and the report.
  - Show the output to the user.
- [ ] **Step 3:** Commit `docs: write README with setup, examples and notes`. Do not push. Hand the user the GitHub description text and the final summary (cheat sheet, 7 interview Q&A, one-sentence honest pitch).
