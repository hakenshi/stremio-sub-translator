FROM oven/bun:1-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# Install OpenCode CLI (used in-process by @opencode-ai/sdk)
RUN curl -fsSL https://opencode.ai/install | bash \
    && ln -sf /root/.opencode/bin/opencode /usr/local/bin/opencode

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY tsconfig.json ./
COPY public ./public
COPY src ./src

RUN bun run build:client

ENV HOST=0.0.0.0
ENV PORT=3333
ENV PUBLIC_BASE_URL=http://localhost:3333
ENV DB_PATH=/data/subtitles.db

VOLUME ["/data"]
EXPOSE 3333

CMD ["bun", "run", "src/index.ts"]
