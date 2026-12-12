# POD worker. Build from the repo root:  docker build -f apps/worker/Dockerfile -t pod-worker .
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/worker/package.json apps/worker/
# web workspace manifest is needed for a consistent lockfile install, but only worker deps are installed
COPY apps/web/package.json apps/web/
RUN npm ci --workspace apps/worker --include-workspace-root=false --omit=dev --ignore-scripts
COPY packages/shared packages/shared
COPY apps/worker/src apps/worker/src
WORKDIR /app/apps/worker
ENV PORT=8787
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Node 24 runs the TypeScript sources directly (type stripping); SIGTERM triggers a graceful flush
CMD ["node", "src/index.ts"]
