import { readFileSync } from "node:fs";

import react from "@vitejs/plugin-react";
import { defineConfig, type ServerOptions } from "vite";

// The client and the API share one origin, as in production. The dev and
// preview servers pass API requests and the Cable socket to Rails.
const target = process.env.DEV_API_TARGET ?? "http://127.0.0.1:3000";
const { DEV_LAN_CERT: cert, DEV_LAN_KEY: key } = process.env;

const server: ServerOptions = {
  // Rails accepts requests from this exact address, its default APP_ORIGIN.
  host: "127.0.0.1",
  port: 5173,
  strictPort: true,
  https: cert && key ? { cert: readFileSync(cert), key: readFileSync(key) } : undefined,
  proxy: {
    "^/api/": { target, changeOrigin: true, rewrite: (path) => path.slice("/api".length) },
    "^/cable(?:\\?|$)": { target, changeOrigin: true, ws: true },
  },
};

export default defineConfig({
  // The browser tests use their own cache, so they can run beside a dev server.
  cacheDir: process.env.DEV_CACHE_DIR,
  plugins: [react()],
  server,
  preview: server,
});
