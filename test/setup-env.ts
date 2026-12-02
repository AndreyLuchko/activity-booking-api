import 'dotenv/config';

/**
 * Runs in every test worker before the test file.
 * Points DATABASE_URL at the test database. ConfigModule lets real
 * environment variables win over .env, so the app picks this one up.
 */
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.example)');
process.env.DATABASE_URL = url;
