import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// The test runs against the local Supabase of `npm run test:e2e:db`. Its keys are passed to the
// backend and the build here, and they win over both .env files, so the live project is never used.
const local = JSON.parse(execSync('npx --yes supabase@3.7.0 status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as
  Record<'API_URL' | 'DB_URL' | 'ANON_KEY' | 'SERVICE_ROLE_KEY' | 'JWT_SECRET', string>;
for (const url of [local.API_URL, local.DB_URL]) {
  if (new URL(url).hostname !== '127.0.0.1') throw new Error('The end-to-end test only runs against a local Supabase.');
}

const APP = 'http://localhost:4173';
const BACKEND = 'http://127.0.0.1:8100';
const venv = '.venv/bin/python';
const python = existsSync(`backend/${venv}`) ? venv : 'python';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome', // the installed Google Chrome, so no browser download is needed
    baseURL: APP,
    locale: 'en-GB',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `${python} -m uvicorn app.main:app --port 8100`,
      cwd: 'backend',
      url: `${BACKEND}/health`,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: local.DB_URL,
        SUPABASE_URL: local.API_URL,
        SUPABASE_JWT_SECRET: local.JWT_SECRET,
        SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY,
        AI_PROVIDER: 'mock',
        GEMINI_API_KEY: '',
        XAI_API_KEY: '',
        ALLOWED_ORIGINS: JSON.stringify([APP]),
      },
    },
    {
      // A folder of its own, so dist/ never contains a build that points to the local database.
      command: 'npx vite build --outDir test-results/app --emptyOutDir && npx vite preview --outDir test-results/app --port 4173 --strictPort',
      url: APP,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_SUPABASE_URL: local.API_URL,
        VITE_SUPABASE_ANON_KEY: local.ANON_KEY,
        VITE_API_BASE: '/api',
        FASTAPI_PROXY_TARGET: BACKEND,
      },
    },
  ],
});
