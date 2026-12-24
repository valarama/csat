FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN chmod +x node_modules/.bin/react-scripts && npm run build

# Production stage: Node.js Express server (serves static build + API endpoints)
FROM node:22-alpine

WORKDIR /app

# Copy only production dependencies and server
COPY package*.json ./
RUN npm install --omit=dev

# Copy built React app and Express server
COPY --from=build /app/build ./build
COPY server.js ./
COPY .env ./

EXPOSE 8080
CMD ["node", "server.js"]
