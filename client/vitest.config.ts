import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests cover pure logic; they need neither React nor the app's Vite plugins.
export default defineConfig({
  resolve: { alias: { "@api": fileURLToPath(new URL("./src/api", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
