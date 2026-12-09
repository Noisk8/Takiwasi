FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY scripts scripts
COPY src src
COPY worker worker
RUN npm run build
ENV NODE_ENV=production
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME ["/app/data"]
USER node
EXPOSE 3000
CMD ["node", "scripts/server.mjs"]
