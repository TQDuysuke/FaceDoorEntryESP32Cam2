# 📡 Kiến trúc Push Stream - ESP32 → Server

## 🎯 Thay đổi kiến trúc

### Trước (Pull Mode):
```
Server → (GET /stream) → ESP32
        ← (MJPEG Stream) ←
```

### Sau (Push Mode) ✅:
```
ESP32 → (POST /push-frame + JPEG) → Server → Broadcast → Clients
```

## 🔄 Luồng hoạt động

1. **ESP32-CAM** chụp ảnh liên tục (mỗi 100ms = ~10 FPS)
2. **ESP32** POST ảnh JPEG đến `http://SERVER_IP:3000/push-frame`
3. **Server** nhận ảnh và broadcast đến tất cả clients đang kết nối `/stream`
4. **Clients** (browsers) nhận MJPEG stream từ server

## ✨ Lợi ích

✅ **ESP32 chủ động** - không cần server fetch  
✅ **Dễ debug** - thấy rõ luồng dữ liệu  
✅ **NAT friendly** - ESP32 chỉ cần kết nối ra ngoài  
✅ **Flexible** - Server có thể ở bất kỳ đâu  
✅ **Multi-client** - 1 ESP32 → N clients qua server  

## 🚀 Cài đặt nhanh

### 1️⃣ Khởi động Server

```bash
# Nếu dùng Docker
docker-compose up -d

# Hoặc native
node server_advanced.js
```

Server sẽ lắng nghe tại: `http://YOUR_IP:3000/push-frame`

### 2️⃣ Upload code ESP32

1. Mở `ESP32_PushStream.ino` trong Arduino IDE
2. Sửa WiFi:
```cpp
char ssid[] = "TEN_WIFI";
char pass[] = "MAT_KHAU";
```

3. **QUAN TRỌNG** - Sửa IP server:
```cpp
String serverIP = "192.168.1.101";  // IP máy chạy Node.js
```

Để tìm IP máy của bạn:
- Windows: `ipconfig` → IPv4 Address
- Mac/Linux: `ifconfig` hoặc `ip addr`

4. Upload lên ESP32-CAM

### 3️⃣ Kiểm tra

**ESP32 Serial Monitor:**
```
WiFi connected!
ESP32-CAM IP: http://192.168.1.100
Will push frames to: http://192.168.1.101:3000/push-frame
✓ Setup complete!
Stats: Pushed=100, Failed=0, Success Rate=100.0%
```

**Server logs:**
```
Client connected to stream. Total clients: 1
```

**Truy cập:**
- Server: http://localhost:3000 hoặc http://YOUR_IP:3000
- ESP32 Control: http://ESP32_IP (http://192.168.1.100)

## 🔧 Cấu hình

### Thay đổi FPS (trên ESP32)

Sửa trong code ESP32:
```cpp
int pushInterval = 100; // 100ms = 10 FPS
// 50ms = 20 FPS (cao hơn, tốn băng thông)
// 200ms = 5 FPS (thấp hơn, tiết kiệm)
```

Hoặc qua API (không cần flash lại):
```bash
# POST đến ESP32
curl -X POST http://192.168.1.100/config \
  -H "Content-Type: application/json" \
  -d '{"pushInterval": 50}'
```

### Thay đổi Server IP động

Không cần flash lại ESP32:

1. Mở http://ESP32_IP (ví dụ: http://192.168.1.100)
2. Nhập Server IP mới
3. Click "Update Config"

Hoặc qua API:
```bash
curl -X POST http://192.168.1.100/config \
  -H "Content-Type: application/json" \
  -d '{"serverIP": "192.168.1.101", "serverPort": 3000}'
```

## 📊 Monitoring

### ESP32 Status
```bash
curl http://ESP32_IP/status
```

Response:
```json
{
  "relay": false,
  "ip": "192.168.1.100",
  "rssi": -45,
  "uptime": 3600,
  "serverIP": "192.168.1.101",
  "framesPushed": 36000,
  "failedPushes": 12,
  "pushInterval": 100
}
```

### Server Status
```bash
curl http://SERVER_IP:3000/api/status
```

