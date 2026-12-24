FROM node:18-alpine as build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine
WORKDIR /app
COPY --from=build /app/build ./build
COPY --from=build /app/server.js .
COPY --from=build /app/dedup-customer-details.js .
COPY --from=build /app/package*.json ./
RUN npm ci --only=production
ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "server.js"]
