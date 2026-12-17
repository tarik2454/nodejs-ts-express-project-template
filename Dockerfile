FROM node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS base
WORKDIR /app

FROM base AS build
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")" --no-audit --no-fund \
  && npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src/ src/
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 EVENTS_FILE=/app/data/events.json
COPY package.json package-lock.json ./
RUN install -d -o node -g node /app/data
COPY --from=build /app/node_modules/ ./node_modules/
COPY --from=build /app/dist/ ./dist/
COPY --chown=node:node db/events.json data/events.json

USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health/ready').then(response => { process.exitCode = response.ok ? 0 : 1 }).catch(() => { process.exitCode = 1 })"]
CMD ["node", "dist/server.js"]
