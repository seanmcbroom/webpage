# Build from the repository root:
#   docker build . -t your/tag -f packaging/docker/Dockerfile

# --- Build stage: install all workspace deps, build frontend + backend ---
FROM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm ci

COPY frontend frontend
COPY backend backend
RUN npm run build -w frontend && npm run build -w backend

# --- Runtime stage: backend production deps + built output only ---
FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm ci --omit=dev -w backend && npm cache clean --force

COPY --from=build /app/backend/dist backend/dist
# The backend serves the SPA from dist/frontend-build
COPY --from=build /app/frontend/dist backend/dist/frontend-build
# Posts imported into an empty database on first start
COPY backend/seed backend/seed

# SQLite database + uploaded images. Mount a persistent volume here, or every post
# written in the editor is lost when the container is recreated.
ENV DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
VOLUME /data

USER node
WORKDIR /app/backend
EXPOSE 4882
CMD ["node", "dist/index.js"]
