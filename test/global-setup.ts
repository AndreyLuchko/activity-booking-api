import { execSync } from 'node:child_process';
import 'dotenv/config';

/**
 * Runs once before all e2e test files (in the main Vitest process):
 * applies the Prisma migrations to the separate test database,
 * so e2e tests never touch the dev data.
 */
export default function setup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.example)');

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
}
