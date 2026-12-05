# Stage 1: Dependencias
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev

# Stage 2: Imagen final ligera sin usuario root
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

RUN chown -R node:node /app
USER node

EXPOSE 8002
CMD ["node", "src/index.js"]
