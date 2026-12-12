# Etapa 1: compilar Angular con las dependencias del lockfile.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Etapa 2: servir solo el resultado compilado.
FROM nginx:alpine
COPY --from=build /app/dist/mesaverso-s4/browser/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
