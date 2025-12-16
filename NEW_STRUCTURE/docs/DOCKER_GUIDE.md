# 🐳 Docker Deployment Guide

Hướng dẫn deploy ESP32-CAM Face Recognition System với Docker.

---

## 🎯 Tại sao dùng Docker?

✅ **Môi trường nhất quán**: Chạy giống nhau trên mọi hệ điều hành  
✅ **Dễ dàng deploy**: 1 lệnh để khởi động toàn bộ hệ thống  
✅ **Cô lập dependencies**: Không ảnh hưởng đến hệ thống chính  
✅ **Scalable**: Dễ dàng scale và quản lý resources  
✅ **Production-ready**: Với health checks và auto-restart

---

## 📋 Yêu cầu

- Docker >= 20.10
- Docker Compose >= 2.0
- 2GB RAM khả dụng
- 5GB disk space

### Cài đặt Docker:

**Windows:**
- Download [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop)
- Cài đặt và khởi động lại máy

**Linux:**
```bash
# Ubuntu/Debian
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt-get install docker-compose-plugin
```

**macOS:**
- Download [Docker Desktop for Mac](https://www.docker.com/products/docker-desktop)

---

## 🚀 Quick Start với Docker

### 1. Chuẩn bị:

```bash
# Clone repository
git clone <your-repo>
cd esp32-face-recognition-system

# Tạo .env file
cp .env.example .env

# Chỉnh sửa .env
nano .env  # hoặc notepad .env (Windows)
```

**Quan trọng**: Sửa `ESP32_IP` trong `.env`:
```env
ESP32_IP=192.168.1.100  # IP của ESP32-CAM
```

### 2. Build và Start:

```bash
# Build image
docker-compose build

# Start services
docker-compose up -d

# Xem logs
docker-compose logs -f
```

### 3. Truy cập:

- Web UI: http://localhost:3000
- Stream: http://localhost:3000/stream
- API: http://localhost:3000/api/status

### 4. Stop:

```bash
docker-compose down
```

---

## 🔧 Docker Compose Commands

### Quản lý containers:

```bash
# Start tất cả services
docker-compose up -d

# Start và xem logs real-time
docker-compose up

# Stop tất cả services
docker-compose down

# Restart services
docker-compose restart

# Stop và xóa volumes (careful!)
docker-compose down -v
```

### Xem logs:

```bash
# Tất cả logs
docker-compose logs

# Follow logs real-time
docker-compose logs -f

# Logs của service cụ thể
docker-compose logs face-server

# Last 100 lines
docker-compose logs --tail=100
```

### Kiểm tra trạng thái:

```bash
# Xem services đang chạy
docker-compose ps

# Xem resource usage
docker stats

# Health check
docker-compose ps
```

### Rebuild sau khi sửa code:

```bash
# Rebuild và restart
docker-compose up -d --build

# Force rebuild (no cache)
docker-compose build --no-cache
```

---

## 🎛️ Environment Variables

Tất cả configuration được quản lý qua file `.env`:

```env
# Server
PORT=3000
NODE_ENV=production

# ESP32
ESP32_IP=192.168.1.100

# Performance
WORKER_THREADS=2
MAX_MEMORY=768
RECOGNITION_THROTTLE=500

# Recognition
INPUT_SIZE=320
SCORE_THRESHOLD=0.5
MAX_FACES=3

# Security (optional)
API_KEY=your-secret-key
ENABLE_AUTH=false
```

Thay đổi và restart:
```bash
docker-compose down
docker-compose up -d
```

---

## 📊 Resource Management

### Giới hạn resources:

Trong `docker-compose.yml`:

```yaml
deploy:
  resources:
    limits:
      cpus: '1.5'      # Maximum CPU
      memory: 1G       # Maximum RAM
    reservations:
      cpus: '0.5'      # Reserved CPU
      memory: 512M     # Reserved RAM
```

### Monitoring:

```bash
# Real-time monitoring
docker stats esp32-face-recognition-server

# Logs với timestamp
docker-compose logs -f --timestamps
```

---

## 🔄 Development Mode

Dùng override file cho development:

```bash
# Start với development config
docker-compose -f docker-compose.yml -f docker/docker-compose.dev.yml up

# Hot-reload enabled
# Code changes tự động cập nhật
```

Trong development mode:
- Code được mount vào container (hot-reload)
- Debug port exposed (9229)
- Nodemon tự động restart
- Không giới hạn resources

---

## 🌐 Production Deployment

### 1. Với Nginx Reverse Proxy:

```bash
# Start với Nginx
docker-compose --profile production up -d
```

Nginx sẽ:
- Handle SSL/TLS
- Load balancing
- Caching static files
- Compression

### 2. SSL/HTTPS Setup:

Đặt SSL certificates vào `docker/ssl/`:
```
docker/ssl/
  ├── cert.pem
  └── key.pem
```

Uncomment HTTPS server trong `docker/nginx.conf`

### 3. Auto-update với Watchtower:

```bash
# Enable auto-update
docker-compose --profile auto-update up -d
```

Watchtower sẽ:
- Kiểm tra updates hàng ngày
- Tự động pull image mới
- Restart containers khi có update

---

## 🐛 Troubleshooting

### Container không start:

```bash
# Xem logs chi tiết
docker-compose logs face-server

# Xem lỗi build
docker-compose build --no-cache --progress=plain

# Kiểm tra config
docker-compose config
```

### Out of memory:

```bash
# Tăng memory limit trong docker-compose.yml
# Hoặc giảm WORKER_THREADS trong .env

# Restart Docker Desktop (Windows/Mac)
```

### Port đã được sử dụng:

```bash
# Thay đổi PORT trong .env
PORT=3001

# Hoặc stop service đang dùng port 3000
# Windows: netstat -ano | findstr :3000
# Linux: lsof -i :3000
```

### Persistent data mất:

```bash
# Luôn dùng named volumes
# Không xóa volumes khi down:
docker-compose down  # OK
docker-compose down -v  # DANGER: Xóa data!

# Backup face_data
docker cp esp32-face-recognition-server:/app/face_data ./backup/
```

### Network issues:

```bash
# Rebuild network
docker-compose down
docker network prune
docker-compose up -d

# Kiểm tra connectivity
docker-compose exec face-server ping esp32-cam-ip
```

---

## 💾 Backup & Restore

### Backup face data:

```bash
# Copy từ container
docker cp esp32-face-recognition-server:/app/face_data ./backup/face_data

# Hoặc dùng volume backup
docker run --rm -v face_data:/data -v $(pwd):/backup \
  alpine tar czf /backup/face_data.tar.gz /data
```

### Restore:

```bash
# Copy vào container
docker cp ./backup/face_data esp32-face-recognition-server:/app/

# Hoặc restore volume
docker run --rm -v face_data:/data -v $(pwd):/backup \
  alpine tar xzf /backup/face_data.tar.gz -C /
```

---

## 🔍 Health Checks

Container tự động kiểm tra health:

```bash
# Xem health status
docker-compose ps

# Logs health checks
docker inspect --format='{{json .State.Health}}' \
  esp32-face-recognition-server | jq
```

Health check mỗi 30s:
- Gửi request đến `/api/status`
- Retry 3 lần nếu fail
- Restart container nếu unhealthy

---

## 📈 Performance Tuning

### Tối ưu cho Raspberry Pi:

```env
# .env
WORKER_THREADS=1
INPUT_SIZE=320
MAX_MEMORY=512
```

### Tối ưu cho máy mạnh:

```env
# .env
WORKER_THREADS=4
INPUT_SIZE=512
MAX_MEMORY=2048
```

### Multi-stage build để giảm image size:

Image đã được tối ưu:
- Builder stage: Compile dependencies
- Runtime stage: Chỉ copy files cần thiết
- Kích thước final: ~500MB (thay vì 1.5GB)

---

## 🚀 Advanced Usage

### Multi-host deployment:

```yaml
# docker-compose.yml
services:
  face-server:
    image: your-registry/face-server:latest
    networks:
      - face-network

networks:
  face-network:
    external: true
```

### Scaling:

```bash
# Scale to 3 instances
docker-compose up -d --scale face-server=3

# With load balancer
```

### CI/CD Integration:

```yaml
# .github/workflows/docker.yml
- name: Build and push
  run: |
    docker build -t your-registry/face-server:latest .
    docker push your-registry/face-server:latest
```

---

## 📚 Tài liệu tham khảo

- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Reference](https://docs.docker.com/compose/compose-file/)
- [Best Practices](https://docs.docker.com/develop/dev-best-practices/)

---

**Happy Dockerizing! 🐳**
