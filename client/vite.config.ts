import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type ServerOptions } from "vite";

const validateApiUrl: Plugin = {
  name: "comal:validate-api-url",
  apply: "build",
  configResolved({ env }) {
    const value = env.VITE_API_URL;
    if (typeof value !== "string" || !value.trim()) {
      throw new Error("VITE_API_URL is required when building the client.");
    }

    if (value === value.trim() && !/[\\\t\r\n?#]/.test(value)) {
      if (value.startsWith("/") && !value.startsWith("//")) return;
      if (/^https?:\/\//i.test(value) && URL.canParse(value)) {
        const url = new URL(value);
        const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
        if (!url.username && !url.password && (url.protocol === "https:" || isLoopback)) return;
      }
    }

    throw new Error(
      "VITE_API_URL must be an HTTPS URL, a same-origin path such as /api, or a loopback HTTP URL.",
    );
  },
};

function lanServerOptions(): ServerOptions {
  const { DEV_LAN_API_TARGET: target, DEV_LAN_CERT: cert, DEV_LAN_KEY: key } = process.env;
  if (!target) return {};
  if (!cert || !key)
    throw new Error("Start LAN development with bin/dev --lan to configure HTTPS.");

  return {
    https: { cert: readFileSync(cert), key: readFileSync(key) },
    proxy: {
      "^/api/": {
        target,
        changeOrigin: true,
        rewrite: (path) => path.slice("/api".length),
      },
      "^/cable(?:\\?|$)": { target, changeOrigin: true, ws: true },
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), validateApiUrl],
  resolve: {
    alias:
      mode === "playwright"
        ? {
            "@auth0/auth0-react": fileURLToPath(
              new URL("./tests/fixtures/auth0.tsx", import.meta.url),
            ),
          }
        : {},
  },
  server: {
    port: 5173,
    host: "localhost",
    ...lanServerOptions(),
  },
}));
