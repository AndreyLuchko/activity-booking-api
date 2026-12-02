# Activity Booking API

REST API for booking yachts, diving and tours — NestJS · PostgreSQL · Prisma

> **Learning project.** I built it to learn NestJS and backend development
> coming from a frontend (React / Next.js) background. It is small on purpose and
> has no auth, no payments and no deployment setup. It is not production code, but
> the core rule (do not sell more seats than exist) is handled carefully, including
> parallel requests.

## What it does

- **Activities**: list, get one, create (`yacht` / `diving` / `tour`), each with a price and a daily seat capacity
- **Bookings**: full CRUD, with filtering by `status` / `activityId` and `limit` / `offset` pagination
- **Business rule**: a booking cannot take more seats than are left for that activity on that date → `409 Conflict`. Inactive activities cannot be booked either.
- **Report**: confirmed bookings and revenue per activity, written as plain SQL (`LEFT JOIN` + `GROUP BY`)
- Request validation with `class-validator` and a global `ValidationPipe` → `400` with readable messages
- Swagger UI at [`/docs`](http://localhost:3000/docs)

## Tech stack

- Node.js 24, NestJS 12, TypeScript (strict mode, ESM)
- PostgreSQL 16 in Docker Compose
- Prisma 7 (schema, migrations, seed; `@prisma/adapter-pg` driver adapter)
- class-validator / class-transformer, `@nestjs/config`, `@nestjs/swagger`
- Vitest + supertest for tests, oxlint for linting

## Getting started

You need Node 24 (`nvm`) and Docker.

```bash
nvm use                     # Node 24 from .nvmrc
cp .env.example .env        # DATABASE_URL, TEST_DATABASE_URL, PORT
docker compose up -d        # Postgres on localhost:5433 (or: npm run db:up)
npm i                       # also runs `prisma generate`
npx prisma migrate dev      # create tables
npx prisma db seed          # 6 activities, 6 bookings
npm run start:dev           # http://localhost:3000, Swagger at /docs
```

Postgres is exposed on port **5433**, so it does not clash with a local Postgres on 5432.
On first start the container also creates a second database, `activity_booking_test`, used only by e2e tests.

The seed always resets the data and restarts ids from 1, so the examples below work after `npx prisma db seed`:

| id | Activity              | Type   | Price  | Seats/day | Active |
| -- | --------------------- | ------ | ------ | --------- | ------ |
| 1  | Sunset yacht cruise   | yacht  | 120.00 | 10        | yes    |
| 2  | Private yacht day     | yacht  | 950.00 | 6         | yes    |
| 3  | Coral reef dive       | diving | 85.50  | 8         | yes    |
| 4  | Night dive            | diving | 110.00 | 4         | **no** |
| 5  | Old town walking tour | tour   | 25.00  | 20        | yes    |
| 6  | Wine country tour     | tour   | 70.00  | 12        | yes    |

## Endpoints

| Method   | Path                  | Description                                                | Codes              |
| -------- | --------------------- | ---------------------------------------------------------- | ------------------ |
| `GET`    | `/activities`         | All activities                                             | 200                |
| `GET`    | `/activities/:id`     | One activity                                               | 200, 400, 404      |
| `POST`   | `/activities`         | Create an activity                                         | 201, 400           |
| `GET`    | `/bookings`           | List; query `status`, `activityId`, `limit` (1–100, default 20), `offset` | 200, 400 |
| `GET`    | `/bookings/:id`       | One booking                                                | 200, 400, 404      |
| `POST`   | `/bookings`           | Create a booking (capacity is checked)                     | 201, 400, 404, 409 |
| `PATCH`  | `/bookings/:id`       | Partial update (capacity re-checked when needed)           | 200, 400, 404, 409 |
| `DELETE` | `/bookings/:id`       | Delete a booking                                           | 204, 400, 404      |
| `GET`    | `/reports/activities` | Confirmed bookings and revenue per activity                | 200                |

`400` comes from validation (bad body, bad query, or a non-numeric `:id`), `404` from a missing activity or booking,
and `409` from not enough seats or an inactive activity.

## Examples

The responses below are real output from a freshly seeded database.

**Create a booking → 201**

```bash
curl -X POST localhost:3000/bookings -H 'Content-Type: application/json' \
  -d '{"activityId":1,"customerName":"Ivan Petrenko","customerEmail":"ivan@example.com","date":"2026-12-15","seats":2}'
```

```json
{"id":7,"activityId":1,"customerName":"Ivan Petrenko","customerEmail":"ivan@example.com","date":"2026-12-15T00:00:00.000Z","seats":2,"status":"pending","createdAt":"..."}
```

**Overbooking → 409.** Sunset yacht has 10 seats. On 2026-12-15 the seed holds 4 confirmed + 3 pending seats (the cancelled booking does not count), plus 2 from the call above, so 1 seat is left:

```bash
curl -X POST localhost:3000/bookings -H 'Content-Type: application/json' \
  -d '{"activityId":1,"customerName":"Big Group","customerEmail":"group@example.com","date":"2026-12-15","seats":5}'
```

```json
{"message":"Not enough seats for activity 1 on 2026-12-15: 1 left, 5 requested","error":"Conflict","statusCode":409}
```

**Inactive activity → 409, unknown activity → 404**

```json
{"message":"Activity 4 is not active","error":"Conflict","statusCode":409}
{"message":"Activity 999 not found","error":"Not Found","statusCode":404}
```

**Validation → 400**

```bash
curl -X POST localhost:3000/bookings -H 'Content-Type: application/json' \
  -d '{"activityId":1,"customerName":"A","customerEmail":"a@example.com","date":"tomorrow","seats":0}'
```

```json
{"message":["date must be in YYYY-MM-DD format","date must be a valid ISO 8601 date string","seats must not be less than 1"],"error":"Bad Request","statusCode":400}
```

**List with filters and pagination**

```bash
curl 'localhost:3000/bookings?status=confirmed&activityId=1&limit=5'
```

```json
{"items":[{"id":1,"activityId":1,"customerName":"Olena Koval","seats":4,"status":"confirmed","...":"..."}],"total":1,"limit":5,"offset":0}
```

**Cancel, then delete**

```bash
curl -X PATCH localhost:3000/bookings/7 -H 'Content-Type: application/json' -d '{"status":"cancelled"}'   # 200
curl -X DELETE localhost:3000/bookings/7                                                                  # 204, empty body
```

**Report**

```bash
curl localhost:3000/reports/activities
```

```json
[
  { "activityId": 1, "title": "Sunset yacht cruise", "type": "yacht",  "confirmedBookings": 1, "revenue": "480.00" },
  { "activityId": 3, "title": "Coral reef dive",     "type": "diving", "confirmedBookings": 2, "revenue": "256.50" },
  { "activityId": 2, "title": "Private yacht day",   "type": "yacht",  "confirmedBookings": 0, "revenue": "0.00" }
]
```

`revenue` is a string on purpose: it is a Postgres `numeric`, and a JS `number` could lose cents.

## How the race condition is handled

The naive version is "count the taken seats, and if there is room, insert". Two parallel requests can both
count, both see free seats, and both insert, so the activity ends up overbooked.

Here the check and the insert run in **one Prisma interactive transaction**, and the first query
locks the activity row:

```sql
SELECT id, capacity, is_active FROM activities WHERE id = $1 FOR UPDATE
```

A second transaction for the same activity waits on that lock until the first one commits, and only then
counts the seats, so it already sees the new booking. Bookings for *different* activities lock different
rows and do not wait for each other. See `assertCapacity()` in
[`src/bookings/bookings.service.ts`](src/bookings/bookings.service.ts).

The same check runs on `PATCH`, but only when the seats actually change (activity, date, seat count,
or moving a booking out of `cancelled`). Cancelling or renaming a booking is never blocked.

An e2e test sends two parallel requests for 3 seats each on a 4-seat activity and expects one `201` and one `409`. A manual check
with 6 parallel requests for 3 seats each on a 6-seat activity gave two `201` and four `409`.

## Project structure

```
src/
  main.ts                 bootstrap: create app, setupApp(), listen
  setup-app.ts            global ValidationPipe + Swagger, shared with e2e tests
  app.module.ts           root module: ConfigModule + feature modules
  prisma/                 global PrismaModule exporting PrismaService
  activities/             controller, service, DTOs, unit tests
  bookings/               controller, service (capacity rule), DTOs, unit tests
  reports/                raw SQL report + response DTO
  generated/prisma/       Prisma client (generated, not committed)
prisma/
  schema.prisma           tables, enums, index on (activity_id, date)
  migrations/             SQL migrations
  seed.ts                 demo data
test/
  bookings.e2e-spec.ts    HTTP tests against a real Postgres
  global-setup.ts         applies migrations to the test database
docker-compose.yml        Postgres 16
```

Each feature is one Nest module. Controllers only map HTTP to service calls, and the services hold the logic.

## Tests

```bash
npm test            # unit tests: services with a mocked PrismaService
npm run test:e2e    # e2e: real HTTP (supertest) + real Postgres (needs `docker compose up -d`)
npm run lint        # oxlint
```

- **Unit (21)**: capacity math, cancelled bookings ignored, 404 / 409 cases, which `PATCH` changes trigger a re-check.
- **e2e (18)**: status codes for create / overbook / unknown activity / delete; validation edge cases
  (`seats: 0`, `-1`, `1.5`, `"2"`, `date: "2026-13-45"`, `limit=500`, `GET /bookings/abc`);
  parallel bookings for the last seats; report numbers.

e2e tests use the separate `activity_booking_test` database (`TEST_DATABASE_URL`), so they never touch the dev data.

## What I learned

- **Nest structure**: modules, providers and dependency injection. After React, constructor injection
  felt heavy at first, but it is what makes it easy to swap `PrismaService` for a mock in unit tests.
- **Validation at the edge**: DTO classes with decorators plus one global `ValidationPipe`
  (`whitelist`, `forbidNonWhitelisted`, `transform`). Bad input never reaches the database, so a
  `"2"` string or a `2026-13-45` date is a `400`, not a `500`.
- **Query strings are strings**: `@Type(() => Number)` is needed before `@IsInt()` on query params.
- **Transactions and row locks**: an `if` check in application code is not enough when requests run in
  parallel. `SELECT ... FOR UPDATE` inside a transaction makes the check and the write one step.
- **SQL still matters with an ORM**: the report is easier to read and check as plain SQL. Putting the
  status filter in the `JOIN` condition (not in `WHERE`) keeps activities with zero bookings in the result.
- **Money**: `numeric(10,2)` in the database, strings in JSON.
- **Testing layers**: fast unit tests with mocks for the logic, plus a smaller set of e2e tests against a
  real database for what mocks cannot show (status codes, validation, locking).
