# 🐳 Docker Setup - ESP32-CAM Face Recognition

## Tại sao dùng Docker?

✅ **Không cần cài build tools** - Tránh lỗi Visual Studio, Python, node-gyp  
✅ **Môi trường nhất quán** - Chạy giống nhau trên Windows/Mac/Linux  
✅ **Dễ deploy** - Đóng gói toàn bộ dependencies  
✅ **Tự động canvas** - Pre-built trong Docker image  

## Yêu cầu

- Docker Desktop (Windows/Mac) hoặc Docker Engine (Linux)
- Node.js (chỉ để download models, không cần build)

## Cài đặt Docker Desktop

### Windows:
1. Tải từ: https://www.docker.com/products/docker-desktop
2. Cài đặt và khởi động Docker Desktop
3. Đảm bảo WSL2 được bật (Docker sẽ hướng dẫn)

### Mac:
```bash
brew install --cask docker
# Hoặc tải từ trang chủ Docker
```

### Linux:
```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
```

## 🚀 Cách sử dụng

### Bước 1: Cấu hình

```bash
# Tạo file .env từ template
copy .env.example .env

# Sửa IP ESP32 trong file .env
ESP32_IP=192.168.1.100  # IP thực tế của ESP32
```

### Bước 2: Download AI Models (chạy trước khi build Docker)

```bash
# Cài dependencies tạm để download models
npm install axios

# Download models
node scripts/download-models.js
```

**Lưu ý:** Models sẽ được lưu vào thư mục `models/` (~50MB). Docker sẽ copy vào container.

### Bước 3: Build và chạy

#### Cách 1: Dùng script tự động (Windows)
```bash
setup.bat
docker-compose up -d
```

#### Cách 2: Manual
```bash
# Build Docker image
docker-compose build

# Chạy container
docker-compose up -d

# Xem logs
docker-compose logs -f
```

### Bước 4: Truy cập

Mở trình duyệt: http://localhost:3000/index_advanced.html

## 📋 Lệnh Docker thường dùng

```bash
# Khởi động
docker-compose up -d

# Dừng
docker-compose down

# Xem logs
docker-compose logs -f

# Restart
docker-compose restart

# Xem status
docker-compose ps

# Vào shell trong container
docker-compose exec face-server sh

# Xóa container và volumes
docker-compose down -v

# Rebuild image (sau khi thay đổi code)
docker-compose up -d --build
```

## 🔧 Cấu hình

### Environment Variables (.env file)

```env
ESP32_IP=192.168.1.100    # IP của ESP32-CAM
PORT=3000                  # Port server
NODE_ENV=production        # Mode: production/development
```

### Volumes

Docker mount 2 thư mục:

1. **face_data/** - Lưu trữ khuôn mặt đã học (persistent)
2. **models/** - AI models (chỉ đọc)

Data sẽ không bị mất khi restart container.

## 🛠️ Development Mode

Nếu muốn sửa code mà không rebuild Docker:

1. Uncomment dòng volumes trong `docker-compose.yml`:
```yaml
volumes:
  - ./server_advanced.js:/app/server_advanced.js
  - ./public:/app/public
```

2. Restart container:
```bash
docker-compose restart
```

## 🌐 Network

Container chạy trong bridge network `esp32-network`. Để kết nối ESP32:

- ESP32 và máy chạy Docker phải **cùng mạng WiFi**
- Docker có thể truy cập IP của ESP32 qua host network

### Kiểm tra kết nối:

```bash
# Ping ESP32 từ container
docker-compose exec face-server ping 192.168.1.100

# Test capture
docker-compose exec face-server curl http://192.168.1.100/status
```

## 📊 Resource Usage

Container sử dụng:
- RAM: ~300-500MB
- CPU: ~10-30% (khi nhận diện)
- Disk: ~200MB (image) + models (~50MB)

## 🐛 Troubleshooting

### Container không start
```bash
# Xem logs chi tiết
docker-compose logs

# Xem status
docker-compose ps
```

### Không kết nối được ESP32
```bash
# Kiểm tra network
docker-compose exec face-server ping $ESP32_IP

# Kiểm tra .env file
cat .env
```

### Port 3000 đã được sử dụng
```yaml
# Sửa trong docker-compose.yml
ports:
  - "3001:3000"  # Đổi 3000 thành port khác
```

### Models không load
```bash
# Download lại models
node scripts/download-models.js

# Rebuild Docker
docker-compose up -d --build
```

### Muốn xem IP container
```bash
docker inspect esp32-face-server | grep IPAddress
```

## 🔄 Update Code

Sau khi sửa code:

```bash
# Option 1: Rebuild
docker-compose up -d --build

# Option 2: Chỉ restart (nếu mount volumes)
docker-compose restart
```

## 📦 Production Deployment

### Chạy trên server Linux:

```bash
# Clone code
git clone <your-repo>
cd FaceDoorEntryESP32Cam2

# Setup
cp .env.example .env
nano .env  # Sửa ESP32_IP

# Download models
node scripts/download-models.js

# Start
docker-compose up -d

# Auto-start on boot
docker-compose up -d --restart unless-stopped
```

### Chạy với reverse proxy (Nginx):

```nginx
server {
    listen 80;
    server_name esp32cam.local;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    # Stream endpoint
    location /stream {
        proxy_pass http://localhost:3000/stream;
        proxy_buffering off;
        proxy_cache off;
    }
}
```

## 🚀 Performance Tips

1. **Giảm image size:**
```dockerfile
# Dùng alpine thay vì bullseye (nhẹ hơn)
FROM node:18-alpine
```

2. **Multi-stage build:**
```dockerfile
# Stage 1: Build
FROM node:18-bullseye as builder
...

# Stage 2: Runtime
FROM node:18-alpine
COPY --from=builder /app /app
```

3. **Limit resources:**
```yaml
services:
  face-server:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 1G
```

## 📝 Docker vs Native

| Feature | Native (npm install) | Docker |
|---------|---------------------|--------|
| Setup time | 10-30 min | 5 min |
| Build tools | Cần VS, Python | Không cần |
| Cross-platform | Khó | Dễ |
| Resource | Ít hơn | Nhiều hơn ~100MB |
| Deploy | Phức tạp | Đơn giản |

## 🎯 Kết luận

Docker giải quyết hoàn toàn vấn đề:
- ❌ Canvas build errors
- ❌ Visual Studio requirements  
- ❌ Python version conflicts
- ❌ Node.js version issues

Chỉ cần:
```bash
docker-compose up -d
```

Và hệ thống chạy ngay! 🎉
