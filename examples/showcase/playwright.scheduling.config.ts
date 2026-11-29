import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
const output = path.resolve(process.env.PROBE_RESULTS ?? 'scheduling-results');
export default defineConfig({
  testDir: './e2e', testMatch: 'resize-scheduling.spec.ts', fullyParallel: true,
  workers: 2, retries: 0, reporter: [['line'], ['json', { outputFile: path.join(output, 'results.json') }]],
  outputDir: path.join(output, 'cases'), timeout: 45_000,
  use: { ...devices['Desktop Safari'], baseURL: 'http://127.0.0.1:4317', trace: { mode: 'retain-on-failure', screenshots: process.env.PROBE_SCREENSHOTS !== 'false' } },
  webServer: { command: 'npx next start --port 4317', url: 'http://127.0.0.1:4317', timeout: 120_000 },
});
