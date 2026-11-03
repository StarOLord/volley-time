# Volley Time backend: один образ, три процесса — api, worker, bot (команда задаётся в compose).
# Сборка из корня репозитория: docker build -f backend/Dockerfile .

# --- build ---
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY backend/package.json backend/
RUN npm ci --workspace @volley/backend --include-workspace-root=false
COPY backend/ backend/
RUN npm --workspace @volley/backend run build \
 && npm prune --omit=dev --workspace @volley/backend --include-workspace-root=false

# --- runtime ---
FROM node:22-alpine
WORKDIR /repo/backend
ENV NODE_ENV=production
COPY --from=build /repo/node_modules /repo/node_modules
COPY --from=build /repo/backend/node_modules ./node_modules
COPY --from=build /repo/backend/dist ./dist
COPY --from=build /repo/backend/assets ./assets
COPY --from=build /repo/backend/package.json ./
USER node
EXPOSE 4000 4001
CMD ["node", "dist/main.api.js"]
