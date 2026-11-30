# Activity Booking API

REST API for booking yachts, diving and tours — NestJS · PostgreSQL · Prisma

> **Learning project.** I built it to learn NestJS and backend development
> coming from a frontend (React / Next.js) background. It is not production code.

## Status

🚧 Work in progress. The project setup and endpoints are added step by step.

## Planned features

- **Activities**: list, get one, create (`yacht` / `diving` / `tour`)
- **Bookings**: full CRUD, with filtering by status and activity plus limit/offset pagination
- **Business rule**: a booking cannot take more seats than are left for that activity and date (`409 Conflict`)
- **Report**: confirmed bookings and revenue per activity (`JOIN` + `GROUP BY`)
- Request validation with `class-validator` and a global `ValidationPipe`
- Swagger docs at `/docs`
- Unit tests (Jest) and e2e tests (supertest)

## Tech stack

- Node.js 20+, NestJS, TypeScript (strict mode)
- PostgreSQL 16 (Docker Compose)
- Prisma ORM (schema, migrations, seed)
- Jest, supertest
- Swagger (`@nestjs/swagger`)

## Getting started

_Setup instructions will be added once the project is scaffolded._
