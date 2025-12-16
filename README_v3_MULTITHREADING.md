# ESP32-CAM Face Recognition Server v3.0
## Multi-Threaded Architecture với Hiệu năng Tối ưu

### 🎯 Tính năng chính

#### ✨ Version 3.0 - Multi-Threading
- **Worker Threads Pool**: Tách luồng stream & nhận diện
- **Queue System**: Xử lý tasks parallel, không block
- **Auto-scaling**: Tự động phân phối tasks
- **Performance**: Nhanh hơn 3-5x so với single thread

#### 🚀 Optimizations
- **Input Size**: Giảm từ 512px → 320px
- **Image Resize**: Auto resize trước khi xử lý
- **Throttling**: Giới hạn tần suất nhận diện (500ms)
- **Cache**: Lưu kết quả nhận diện (2s TTL)
- **Descriptor**: Chỉ so sánh 1 descriptor thay vì tất cả

#### 📊 Performance Metrics

| Metric | v2.0 (Single) | v3.0 (Multi) | Cải thiện |
|--------|---------------|--------------|-----------|
| Stream FPS | 5-10 fps | 25-30 fps | **3-5x** ⬆️ |
| Recognition | 800-1200ms | 200-400ms | **3-4x** ⬆️ |
| CPU Cores | 1 core | 2-4 cores | **Multi-core** |
| Concurrent | 1 task | 2-4 tasks | **Parallel** |

### 📁 Kiến trúc

```
Main Thread (Stream)          Worker Thread Pool
    │                              │
    ├─ Express Server              ├─ Worker 1
    ├─ Video Stream (Realtime)     │   └─ Face Recognition
    ├─ HTTP APIs                   │
    └─ Queue Manager ──────────────├─ Worker 2
                                   │   └─ Face Recognition
                                   └─ Auto-restart on crash
```

### 🔧 Cài đặt

```bash
# Clone hoặc copy files
npm install

# Download AI models
npm run download-models

# Chạy server
npm start

# Development mode
npm run dev
```

### 🌐 API Endpoints

#### Stream & Recognition
- `POST /push-frame` - ESP32 push frames
- `GET /stream` - Xem video stream
- `GET /api/recognize` - Nhận diện từ latest frame
- `GET /capture` - Capture ảnh đơn

#### Face Management
- `POST /api/learn` - Train face từ upload
- `POST /api/learn-from-camera` - Train từ camera
- `GET /api/faces` - List tất cả faces
- `DELETE /api/face/:name` - Xóa 1 face
- `DELETE /api/faces` - Xóa tất cả

#### Status & Control
- `GET /api/status` - Server & worker stats
- `POST /api/relay` - Điều khiển relay

### 📈 Monitoring

#### Check Status:
```bash
curl http://localhost:3000/api/status
```

Response:
```json
{
  "server": {
    "queueReady": true,
    "facesCount": 5,
    "streamClients": 2,
    "framesReceived": 1234,
    "recognitionStats": {
      "totalProcessed": 456,
      "totalFailed": 2,
      "averageTime": 287,
      "queueSize": 0,
      "workers": 2,
      "busyWorkers": 1
    }
  }
}
```

### ⚙️ Configuration

#### Worker Threads (trong server_advanced.js):
```javascript
const recognitionQueue = new RecognitionQueue(2); // 2 workers

// Recommended:
// CPU 2 cores → 1-2 workers
// CPU 4 cores → 2-4 workers
// CPU 8 cores → 4-6 workers
```

#### Optimizations:
```javascript
const OPTIMIZATIONS = {
  inputSize: 320,        // Detection size (224/320/416/512)
  scoreThreshold: 0.5,   // Min confidence (0.3-0.7)
  maxFaces: 3,          // Max faces per frame
  resizeImage: true      // Auto resize
};

const RECOGNITION_THROTTLE = 500; // ms between recognitions
const CACHE_TTL = 2000;           // ms cache lifetime
```

### 🐳 Docker Deployment

#### Build & Run:
```bash
docker-compose build --no-cache
docker-compose up -d
```

#### Logs:
```bash
docker-compose logs -f face-server
```

#### Stats:
```bash
docker stats esp32-face-server
```

### 📚 Documentation

- [MULTITHREADING_GUIDE.md](MULTITHREADING_GUIDE.md) - Chi tiết về multi-threading
- [OPTIMIZATION_GUIDE.md](OPTIMIZATION_GUIDE.md) - Hướng dẫn tối ưu
- [DOCKER_GUIDE.md](DOCKER_GUIDE.md) - Docker setup
- [PUSH_STREAM_GUIDE.md](PUSH_STREAM_GUIDE.md) - ESP32 integration

### 🎯 Use Cases

#### 1. Realtime Face Recognition Door Lock
```javascript
// Auto mở cửa khi nhận diện được người
if (recognized.name !== 'Unknown') {
  await axios.post(`http://${ESP32_IP}/relay`, {
    action: 'open',
    duration: 2000
  });
}
```

#### 2. Multi-client Video Streaming
```javascript
// Nhiều clients xem stream cùng lúc
// Stream không bị lag nhờ multi-threading
```

#### 3. High-throughput Recognition
```javascript
// Xử lý nhiều recognition requests parallel
// Tận dụng multi-core CPU
```

### 🔥 Performance Tips

#### 1. Tăng tốc độ (giảm chất lượng):
```javascript
inputSize: 224,
scoreThreshold: 0.6,
RECOGNITION_THROTTLE: 1000
```

#### 2. Tăng chất lượng (chậm hơn):
```javascript
inputSize: 512,
scoreThreshold: 0.3,
RECOGNITION_THROTTLE: 100
```

#### 3. Balance (recommended):
```javascript
inputSize: 320,
scoreThreshold: 0.5,
RECOGNITION_THROTTLE: 500
```

### 🐛 Troubleshooting

#### Workers crash?
- Auto-restart implemented
- Check logs: `docker-compose logs -f`

#### Out of Memory?
- Giảm workers: `RecognitionQueue(1)`
- Giảm inputSize: `224`
- Tăng Docker memory limit

#### Slow recognition?
- Tăng workers (nếu có nhiều cores)
- Giảm inputSize
- Tăng throttle time

### 📊 Benchmarks

#### Test Setup:
- CPU: Intel i5 (4 cores)
- RAM: 8GB
- Docker: 2GB limit

#### Results:
```
Single Thread:
  - Stream: 8 fps
  - Recognition: 950ms avg
  - Throughput: 1 req/s

Multi-Thread (2 workers):
  - Stream: 28 fps
  - Recognition: 320ms avg
  - Throughput: 3-4 req/s

Multi-Thread (4 workers):
  - Stream: 30 fps
  - Recognition: 280ms avg
  - Throughput: 5-6 req/s
```

### 🚀 Production Checklist

- [x] Multi-threading enabled
- [x] Error handling & auto-restart
- [x] Graceful shutdown (SIGINT/SIGTERM)
- [x] Resource limits (Docker)
- [x] Performance monitoring
- [x] Cache optimization
- [x] Throttling
- [ ] Load balancer (for multiple servers)
- [ ] Redis cache (for distributed)
- [ ] Prometheus metrics (optional)

### 📝 License

ISC

### 👨‍💻 Version History

- **v3.0** - Multi-threading với Worker Threads
- **v2.0** - Single-thread optimizations
- **v1.0** - Basic face recognition

---

**Tốc độ tăng 3-5x, CPU utilization tối ưu!** 🎉
