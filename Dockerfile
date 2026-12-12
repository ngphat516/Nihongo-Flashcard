# Image dùng chung cho service app (server) và migrate (db/prepare.js) trong docker-compose.yml.
FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
# --omit=optional: bỏ gói native không dùng (@napi-rs/canvas của pdfjs-dist; server chỉ gửi file build và cmaps
# của pdf.js cho trình duyệt) và pg-cloudflare (chỉ dùng trên Cloudflare Workers).
RUN npm ci --omit=dev --omit=optional && npm cache clean --force

# Chỉ chép code cần chạy; .dockerignore bỏ test, ảnh review, tài liệu và mọi file .env.
COPY server ./server
COPY db ./db
COPY core ./core
COPY pages ./pages
COPY styles ./styles
COPY dev ./dev
COPY index.html ./

# Code thuộc root, tiến trình chạy bằng user node nên không sửa được code.
USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
