import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { Agent } from "node:https";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

// Dev only: `npm run dev` proxies the hub paths to the dev gateway, so the
// browser sees one origin like in production (doc 11 §2.2). TLS verification
// stays on: the gateway's internal CA is trusted from HUB_CA_FILE or
// .dev/ca.pem. Never set `secure: false` here.
const hubURL = new URL(process.env.HUB_URL ?? "https://localhost:8443");

function findCA(): string | undefined {
  if (process.env.HUB_CA_FILE) {
    return readFileSync(process.env.HUB_CA_FILE, "utf8");
  }
  for (const path of [".dev/ca.pem", "../gpucloud-platform/.dev/ca.pem"]) {
    if (existsSync(path)) {
      return readFileSync(path, "utf8");
    }
  }
  return undefined;
}

type OutgoingRequest = {
  getHeader(name: string): unknown;
  setHeader(name: string, value: string): void;
};

// The hub's CSRF check wants Origin to equal HUB_PUBLIC_URL. Requests from the
// Vite page carry the dev server's origin, so only that origin is rewritten;
// any other Origin (a cross-site page) is passed through for the hub to reject.
function rewriteDevOrigin(proxyReq: OutgoingRequest, req: IncomingMessage) {
  const origin = proxyReq.getHeader("origin");
  if (origin && origin === `http://${req.headers.host}`) {
    proxyReq.setHeader("origin", hubURL.origin);
  }
}

function hubProxy(): ProxyOptions {
  const ca = findCA();
  return {
    target: hubURL.origin,
    changeOrigin: true,
    ws: true,
    // The agent only adds the dev CA to the trusted roots; certificate and
    // hostname checks stay enabled.
    agent: ca ? new Agent({ ca, keepAlive: true }) : undefined,
    configure(proxy) {
      proxy.on("proxyReq", rewriteDevOrigin);
      proxy.on("proxyReqWs", rewriteDevOrigin);
    },
  };
}

export default defineConfig(({ command }) => {
  const proxy = command === "serve" ? hubProxy() : undefined;
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      outDir: "dist",
      rolldownOptions: {
        output: {
          // Pages are lazy chunks (src/router.tsx). The libraries the first
          // paint needs go into two vendor chunks that change only when a
          // dependency is bumped, so a portal deploy doesn't evict them from
          // the browser cache. `$initial` limits the groups to modules on the
          // entry's static import path: libraries that only lazy pages use
          // (xterm, Radix dialog and tabs) stay with those pages.
          codeSplitting: {
            groups: [
              {
                name: "react",
                test: /node_modules[\\/](react|react-dom|scheduler|react-router|cookie|set-cookie-parser)[\\/]/,
                tags: ["$initial"],
                priority: 2,
              },
              { name: "vendor", test: /node_modules[\\/]/, tags: ["$initial"], priority: 1 },
            ],
          },
        },
      },
    },
    server: proxy
      ? { proxy: { "/api": proxy, "/k8s": proxy, "/ep": proxy, "/agent": proxy } }
      : undefined,
  };
});
