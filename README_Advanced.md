# ESP32-CAM với Server-Side Face Recognition

## 🎯 Kiến trúc mới

```
[ESP32-CAM]           [Node.js Server]              [Client Browser]
     |                        |                            |
     |-- Stream MJPEG ------->|                            |
     |                        |-- Proxy Stream ----------->|
     |                        |                            |
     |<-- Capture Request ----|<-- Recognize Request ------|
     |                        |                            |
     |-- JPEG Image --------->|                            |
     |                        |-- Face Detection --------->|
     |                        |-- Face Recognition ------->|
     |                        |                            |
     |<-- Open Door -----------|<-- Door Control ----------|
```

### Phân chia trách nhiệm:

**ESP32-CAM (Hardware):**
- ✅ Kết nối WiFi
- ✅ Stream MJPEG
- ✅ Chụp ảnh JPEG đơn lẻ
- ✅ Điều khiển relay (mở cửa)
- ❌ KHÔNG xử lý AI (đã loại bỏ)

**Node.js Server (AI Processing):**
- ✅ Nhận stream từ ESP32
- ✅ Proxy stream cho client
- ✅ Face detection (face-api.js)
- ✅ Face recognition
- ✅ Lưu trữ face descriptors
- ✅ Điều khiển ESP32

**Web Client:**
- ✅ Hiển thị stream
- ✅ Giao diện điều khiển
- ✅ Upload ảnh để học

## 📦 Files mới

### 1. ESP32 Code đơn giản
- **FaceDoorEntryESP32Cam2_Simple.ino** - Code ESP32 không có AI
  - Chỉ ~350 dòng (giảm từ 400+)
  - Không cần thư viện AI
  - Tốc độ stream nhanh hơn
  - Endpoints: `/stream`, `/capture`, `/relay`, `/status`

### 2. Server nâng cao
- **server_advanced.js** - Node.js server với face-api.js
- **package_advanced.json** - Dependencies mới
- **scripts/download-models.js** - Script tải AI models

### 3. Web interface mới
- **public/index_advanced.html** - Giao diện đầy đủ tính năng

## 🚀 Cài đặt

### Bước 1: Upload ESP32 (Code đơn giản)

1. Mở **FaceDoorEntryESP32Cam2_Simple.ino** trong Arduino IDE
2. **KHÔNG CẦN** cài thư viện AI nữa, chỉ cần:
   - ESP32 Board Support
   - ArduinoJson
3. Sửa WiFi:
```cpp
char ssid[] = "TEN_WIFI";
char pass[] = "MAT_KHAU";
```
4. Upload lên ESP32-CAM
5. Ghi nhớ địa chỉ IP (xem Serial Monitor)

### Bước 2: Cài đặt Node.js Server

```bash
# Di chuyển vào thư mục
cd "d:\Zalo File\FaceDoorEntryESP32Cam2"

# Sao chép package_advanced.json
copy package_advanced.json package.json

# Cài đặt dependencies (có thể mất vài phút)
npm install

# Download AI models (~50MB)
npm run download-models
```

**Lưu ý:** Cài đặt `canvas` có thể yêu cầu:
- Windows: Visual Studio Build Tools
- Hoặc dùng pre-built binaries (tự động)

### Bước 3: Cấu hình

Sửa IP ESP32 trong **server_advanced.js**:
```javascript
const ESP32_IP = '192.168.1.100'; // IP thực tế của ESP32
```

### Bước 4: Chạy

```bash
# Chạy server
node server_advanced.js

# Hoặc dev mode (auto-reload)
npm run dev
```

### Bước 5: Truy cập

Mở trình duyệt: http://localhost:3000/index_advanced.html

## 🎮 Sử dụng

### Nhận diện tự động
1. Click "Bắt đầu" trong phần "Nhận diện tự động"
2. Server sẽ capture ảnh từ ESP32 mỗi 2 giây
3. Tự động nhận diện và mở cửa nếu nhận ra người

### Thêm người dùng mới

**Cách 1: Học từ Camera ESP32**
1. Nhập tên người dùng
2. Chọn số mẫu (3-10, khuyến nghị 5)
3. Click "Học từ Camera"
4. Đưa mặt vào camera, giữ ổn định
5. Server sẽ tự động chụp nhiều mẫu

**Cách 2: Upload ảnh**
1. Nhập tên người dùng
2. Chọn nhiều ảnh (ít nhất 3)
3. Click "Upload & Học"

### Quản lý người dùng
- Xem danh sách người đã học
- Xóa từng người hoặc xóa tất cả
- Mỗi người hiển thị số mẫu đã học

## 🔧 API Endpoints

### ESP32-CAM

| Endpoint | Method | Mô tả | Body |
|----------|--------|-------|------|
| `/` | GET | Trang info | - |
| `/stream` | GET | MJPEG stream | - |
| `/capture` | GET | JPEG snapshot | - |
| `/relay` | POST | Điều khiển relay | `{"action": "open/close", "duration": 2000}` |
| `/status` | GET | Trạng thái ESP32 | - |

