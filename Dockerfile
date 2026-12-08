# syntax=docker/dockerfile:1

# Debian, not Alpine: sharp and the other tools ship glibc binaries.
FROM node:26.14.0-trixie-slim AS build
# The image step otherwise runs as many tasks at once as the machine has cores.
ENV UV_THREADPOOL_SIZE=2 \
    VIPS_CONCURRENCY=1 \
    ASTRO_TELEMETRY_DISABLED=1
WORKDIR /src
# The address the pages name themselves by: canonical links, hreflang and the sitemap. The image
# has none of its own, and the npm script would quietly fill a local one, so it is asked for first.
ARG SITE_URL
RUN test -n "$SITE_URL" || { echo "SITE_URL is not set: build with --build-arg SITE_URL=https://the.site.address" >&2; exit 1; }
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund
COPY . .
ARG BASE_PATH=/
# The commit the footer names. The build context has no git history to ask.
ARG SITE_COMMIT=""
# The build reads the latest releases from GitHub, which nothing in the build context shows
# changing: a new value here, such as the run's number, keeps a cached build from keeping old ones.
ARG RELEASES_REFRESH=""
# 1 makes the build fail when it had to use the fallback release data or lacks a file; empty is not strict.
ARG RELEASES_STRICT=""
# Another address for GitHub's API. A closed one shows what a build does with GitHub out of reach.
ARG RELEASES_API_URL=""
# GitHub's token is a secret, never an argument or a layer. A build given none has an empty one,
# which is the same as none: GitHub then allows fewer requests an hour.
RUN --mount=type=secret,id=github_token,env=GITHUB_TOKEN \
    SITE_URL="$SITE_URL" BASE_PATH="$BASE_PATH" SITE_COMMIT="$SITE_COMMIT" RELEASES_STRICT="$RELEASES_STRICT" \
    RELEASES_API_URL="$RELEASES_API_URL" nice -n 19 npm run build

FROM caddy:2.11.9-alpine
LABEL org.opencontainers.image.title="Romanian Whist website" \
      org.opencontainers.image.source="https://github.com/conectionist/romanian_whist_site" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/dist /srv
COPY LICENSE /usr/share/licenses/romanian_whist_site/LICENSE
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
