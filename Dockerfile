# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim
WORKDIR /app
COPY web/package.json web/package-lock.json web/
RUN npm ci --prefix web --omit=dev --ignore-scripts --no-audit --no-fund
COPY cli/ cli/
COPY web/ web/
COPY www/ www/
RUN node cli/generateNavmesh.mjs
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=5s CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/lobby').then(response => { if (!response.ok) process.exitCode = 1 }).catch(() => { process.exitCode = 1 })"]
CMD ["node", "web/server.mjs"]
