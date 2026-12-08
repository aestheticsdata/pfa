# syntax=docker/dockerfile:1
#
# The API as a container image (PFA-308). Production still runs under pm2 (deploy-api.sh); this
# image is built by the CI on every master push and kept on ks-b, tagged with the commit, so the
# switch to containers is a decision, not a project.
#
# Built from nest-api/ alone: the API imports nothing outside its own folder.
#   docker build -t pfa-api nest-api

# ---- base: Node and pnpm, shared by every stage ----------------------------------------------
FROM node:24.11.1-bookworm-slim AS base
# The `packageManager` pin in package.json. Installed with npm: the corepack bundled with Node 24
# cannot start pnpm 12 (it looks for a `bin/pnpm.cjs` that pnpm 12 no longer ships).
RUN npm install -g pnpm@12.2.1 && npm cache clean --force
WORKDIR /app

# ---- deps: only the manifests, so this layer is reused until the lockfile changes -------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---- build: sources on top of the cached deps -------------------------------------------------
FROM deps AS build
COPY . .
# `prisma generate` reads DATABASE_URL from prisma.config.ts but never connects: a placeholder is
# enough at build time. The real one comes from the environment the container runs in.
RUN DATABASE_URL="mysql://build:build@localhost:3306/build" pnpm build:deploy

# ---- runtime: what the API needs to start, run as the unprivileged `node` user ----------------
FROM base AS runtime
ENV NODE_ENV=production
# `start:prod` loads tsconfig-paths, a dev dependency, so node_modules ships whole for now.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/generated ./generated
COPY --from=build --chown=node:node /app/package.json /app/tsconfig.json ./
USER node
EXPOSE 6100
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:6100/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "-r", "tsconfig-paths/register", "dist/src/main.js"]
