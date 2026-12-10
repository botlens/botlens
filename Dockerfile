# botlens: AI crawler analytics for your server logs.
#   docker run -d -p 127.0.0.1:4300:4300 -e BOTLENS_PASSWORD=... -v botlens-data:/data -v /var/log/nginx:/logs:ro ghcr.io/botlens/botlens
FROM node:24-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json tsup.config.ts ./
COPY src ./src
RUN npm run build

FROM node:24-slim
# The ssh client lets projects read logs from other servers (mount your keys at /home/node/.ssh).
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssh-client \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json LICENSE ./
COPY --from=build /src/dist ./dist
ENV NODE_ENV=production BOTLENS_HOME=/data
RUN mkdir -p /data /logs && chown node:node /data
USER node
VOLUME /data
EXPOSE 4300
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:4300/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
# Any botlens command works: docker run ... ghcr.io/botlens/botlens /logs/access.log
ENTRYPOINT ["node", "/app/dist/cli.js"]
CMD ["app", "--host", "0.0.0.0", "--no-open"]
