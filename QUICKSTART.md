# 🚀 Quick Start - Multi-Threading Version

## Bước 1: Setup

### Windows:
```bash
setup-v3.bat
```

### Linux/Mac:
```bash
chmod +x setup.sh
./setup.sh
```

### Manual:
```bash
npm install
node scripts/download-models.js
mkdir -p face_data models
```

## Bước 2: Chạy Server

```bash
# Với npm
npm start

# Hoặc trực tiếp
node server_advanced.js
```

Output:
```
[Queue] Initializing 2 worker threads...
[Worker] Recognition worker started
[Worker] Recognition worker started
[Worker] Loading face-api.js models...
[Worker] ✓ Models loaded successfully
[Queue] ✓ 2 workers initialized
✓ Recognition queue ready (multi-threaded)
================================
🚀 Server running at http://localhost:3000
📹 Waiting for ESP32 to push frames...
📊 Loaded faces: 0
🤖 Face recognition: Enabled (Multi-threaded)
🛠️  Worker threads: 2
================================
```

## Bước 3: Kiểm tra

### Test API:
```bash
curl http://localhost:3000/api/status
```

### Mở Web UI:
```
http://localhost:3000
```

## Bước 4: ESP32 Configuration

### Arduino Code (ESP32):
```cpp
// ESP32 config
const char* serverUrl = "http://YOUR_SERVER_IP:3000/push-frame";

// Trong loop()
void loop() {
  camera_fb_t* fb = esp_camera_fb_get();
  
  // POST frame to server
  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("Content-Type", "image/jpeg");
  int httpCode = http.POST(fb->buf, fb->len);
  
  esp_camera_fb_return(fb);
  delay(100); // 10 fps
}
```

## Performance Check

### Stream FPS:
```bash
# Mở browser console tại http://localhost:3000
# Xem stream, should be 25-30 fps
```

### Recognition Stats:
```bash
watch -n 1 'curl -s http://localhost:3000/api/status | jq .server.recognitionStats'
```

Output:
```json
{
  "totalProcessed": 124,
  "totalFailed": 0,
  "averageTime": 287,
  "queueSize": 0,
  "workers": 2,
  "busyWorkers": 1,
  "processing": 1
}
```

## Tuning

### Nhanh hơn (trong server_advanced.js):
```javascript
const OPTIMIZATIONS = {
  inputSize: 224,        // Giảm
  scoreThreshold: 0.6,   // Tăng
  maxFaces: 2,
  resizeImage: true
};
const RECOGNITION_THROTTLE = 1000; // Tăng
```

### Chính xác hơn:
```javascript
const OPTIMIZATIONS = {
  inputSize: 416,        // Tăng
  scoreThreshold: 0.4,   // Giảm
  maxFaces: 5,
  resizeImage: false
};
const RECOGNITION_THROTTLE = 200; // Giảm
```

### Thêm Workers:
```javascript
const recognitionQueue = new RecognitionQueue(4); // 4 workers
```

## Docker

### Build:
```bash
docker-compose build
```

### Run:
```bash
docker-compose up -d
```

### Logs:
```bash
docker-compose logs -f face-server
```

### Stats:
```bash
docker stats esp32-face-server
```

## Troubleshooting

### Port 3000 đang dùng:
```javascript
// Trong server_advanced.js
const SERVER_PORT = process.env.PORT || 3001; // Đổi port
```

### Workers crash:
```bash
# Check logs
docker-compose logs -f

# Restart
docker-compose restart face-server
```

### Slow performance:
```bash
# Giảm workers
const recognitionQueue = new RecognitionQueue(1);

# Giảm input size
inputSize: 224
```

## Next Steps

1. ✅ Train faces: `POST /api/learn`
2. ✅ Test recognition: `GET /api/recognize`
3. ✅ Monitor stats: `GET /api/status`
4. ✅ Optimize config cho use case của bạn

## Docs

- [MULTITHREADING_GUIDE.md](MULTITHREADING_GUIDE.md)
- [OPTIMIZATION_GUIDE.md](OPTIMIZATION_GUIDE.md)
- [README_v3_MULTITHREADING.md](README_v3_MULTITHREADING.md)

---

**Ready to go!** 🎉
