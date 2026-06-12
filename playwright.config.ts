import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3311",
  },
  webServer: {
    command: "npm run start -- -p 3311",
    port: 3311,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
