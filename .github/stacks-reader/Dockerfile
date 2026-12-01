FROM node:24.22.1-bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates git python3 texlive-latex-extra texlive-pictures texlive-fonts-recommended preview-latex-style dvisvgm && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/reader
COPY package.json pnpm-lock.yaml ./
RUN npm install --global --ignore-scripts --no-audit --no-fund pnpm@11.25.0 && pnpm install --frozen-lockfile --ignore-scripts
COPY *.mjs *.py ./
