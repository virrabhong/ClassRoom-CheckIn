import { defineConfig } from '@playwright/test'

// Two previews of different output folders run side by side on purpose, hence --bypass-lock.
const real = process.env.TEST_SUPABASE_URL
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: { timezoneId: 'Asia/Bangkok', launchOptions: { executablePath: process.env.CHROMIUM_PATH }, trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx vite build --mode demo && npx vite preview --outDir dist-demo --port 5190 --strictPort --bypass-lock', port: 5190 },
    ...(real ? [{ command: 'npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 5191 --strictPort --bypass-lock', port: 5191, env: { VITE_SUPABASE_URL: real, VITE_SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_KEY ?? 'test' } }] : []),
  ],
})