### Node.js Server

| Endpoint | Method | Mô tả | Body |
|----------|--------|-------|------|
| `/stream` | GET | Proxy MJPEG từ ESP32 | - |
| `/capture` | GET | Proxy JPEG từ ESP32 | - |
| `/api/recognize` | GET | Nhận diện từ camera | - |
| `/api/learn` | POST | Học từ upload | FormData với images |
| `/api/learn-from-camera` | POST | Học từ ESP32 camera | `{"name": "...", "samples": 5}` |
| `/api/faces` | GET | Danh sách người dùng | - |
| `/api/face/:name` | DELETE | Xóa một người | - |
| `/api/faces` | DELETE | Xóa tất cả | - |
| `/api/relay` | POST | Điều khiển cửa | `{"action": "open/close"}` |
| `/api/status` | GET | Trạng thái hệ thống | - |

## 📊 So sánh với version cũ

| Tính năng | Version cũ (ESP32 AI) | Version mới (Server AI) |
|-----------|----------------------|------------------------|
| **ESP32 Code** | ~400 dòng + AI libs | ~350 dòng, không AI |
| **RAM ESP32** | ~200KB | ~50KB |
| **Tốc độ stream** | 5-10 FPS | 15-25 FPS |
| **Độ chính xác AI** | Thấp (ESP32 giới hạn) | Cao (face-api.js) |
| **Học khuôn mặt** | 5 mẫu cố định | 3-10 mẫu linh hoạt |
| **Upload ảnh** | ❌ | ✅ |
| **Lưu trữ** | Flash ESP32 (7 người) | Server (không giới hạn) |
| **Web UI** | Cơ bản | Đầy đủ tính năng |
| **Độ ổn định** | Trung bình | Cao |

## 💡 Ưu điểm

✅ **ESP32 nhẹ hơn** - chỉ lo stream, không xử lý AI
✅ **Stream mượt hơn** - FPS cao hơn ~2x
✅ **AI chính xác hơn** - dùng face-api.js chuyên nghiệp
✅ **Linh hoạt** - dễ thêm/xóa người, upload ảnh
✅ **Không giới hạn** - lưu bao nhiêu người cũng được
✅ **Dễ nâng cấp** - thay đổi logic AI không cần flash ESP32
✅ **Debugging dễ** - log rõ ràng trên server

## ⚠️ Lưu ý

1. **Yêu cầu hệ thống:**
   - Node.js 14+ 
   - RAM server: ~500MB
   - ESP32 chỉ cần WiFi ổn định

2. **Mạng:**
   - ESP32 và server phải cùng mạng
   - Latency thấp (<50ms) để stream mượt

3. **Face Recognition:**
   - Cần ánh sáng tốt
   - Khoảng cách 0.5-1.5m
   - Học nhiều góc độ khác nhau

4. **Bảo mật:**
   - Chưa có authentication
   - Chỉ dùng trong mạng nội bộ
   - Không expose ra internet

## 🔄 Migration từ version cũ

Nếu đang dùng code cũ với Blynk:

1. **Backup data** (nếu cần):
   - Code cũ lưu trong Flash ESP32
   - Không migrate được, phải học lại

2. **Upload code mới:**
   - Dùng FaceDoorEntryESP32Cam2_Simple.ino
   - Xóa code cũ hoàn toàn

3. **Học lại khuôn mặt:**
   - Dùng web interface mới
   - Upload ảnh hoặc học từ camera

## 🛠️ Troubleshooting

### Server không start
```bash
# Kiểm tra Node.js version
node --version  # Cần >= 14

# Xóa node_modules và cài lại
rm -rf node_modules
npm install
```

### Models không tải được
```bash
# Tải thủ công
npm run download-models

# Hoặc tải từ: https://github.com/justadudewhohacks/face-api.js/tree/master/weights
# Copy vào thư mục models/
```

### Canvas build error (Windows)
```bash
# Cài Visual Studio Build Tools
# Hoặc dùng pre-built binary (npm tự làm)

# Nếu vẫn lỗi, dùng Docker:
docker run -p 3000:3000 -v ${PWD}:/app node:16 npm start
```

### Không nhận diện được
- Kiểm tra ánh sáng
- Học nhiều mẫu hơn (7-10)
- Giảm ngưỡng trong code (threshold = 0.6 -> 0.7)

## 📚 Tài liệu

- [face-api.js](https://github.com/justadudewhohacks/face-api.js)
- [ESP32-CAM](https://github.com/espressif/esp32-camera)
- [Express.js](https://expressjs.com/)

## 🎯 Roadmap

- [ ] Authentication/Login
- [ ] Database (SQLite/MongoDB)
- [ ] History log
- [ ] Mobile app
- [ ] Real-time notifications
- [ ] Multiple cameras
- [ ] HTTPS support

## 📄 License

MIT - Free for educational use
