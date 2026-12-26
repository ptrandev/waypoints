# The app and its small server. Your trips are not in the image: compose.yaml mounts the published
# copy, read-only. A change to a trip needs no new build.
FROM node:24-alpine AS build
WORKDIR /waypoints
# One test runs scripts/trip.py, so the tests need Python.
RUN apk add --no-cache python3 tzdata
COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci
COPY scripts scripts
COPY templates templates
COPY demo demo
COPY web web
RUN cd web && npm test && npm run build

FROM node:24-alpine
WORKDIR /app
COPY --from=build /waypoints/web/dist web/dist
COPY web/package.json web/package.json
COPY web/server web/server
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "web/server/serve.js"]
