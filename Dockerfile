FROM node:26.13.1-alpine@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
ARG PUBLICAR=false
ARG INVUE_ACTIVA=false
RUN PUBLICAR=$PUBLICAR INVUE_ACTIVA=$INVUE_ACTIVA npm run build

# Imagen sin root (nginx-unprivileged), puerto 8080, fijada por digest. Igual que WebCorreduria:
# la imagen oficial de nginx necesita escribir en /var/cache/nginx y /run, y falla con tmpfs.
FROM nginxinc/nginx-unprivileged:1.30-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
