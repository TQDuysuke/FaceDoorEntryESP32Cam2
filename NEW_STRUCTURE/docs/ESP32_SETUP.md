# 📖 ESP32-CAM Setup Guide

Hướng dẫn chi tiết cài đặt và cấu hình ESP32-CAM với Arduino IDE.

---

## 📋 Yêu cầu phần cứng

### ESP32-CAM Module:
- **Khuyến nghị**: AI Thinker ESP32-CAM
- **Alternatives**: ESP32-CAM-MB, M5Stack Camera, WROVER CAM

### FTDI Programmer (để upload code):
- FTDI FT232RL USB to TTL Serial Adapter
- Hoặc CP2102 USB to UART Bridge

### Phụ kiện:
- Cáp USB
- Dây jumper (female-female)
- Power supply 5V (hoặc qua USB)
- Relay module (tùy chọn - để điều khiển cửa)

---

## 🔌 Kết nối phần cứng

### 1. Kết nối FTDI để upload code:

```
ESP32-CAM        FTDI Adapter
--------------------------------
5V          <->  VCC (5V)
GND         <->  GND
U0R (RX)    <->  TX
U0T (TX)    <->  RX
IO0         <->  GND (khi upload)
```

**⚠ LƯU Ý:**
- Kết nối IO0 to GND **CHỈ KHI UPLOAD CODE**
- Ngắt kết nối IO0-GND sau khi upload để chạy bình thường
- Đảm bảo cấp nguồn đủ 5V, dòng tối thiểu 500mA

### 2. Kết nối Relay (tùy chọn):

```
ESP32-CAM        Relay Module
--------------------------------
GPIO 2      <->  IN (Signal)
5V          <->  VCC
GND         <->  GND
```

### 3. Sơ đồ kết nối:

```
      ┌──────────────┐
      │  FTDI/USB    │
      │   Adapter    │
      └──────┬───────┘
             │ USB
      ┌──────▼───────┐        ┌──────────┐
      │   ESP32-CAM  ├────────►  Relay   │
      │   AI Thinker │ GPIO2  │  Module  │
      └──────┬───────┘        └────┬─────┘
             │                     │
          Camera                 Door Lock
```

---

## 💻 Cài đặt Arduino IDE

### 1. Download Arduino IDE:
- Truy cập: https://www.arduino.cc/en/software
- Download phiên bản mới nhất (khuyến nghị >= 1.8.19)
- Cài đặt theo hướng dẫn cho hệ điều hành của bạn

### 2. Thêm ESP32 Board Manager:

**Bước 1:** Mở Arduino IDE  
**Bước 2:** Vào `File -> Preferences`  
**Bước 3:** Trong "Additional Board Manager URLs", thêm:

```
https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
```

**Bước 4:** Click OK

**Bước 5:** Vào `Tools -> Board -> Boards Manager`  
**Bước 6:** Tìm "esp32" và cài đặt "esp32 by Espressif Systems"  
**Bước 7:** Đợi cài đặt hoàn tất (có thể mất vài phút)

### 3. Cài đặt thư viện:

**ArduinoJson:**
1. Vào `Sketch -> Include Library -> Manage Libraries`
2. Tìm "ArduinoJson"
3. Cài đặt "ArduinoJson by Benoit Blanchon" (version >= 6.0.0)

---

## 🛠️ Cấu hình Board

### 1. Chọn Board:
```
Tools -> Board -> ESP32 Arduino -> AI Thinker ESP32-CAM
```

### 2. Cấu hình chi tiết:

| Setting | Value |
|---------|-------|
| **Board** | AI Thinker ESP32-CAM |
| **Upload Speed** | 115200 |
| **CPU Frequency** | 240MHz (WiFi/BT) |
| **Flash Frequency** | 80MHz |
| **Flash Mode** | QIO |
| **Flash Size** | 4MB (32Mb) |
| **Partition Scheme** | Huge APP (3MB No OTA/1MB SPIFFS) |
| **Core Debug Level** | None |
| **Port** | COM X (Windows) hoặc /dev/ttyUSB0 (Linux) |

**⚠ Partition Scheme quan trọng:**
- Chọn "Huge APP (3MB No OTA)" để có đủ dung lượng cho firmware

---

## 📝 Upload Firmware

### 1. Mở file firmware:
```
File -> Open -> firmware/esp32-cam-client/esp32-cam-client.ino
```

### 2. Chỉnh sửa cấu hình WiFi:

Tìm và sửa trong file `.ino`:

```cpp
// WiFi credentials
const char* WIFI_SSID = "YOUR_WIFI_SSID";        // <-- Sửa tên WiFi
const char* WIFI_PASSWORD = "YOUR_PASSWORD";      // <-- Sửa mật khẩu WiFi

// Server configuration
String SERVER_IP = "192.168.1.6";                // <-- Sửa IP máy chạy server
int SERVER_PORT = 3000;
```

**Cách tìm IP máy chạy server:**

Windows:
```cmd
ipconfig
```
Tìm "IPv4 Address" của adapter WiFi/Ethernet

Linux/Mac:
```bash
ifconfig
# hoặc
ip addr show
```

### 3. Upload code:

**Bước 1:** Kết nối IO0 to GND (để vào boot mode)  
**Bước 2:** Nhấn nút Reset trên ESP32-CAM (nếu có)  
**Bước 3:** Click nút Upload trong Arduino IDE (hoặc Ctrl+U)  
**Bước 4:** Đợi upload hoàn tất  
**Bước 5:** **QUAN TRỌNG:** Ngắt kết nối IO0-GND  
**Bước 6:** Nhấn Reset để khởi động lại

### 4. Kiểm tra Serial Monitor:

