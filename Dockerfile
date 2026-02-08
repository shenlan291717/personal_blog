FROM node:20-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5173

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY scripts ./scripts
COPY site ./site
COPY content ./content
COPY data ./data

RUN mkdir -p /app/dist \
  && chown -R node:node /app

USER node

EXPOSE 5173
CMD ["npm", "run", "dev"]
