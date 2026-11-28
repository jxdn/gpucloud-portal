# Changelog

## Unreleased

- T19: portal scaffold. Vite + React + TypeScript with Tailwind and shadcn/ui, React Router, TanStack Query; layout shell (sidebar, user block, sign out) with placeholder pages for login, clusters, cluster detail, inference, events, API tokens and users; API client with `APIError` and a global 401 redirect to `/login`; tygo-generated types from gpucloud-api v0.3.0 (`make gen`, `make gen-check` in CI); Dockerfile and Caddyfile (static, SPA fallback, non-root); Vite dev proxy to the HTTPS dev gateway with the dev CA; unit tests with `node:test`.
- T01: repo bootstrap.
