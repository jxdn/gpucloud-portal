# gpucloud-portal

[![ci](https://github.com/jxdn/gpucloud-portal/actions/workflows/ci.yaml/badge.svg)](https://github.com/jxdn/gpucloud-portal/actions/workflows/ci.yaml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Web portal for NUS-IT GPU Cloud (React + Vite + TypeScript).

> **Status: pre-alpha.** Under construction, not for production use.

Part of **NUS-IT GPU Cloud**: a self-hosted control plane that connects Kubernetes clusters, deploys and exposes LLM inference endpoints (OpenAI-compatible), and gives you kubectl from a web portal or CLI.
Start at [gpucloud-platform](https://github.com/jxdn/gpucloud-platform).

## Development

```bash
npm ci
npm run dev        # http://localhost:5173
npm run typecheck
npm run lint
npm run build      # output in dist/
```

`GPUCLOUD_API_VERSION` pins the gpucloud-api version that TypeScript types are generated from (task T19).


## License

Apache License 2.0. See [LICENSE](LICENSE).
