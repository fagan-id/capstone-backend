import { defineConfig } from "@playwright/test";

process.loadEnvFile();

// Sama dengan server (src/config/loadConfig.js): PORT dari .env, bawaan 5000.
const BASE_URL = `http://127.0.0.1:${process.env.PORT || 5000}`;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.js",
  globalTeardown: "./e2e/teardown.js",
  workers: 1,
  fullyParallel: false,
  reporter: [["list"], ["json", { outputFile: "e2e-results/hasil.json" }]],
  use: { baseURL: BASE_URL },
  webServer: {
    command: "npm start",
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000
  }
});
