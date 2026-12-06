# =========================
# BUILD STAGE
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build -- --configuration production


# =========================
# RUNTIME STAGE
# =========================
FROM nginxinc/nginx-unprivileged:alpine

COPY --from=builder \
    /app/dist/portfolio-frontend/browser/ \
    /usr/share/nginx/html/

COPY nginx/templates/default.conf.template \
    /etc/nginx/templates/default.conf.template

ENV BACKEND_URL=http://backend:8080 \
    NGINX_ENVSUBST_FILTER=^BACKEND_URL$

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
