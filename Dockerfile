FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
ARG VITE_WS_URL
ARG VITE_TURN_URL
ARG VITE_TURN_USERNAME
ARG VITE_TURN_CREDENTIAL
ENV VITE_WS_URL=$VITE_WS_URL \
    VITE_TURN_URL=$VITE_TURN_URL \
    VITE_TURN_USERNAME=$VITE_TURN_USERNAME \
    VITE_TURN_CREDENTIAL=$VITE_TURN_CREDENTIAL
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN pnpm install --frozen-lockfile
COPY client client
COPY server server
RUN pnpm build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=5000
COPY --from=build /app/server/package.json ./server/package.json
RUN cd server && npm install --omit=dev --ignore-scripts
COPY --from=build /app/server/*.js ./server/
COPY --from=build /app/client/build ./client/build
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1
CMD ["node","server/server.js"]
