import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  forbidOnly: true,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [["line"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: "http://127.0.0.1:3000",
    actionTimeout: 10_000,
    launchOptions: { executablePath: process.env.KX_CHROMIUM },
    trace: { mode: "retain-on-failure", snapshots: false, screenshots: false, sources: false },
  },
  projects: [360, 390, 768, 1280, 1920].map(width => ({
    name: String(width), use: { viewport: { width, height: 900 } },
  })),
});
