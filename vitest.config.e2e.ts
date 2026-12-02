import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'], // migrate the test DB once
    setupFiles: ['./test/setup-env.ts'], // point DATABASE_URL at the test DB
    // All e2e files share one database, so run them one at a time
    fileParallelism: false,
  },
});
