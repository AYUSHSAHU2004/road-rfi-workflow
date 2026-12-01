# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:20-alpine
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --workspace @rfi/api --include-workspace-root

COPY packages/shared/src packages/shared/src
COPY apps/api/knexfile.js apps/api/docker-entrypoint.sh apps/api/
COPY apps/api/src apps/api/src

RUN mkdir uploads && chown node:node uploads
USER node
WORKDIR /app/apps/api
EXPOSE 4000
# "sh" explicitly: Windows checkouts do not keep the executable bit.
ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
