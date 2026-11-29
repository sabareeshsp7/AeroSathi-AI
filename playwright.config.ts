import { defineConfig, devices } from '@playwright/test';

const production = process.env.PLAYWRIGHT_PWA === 'true';
export default defineConfig({
  testDir: './apps/web/e2e',
  workers: 2,
  use: { baseURL: production ? 'http://127.0.0.1:4173' : 'http://127.0.0.1:5173' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    env: {
      VITE_AI_CLOUD_AVAILABLE: 'false',
      VITE_ORS_ROUTING_AVAILABLE: 'false',
      VITE_FIRMS_AVAILABLE: 'false',
    },
    command: production
      ? 'node node_modules/vite/bin/vite.js preview apps/web --host 127.0.0.1 --strictPort'
      : 'node node_modules/vite/bin/vite.js apps/web --host 127.0.0.1 --strictPort',
    url: production ? 'http://127.0.0.1:4173/dashboard' : 'http://127.0.0.1:5173/dashboard',
    reuseExistingServer: false,
  },
});
