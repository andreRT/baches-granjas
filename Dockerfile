# Preparo la aplicación para que se pueda ejecutar en el servidor.

FROM node:24-bookworm-slim AS compilacion
WORKDIR /aplicacion
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS servidor
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /aplicacion
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=compilacion /aplicacion/dist ./dist
COPY server ./server
COPY shared ./shared
COPY database ./database
COPY analysis ./analysis
ENV NODE_ENV=production SERVIDOR=0.0.0.0 PYTHON_EJECUTABLE=python3 MOTOR_DBSCAN=python MYSQL_LOCAL=false
USER node
EXPOSE 3001
CMD ["node","server/index.js"]
