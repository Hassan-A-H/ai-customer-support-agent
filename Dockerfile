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

# Only these two demo records need in-place writes. Keep the rest root-owned.
RUN chown node:node data/orders.json data/tickets.json \
    && chmod 600 data/orders.json data/tickets.json

USER node
# Check permissions as the runtime user without changing the sample data.
RUN test "$(id -u)" -ne 0 \
    && test -w data/orders.json \
    && test -w data/tickets.json \
    && test ! -w data

EXPOSE 3000
CMD ["node", "server.js"]
