FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# La compilación exige un secreto; el de verdad llega al arrancar desde .env
RUN NEXTAUTH_SECRET=solo-para-compilar npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY package.json skynet_system.sh ./
RUN echo 'module.exports = { serverExternalPackages: ["all-the-cities"] };' > next.config.js \
  && mkdir -p data src/db modelos .next/cache && chmod -R a+rwX .next/cache
USER node
EXPOSE 3010
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3010"]
