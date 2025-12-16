# Sử dụng Node.js 18 LTS (tương thích tốt với canvas)
FROM node:18-bullseye-slim

# Cài đặt dependencies cho canvas (chỉ cần thiết)
RUN apt-get update && apt-get install -y \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    python3 \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Tạo thư mục làm việc
WORKDIR /app

# Copy package files
COPY package*.json ./

# Cài đặt dependencies
RUN npm install --production

# Copy source code
COPY . .

# Download face-api models nếu chưa có
RUN node scripts/download-models.js || echo "Models already exist"

# Tạo thư mục face_data
RUN mkdir -p face_data

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/status', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start server
CMD ["node", "server_advanced.js"]
