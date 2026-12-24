FROM node:18-alpine as build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine
WORKDIR /app
COPY --from=build /app/build ./build
COPY --from=build /app/survey.html .
COPY --from=build /app/logo.png ./build/logo.png
COPY --from=build /app/server.js .
COPY --from=build /app/dedup-customer-details.js .
COPY --from=build /app/package*.json ./
RUN npm ci --only=production
ENV NODE_ENV=production
ENV GEMINI_API_KEY=AIzaSyCpZd8r9vM43rZRvKmkqqwEXD-PARxmAiU
EXPOSE 8080
CMD ["node", "server.js"]
