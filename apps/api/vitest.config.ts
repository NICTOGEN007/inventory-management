import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // An empty key keeps a developer's local apps/api/.env from turning the assistant on in tests.
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent', GEMINI_API_KEY: '' },
    globalSetup: ['./test/global-setup.ts'],
    // The first run may download a MongoDB binary.
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
