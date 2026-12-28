# Climate Guessr: static site served by nginx (plain HTTP; TLS is terminated upstream).
#
# Chart data is NOT generated here. Before building, run:
#   python scripts/generate_charts.py
#   python scripts/generate_world_grid.py
#   python scripts/generate_koppen_grid.py

FROM docker.io/library/node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
# Fail early if the data step was skipped or a referenced chart is missing
RUN node -e ' \
  const fs = require("fs"); \
  const f = "public/data/locations.json"; \
  const locs = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : []; \
  const missing = locs.flatMap(l => [l.walter_lieth_chart, l.diurnal_june_chart]).filter(p => !fs.existsSync("public" + p)); \
  if (!locs.length || missing.length) { \
    console.error("Chart data missing or incomplete; run scripts/generate_charts.py first.", missing); \
    process.exit(1); \
  } \
  const grid = "public/data/world_grid.bin"; \
  if (!fs.existsSync(grid) || fs.statSync(grid).size !== 720 * 1440 * 2 * 2) { \
    console.error("World grid missing or incomplete; run scripts/generate_world_grid.py first."); \
    process.exit(1); \
  } \
  const koppen = "public/data/koppen.bin"; \
  if (!fs.existsSync(koppen) || fs.statSync(koppen).size !== 1800 * 3600) { \
    console.error("Koppen-Geiger grid missing or incomplete; run scripts/generate_koppen_grid.py first."); \
    process.exit(1); \
  } \
  console.log("Packaging " + locs.length + " locations");'
RUN npm run build

FROM docker.io/library/nginx:stable-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
