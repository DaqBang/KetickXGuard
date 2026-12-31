FROM node:24-bookworm AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit --engine-strict
COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json ./
RUN npm run generate
COPY web ./web
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/generated ./generated
COPY --from=build /app/web/.next ./web/.next
COPY web/public ./web/public
COPY web/next.config.mjs ./web/
COPY package.json tsconfig.json ./
COPY api ./api
COPY hosting/supervise.mjs ./hosting/
USER node
CMD ["node", "hosting/supervise.mjs"]
