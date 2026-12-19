# Backend image: Node.js + Express API (server.js)
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
ARG GIT_SHA=dev
ENV GIT_SHA=$GIT_SHA

# Install dependencies first so Docker can cache this layer
# when only application code changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

USER node
EXPOSE 3000
CMD ["node", "server.js"]