1. Mở Serial Monitor: `Tools -> Serial Monitor`
2. Set baud rate: **115200**
3. Bạn sẽ thấy output:

```
====================================
ESP32-CAM Face Recognition Client
Version 4.0.0
====================================

[1/3] Initializing camera...
✓ Camera initialized

[2/3] Connecting to WiFi...
Connecting to WiFi........
✓ WiFi connected
  IP address: 192.168.1.100

[3/3] Starting control server...
✓ Control server started

====================================
✓ System ready!
====================================
Stream target: http://192.168.1.6:3000/push-frame
Control panel: http://192.168.1.100
Target FPS: 10
====================================
```

---

## ✅ Kiểm tra hoạt động

### 1. Kiểm tra ESP32-CAM:
- Mở browser, truy cập: `http://[ESP32_IP]`
- Bạn sẽ thấy giao diện control panel
- Kiểm tra status: "Connected ✓"

### 2. Kiểm tra kết nối server:
- Đảm bảo server Node.js đang chạy
- Truy cập: `http://localhost:3000/stream`
- Bạn sẽ thấy video stream từ camera

### 3. Test Relay:
- Trong ESP32 control panel, click "Open Door"
- LED trên GPIO2 sẽ sáng (hoặc relay sẽ bật)

---

## 🐛 Troubleshooting

### ❌ "Failed to connect" khi upload:

**Giải pháp:**
1. Kiểm tra kết nối TX/RX (có thể bị ngược)
2. Đảm bảo IO0 được nối GND
3. Nhấn và giữ nút BOOT (nếu có) khi upload
4. Thử giảm upload speed xuống 460800 hoặc 115200
5. Kiểm tra driver FTDI đã cài đặt

### ❌ "Brown-out detector":

**Nguyên nhân:** Nguồn cấp không đủ  
**Giải pháp:**
1. Dùng nguồn 5V chất lượng tốt, dòng >= 500mA
2. Thêm capacitor 100-470μF gần chân nguồn ESP32
3. Rút ngắn dây nguồn

### ❌ ESP32 không kết nối WiFi:

**Giải pháp:**
1. Kiểm tra SSID và password
2. Đảm bảo WiFi là **2.4GHz** (ESP32 không hỗ trợ 5GHz)
3. Đảm bảo WiFi không ẩn SSID
4. Thử đặt IP tĩnh cho ESP32
5. Kiểm tra WiFi signal strength

### ❌ Camera init failed:

**Giải pháp:**
1. Kiểm tra camera module có gắn chắc chắn
2. Kiểm tra camera model (phải là AI_THINKER)
3. Thử reset ESP32
4. Kiểm tra camera bằng cách flash example code từ ESP32
5. Có thể camera bị lỗi phần cứng

### ❌ "No frame" hoặc video bị lag:

**Giải pháp:**
1. Giảm JPEG quality (tăng giá trị từ 10 lên 15)
2. Giảm frame size (VGA -> SVGA -> CIF)
3. Kiểm tra WiFi signal
4. Tăng delay giữa các frames
5. Kiểm tra CPU usage trên server

---

## ⚙️ Tùy chỉnh nâng cao

### 1. Thay đổi độ phân giải camera:

```cpp
#define FRAME_SIZE FRAMESIZE_VGA        // VGA (640x480)
// Other options:
// FRAMESIZE_QQVGA  (160x120)
// FRAMESIZE_QVGA   (320x240)
// FRAMESIZE_CIF    (400x296)
// FRAMESIZE_VGA    (640x480)
// FRAMESIZE_SVGA   (800x600)
// FRAMESIZE_XGA    (1024x768)
// FRAMESIZE_SXGA   (1280x1024)
```

### 2. Điều chỉnh chất lượng ảnh:

```cpp
#define JPEG_QUALITY 12                 // 0-63, lower = better quality
```

### 3. Thay đổi FPS:

```cpp
#define FRAME_RATE 10                   // Target FPS
```

### 4. Flip/Mirror camera:

Trong hàm `initCamera()`, uncomment:

```cpp
sensor_t* s = esp_camera_sensor_get();
s->set_vflip(s, 1);        // Vertical flip
s->set_hmirror(s, 1);      // Horizontal mirror
```

### 5. Điều chỉnh brightness, contrast:

```cpp
s->set_brightness(s, 1);   // -2 to 2
s->set_contrast(s, 1);     // -2 to 2
s->set_saturation(s, 0);   // -2 to 2
```

---

## 🔒 Bảo mật

### 1. Thay đổi mật khẩu mặc định
### 2. Sử dụng HTTPS (nếu deploy production)
### 3. Giới hạn access theo IP/MAC
### 4. Enable firewall
### 5. Không expose ESP32 ra Internet trực tiếp

---

## 📚 Tài liệu tham khảo

- [ESP32-CAM Datasheet](https://github.com/espressif/esp32-camera)
- [Arduino-ESP32 Documentation](https://docs.espressif.com/projects/arduino-esp32/en/latest/)
- [Face-api.js Documentation](https://github.com/justadudewhohacks/face-api.js)

---

## 💡 Tips & Best Practices

1. **Nguồn điện tốt**: Dùng nguồn 5V chất lượng, tránh dùng USB laptop yếu
2. **Tản nhiệt**: ESP32-CAM có thể nóng khi hoạt động lâu, cần tản nhiệt tốt
3. **Backup code**: Lưu code và cấu hình trước khi thay đổi
4. **Testing**: Test từng tính năng trước khi tích hợp
5. **Monitoring**: Theo dõi logs qua Serial Monitor
6. **Updates**: Cập nhật firmware thường xuyên để fix bugs

---

**Chúc bạn thành công! 🎉**
