import { defineConfig } from "@playwright/test";

// When E2E_BASE_URL is set (e.g. a Vercel preview/prod URL), tests run against
// that deployed artifact and no local server is started. Otherwise a local
// production server is started on port 3311.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3311";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: {
    baseURL,
  },
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: "npm run start -- -p 3311",
          port: 3311,
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
        },
      }),
});