Response:
```json
{
  "esp32": { ... },
  "server": {
    "modelLoaded": true,
    "facesCount": 3,
    "streamClients": 2,
    "framesReceived": 36000,
    "hasLatestFrame": true
  }
}
```

## 🐛 Troubleshooting

### ESP32 không push được

**Lỗi:** `Push failed: -1`

Nguyên nhân: Không kết nối được server

Giải pháp:
```bash
# 1. Ping server từ máy tính
ping 192.168.1.101

# 2. Kiểm tra server đang chạy
curl http://192.168.1.101:3000/api/status

# 3. Kiểm tra firewall Windows
# Control Panel → Windows Defender Firewall → Allow an app
# Cho phép Node.js

# 4. Tắt firewall tạm để test
# (không khuyến nghị trong production)
```

### Server không nhận frames

**Triệu chứng:** `framesReceived: 0` trong status

Kiểm tra:
```bash
# Test push frame thủ công
curl -X POST http://SERVER_IP:3000/push-frame \
  -H "Content-Type: image/jpeg" \
  --data-binary @test.jpg

# Xem server logs
docker-compose logs -f  # Nếu dùng Docker
# hoặc terminal chạy node
```

### Stream bị lag/giật

Giảm FPS trên ESP32:
```cpp
int pushInterval = 200; // 5 FPS thay vì 10 FPS
```

Hoặc giảm quality:
```cpp
config.jpeg_quality = 20; // Tăng từ 12 (quality thấp hơn, nhẹ hơn)
```

### Lỗi 404 khi truy cập

**URL đúng:**
- ✅ `http://localhost:3000` → redirect to `/index_advanced.html`
- ✅ `http://localhost:3000/index_advanced.html`

**URL sai:**
- ❌ `http://localhost:3000/index.html` (file cũ)

### ESP32 và Server khác mạng

Nếu ESP32 ở mạng A, Server ở mạng B:

1. **Dùng VPN** hoặc **Ngrok**:
```bash
# Trên máy chạy server
ngrok http 3000

# Ngrok sẽ cho URL: https://abc123.ngrok.io
# Cập nhật trong ESP32:
String serverIP = "abc123.ngrok.io";
int serverPort = 443; // HTTPS
String pushEndpoint = "/push-frame";
```

2. **Port forwarding** router (nếu server có IP public)

## 📈 Performance Tips

### Tối ưu bandwidth

```cpp
// ESP32 - Giảm resolution
config.frame_size = FRAMESIZE_QVGA; // 320x240

// Tăng JPEG quality (số càng cao, file càng nhỏ)
config.jpeg_quality = 20; // Thay vì 12

// Giảm FPS
int pushInterval = 150; // ~6 FPS
```

### Multiple ESP32 → 1 Server

Mỗi ESP32 push đến cùng endpoint, server sẽ mix frames:

```cpp
// ESP32 #1
String serverIP = "192.168.1.101";

// ESP32 #2 (cùng server)
String serverIP = "192.168.1.101";
```

**Lưu ý:** Frames sẽ bị mix. Nếu muốn tách riêng, thêm ID:

Server cần modify:
```javascript
app.post('/push-frame/:cameraId', ...)
```

ESP32:
```cpp
String pushEndpoint = "/push-frame/cam1";
```

## 🔒 Security

### Thêm authentication (Optional)

**Server:**
```javascript
const API_KEY = 'your-secret-key';

app.post('/push-frame', (req, res) => {
  const authKey = req.headers['x-api-key'];
  if (authKey !== API_KEY) {
    return res.status(401).send('Unauthorized');
  }
  // ... rest of code
});
```

**ESP32:**
```cpp
http.addHeader("X-API-Key", "your-secret-key");
```

## 📝 Tổng kết

| Feature | Pull Mode (cũ) | Push Mode (mới) |
|---------|---------------|----------------|
| Connection | Server → ESP32 | ESP32 → Server |
| NAT | Khó | Dễ |
| Debug | Khó | Dễ |
| Scalability | Thấp | Cao |
| Bandwidth | Cao | Thấp |
| Control | Server | ESP32 |

Push mode tốt hơn cho hầu hết use cases! 🎉
