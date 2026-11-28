# Portal image: static files served by Caddy with SPA fallback (doc 11 §2.2).
# Base images are pinned by tag and multi-arch index digest (ADR 0002).

# The build runs on the build machine's architecture: dist/ is arch-neutral,
# so npm ci never runs under emulation in multi-arch builds.
FROM --platform=$BUILDPLATFORM node:26.13.1-alpine3.24@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
RUN addgroup -S -g 10001 portal \
	&& adduser -S -D -H -u 10001 -G portal portal \
	&& chown -R 10001:10001 /data /config
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
# Non-root. The caddy binary has cap_net_bind_service, so port 80 still works;
# set PORT (e.g. 8080) where file capabilities are not allowed.
USER 10001:10001
EXPOSE 80
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
