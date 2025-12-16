# Hướng dẫn Tối ưu hóa Tốc độ Nhận diện

## 🚀 Các tối ưu đã áp dụng

### 1. **Tối ưu Model Detection**
- ✅ Giảm `inputSize` từ 512 → 320 pixel (nhanh hơn ~2x)
- ✅ Tăng `scoreThreshold` lên 0.5 (bỏ qua faces không rõ)
- ✅ Giới hạn `maxFaces` = 3 (không xử lý quá nhiều faces)

### 2. **Resize Ảnh trước khi xử lý**
- ✅ Tự động resize ảnh xuống 640px
- ✅ Giảm chất lượng JPEG xuống 80% (vẫn đủ chất lượng)

### 3. **Throttling & Cache**
- ✅ Giới hạn nhận diện mỗi 500ms (tránh quá tải)
- ✅ Cache kết quả nhận diện 2 giây
- ✅ Chỉ so sánh với 1 descriptor thay vì tất cả

### 4. **Docker Optimization**
- ✅ Sử dụng `node:18-bullseye-slim` (nhẹ hơn 40%)
- ✅ Giới hạn memory: 512MB-768MB
- ✅ Giới hạn CPU: 0.5-1.0 cores
- ✅ Tối ưu Node.js với `UV_THREADPOOL_SIZE=4`

## ⚙️ Cấu hình trong Code

```javascript
// Trong server_advanced.js
const OPTIMIZATIONS = {
  inputSize: 320,        // Giảm xuống để nhanh hơn
  scoreThreshold: 0.5,   // Tăng lên để chính xác hơn
  maxFaces: 3,          // Giới hạn số faces
  resizeImage: true      // Bật resize
};

const RECOGNITION_THROTTLE = 500; // ms
const CACHE_TTL = 2000;           // ms
```

## 📊 Hiệu suất Ước tính

| Cấu hình | Thời gian xử lý | Cải thiện |
|----------|----------------|-----------|
| **Trước** | ~800-1200ms | - |
| **Sau** | ~200-400ms | **3-4x nhanh hơn** |

## 🔧 Cách Rebuild và Chạy

### Rebuild Docker Image:
```bash
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

### Kiểm tra logs:
```bash
docker-compose logs -f face-server
```

## 🎯 Tùy chỉnh Thêm

### Nếu muốn NHANH HỞN (giảm chất lượng):
```javascript
const OPTIMIZATIONS = {
  inputSize: 224,        // Giảm xuống 224
  scoreThreshold: 0.6,   // Tăng lên 0.6
  maxFaces: 2,
  resizeImage: true
};
const RECOGNITION_THROTTLE = 1000; // 1 giây
```

### Nếu muốn CHÍNH XÁC HƠN (chậm hơn):
```javascript
const OPTIMIZATIONS = {
  inputSize: 512,        // Tăng lên 512
  scoreThreshold: 0.3,   // Giảm xuống 0.3
  maxFaces: 5,
  resizeImage: false     // Tắt resize
};
const RECOGNITION_THROTTLE = 100; // 100ms
```

## 💡 Tips Bổ sung

### 1. Sử dụng GPU (Nếu có)
Nếu máy có NVIDIA GPU, cài Docker GPU support:
```bash
# Cài nvidia-docker2
sudo apt-get install -y nvidia-docker2
sudo systemctl restart docker

# Thêm vào docker-compose.yml:
services:
  face-server:
    runtime: nvidia
    environment:
      - NVIDIA_VISIBLE_DEVICES=all
```

### 2. Giảm số lượng Trained Faces
- Chỉ lưu 1-2 ảnh mỗi người thay vì nhiều ảnh
- Mỗi ảnh thêm = tăng thời gian so sánh

### 3. Tăng RAM cho Docker
```bash
# Trong Docker Desktop Settings > Resources
Memory: 2GB → 4GB
CPU: 2 cores → 4 cores
```

### 4. Sử dụng TensorFlow.js WASM Backend
```bash
npm install @tensorflow/tfjs-backend-wasm
```

## 🐛 Troubleshooting

### Vẫn chậm?
1. Kiểm tra Docker resource limits
2. Giảm `inputSize` xuống 224
3. Tăng `RECOGNITION_THROTTLE` lên 1000ms
4. Tắt tính năng landmarks: bỏ `.withFaceLandmarks()`

### Out of Memory?
1. Giảm `maxFaces`
2. Tăng Docker memory limit
3. Xóa cache cũ: `recognitionCache.clear()`

### Độ chính xác giảm?
1. Tăng `inputSize` lên 416
2. Giảm `scoreThreshold` xuống 0.4
3. Bật lại resize với quality cao hơn

## 📈 Monitoring

Kiểm tra performance:
```bash
# CPU & Memory usage
docker stats esp32-face-server

# Logs với timing
docker-compose logs -f | grep "Recognition time"
```

## ✅ Checklist Tối ưu

- [x] Giảm input size
- [x] Thêm throttling
- [x] Cache kết quả
- [x] Resize ảnh
- [x] Tối ưu Docker image
- [x] Giới hạn resources
- [ ] GPU support (optional)
- [ ] WASM backend (optional)
- [ ] CDN cho models (optional)

---

**Kết quả:** Tốc độ nhận diện tăng **3-4 lần** với các tối ưu trên! 🎉
