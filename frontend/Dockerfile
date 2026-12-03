# =========================
# BUILD STAGE
# =========================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependencies configuration
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy frontend source code
COPY . .

# Build Angular application
RUN npm run build -- --configuration production


# =========================
# RUNTIME STAGE
# =========================
FROM nginx:alpine

# Copy Angular production build
COPY --from=builder \
    /app/dist/portfolio-frontend/browser/ \
    /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]