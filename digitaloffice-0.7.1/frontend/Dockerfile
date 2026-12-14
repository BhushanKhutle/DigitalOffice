FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
# Reproducible install: `npm ci` uses the committed lockfile exactly.
# Until package-lock.json is committed, fall back to `npm install` (and print a warning).
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; \
    else echo "WARNING: package-lock.json missing - builds are not reproducible. Run 'npm install' and commit the lockfile." \
         && npm install --no-audit --no-fund; fi
COPY . .
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
# `npm run build` = TypeScript type check + vite build. A type error stops the image build.
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
