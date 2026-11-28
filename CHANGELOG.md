# Changelog

## Unreleased

- T20: clusters pages. Cluster list (status, Kubernetes, nodes, GPUs, agent, last seen; polled every 5 s); Add cluster dialog (admin) with name validation mirroring `api.ValidName`, the one-time install command with copy button and token warning, the CA download and SHA-256 fingerprint when the hub uses a private CA, and a wait (every 2 s) until the agent connects; cluster detail with Overview (capacity, agent facts, cluster events), Inference (placeholder for T21) and Terminal (admin, Connected only; placeholder for T22) tabs; Delete (admin) with typed-name confirmation and the agent uninstall command; global Events page. shadcn/ui Dialog, Tabs, Table, Input, Label and Alert (adds `@radix-ui/react-dialog` 1.3.1 and `@radix-ui/react-tabs` 1.2.1).
- T19: portal scaffold. Vite + React + TypeScript with Tailwind and shadcn/ui, React Router, TanStack Query; layout shell (sidebar, user block, sign out) with placeholder pages for login, clusters, cluster detail, inference, events, API tokens and users; API client with `APIError` and a global 401 redirect to `/login`; tygo-generated types from gpucloud-api v0.3.0 (`make gen`, `make gen-check` in CI); Dockerfile and Caddyfile (static, SPA fallback, non-root); Vite dev proxy to the HTTPS dev gateway with the dev CA; unit tests with `node:test`.
- T01: repo bootstrap.
