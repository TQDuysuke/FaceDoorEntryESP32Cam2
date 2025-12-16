#!/bin/bash

echo "================================"
echo "ESP32-CAM Face Recognition Setup"
echo "================================"
echo ""

# Kiểm tra Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker chưa được cài đặt!"
    echo "Vui lòng cài Docker Desktop từ: https://www.docker.com/products/docker-desktop"
    exit 1
fi

echo "✓ Docker đã được cài đặt"

# Tạo file .env nếu chưa có
if [ ! -f .env ]; then
    echo "📝 Tạo file .env..."
    cp .env.example .env
    echo "⚠️  Vui lòng cập nhật ESP32_IP trong file .env"
fi

# Tạo thư mục cần thiết
echo "📁 Tạo thư mục..."
mkdir -p face_data
mkdir -p models

# Download models nếu chưa có
if [ ! -f "models/ssd_mobilenetv1_model-weights_manifest.json" ]; then
    echo "📥 Tải AI models..."
    node scripts/download-models.js
fi

echo ""
echo "✅ Setup hoàn tất!"
echo ""
echo "Để chạy server, dùng lệnh:"
echo "  docker-compose up -d"
echo ""
echo "Để xem logs:"
echo "  docker-compose logs -f"
echo ""
echo "Để dừng:"
echo "  docker-compose down"
echo ""
