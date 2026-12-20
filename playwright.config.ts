import { defineConfig } from "@playwright/test";

const backendUrl = "http://127.0.0.1:8100";

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/test-results",
  reporter: "list",
  use: { baseURL: "http://localhost:5174" },
  webServer: [
    {
      command:
        "uv run -m backend.reset && uv run -m uvicorn backend.main:app --port 8100",
      url: `${backendUrl}/api/health`,
      env: { UNDERCOVER_DB: "e2e/undercover.db" },
    },
    {
      command: "npx vite dashboard --port 5174 --strictPort",
      url: "http://localhost:5174",
      env: { BACKEND_URL: backendUrl },
    },
  ],
});
