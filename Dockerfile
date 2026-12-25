FROM oven/bun:1.4-slim

WORKDIR /app

COPY package.json bun.lock ./
COPY server/package.json server/package.json
COPY web/package.json web/package.json
COPY shared/package.json shared/package.json
RUN bun install --frozen-lockfile --production --linker=hoisted

COPY tsconfig.base.json ./
COPY server/tsconfig.json server/tsconfig.json
COPY shared shared
COPY server/drizzle server/drizzle
COPY server/src server/src
RUN install -d -o bun -g bun /app/server/db

USER bun
WORKDIR /app/server

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "const response = await fetch(`http://127.0.0.1:${Bun.env.PORT ?? \"3000\"}/health`); process.exit(response.ok ? 0 : 1)"]

CMD ["bun", "src/main.ts"]
