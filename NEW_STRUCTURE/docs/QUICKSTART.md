# 🚀 Quick Start Guide

Get up and running with ESP32-CAM Face Recognition in 5 minutes!

---

## ⚡ Super Quick Start (TL;DR)

```bash
# 1. Clone
git clone <repo>
cd esp32-face-recognition-system

# 2. Setup
scripts/setup-windows.bat  # Windows
# OR
./scripts/setup-unix.sh    # Linux/Mac

# 3. Configure
# Edit .env and set ESP32_IP

# 4. Run
docker-compose up -d

# 5. Flash ESP32-CAM firmware (Arduino IDE)

# Done! Open http://localhost:3000
```

---

## 📋 Prerequisites Checklist

Before you start, make sure you have:

- [ ] ESP32-CAM module (AI Thinker or compatible)
- [ ] FTDI USB programmer or ESP32-CAM-MB board
- [ ] Node.js 14+ installed (or Docker)
- [ ] Arduino IDE 1.8+ installed
- [ ] 2.4GHz WiFi network (ESP32 doesn't support 5GHz)
- [ ] Computer with USB port

---

## 🎯 Step-by-Step Guide

### Step 1: Hardware Setup (5 minutes)

#### Connect ESP32-CAM to programmer:

```
ESP32-CAM    FTDI
-----------------------
5V       <-> VCC
GND      <-> GND  
U0R      <-> TX
U0T      <-> RX
IO0      <-> GND (only when uploading)
```

**Important**: Connect IO0 to GND before uploading, then disconnect to run normally.

---

### Step 2: Server Setup (3 minutes)

#### Option A: With Node.js

```bash
# Windows
cd server
npm install
node scripts/download-models.js
npm start

# Linux/Mac
cd server
npm install
node scripts/download-models.js
npm start
```

#### Option B: With Docker (Recommended)

```bash
# All platforms
docker-compose up -d
```

Server will start on: http://localhost:3000

---

### Step 3: ESP32-CAM Firmware (5 minutes)

#### 1. Open Arduino IDE

#### 2. Install ESP32 board:
- `File -> Preferences`
- Add to "Additional Board Manager URLs":
  ```
  https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
  ```
- `Tools -> Board -> Boards Manager`
- Install "esp32 by Espressif"

#### 3. Install ArduinoJson library:
- `Sketch -> Include Library -> Manage Libraries`
- Search "ArduinoJson"
- Install "ArduinoJson by Benoit Blanchon"

#### 4. Open firmware:
- `File -> Open`
- Navigate to `firmware/esp32-cam-client/esp32-cam-client.ino`

#### 5. Configure WiFi and Server:

Find and edit these lines:
```cpp
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
String SERVER_IP = "192.168.1.6";  // Your computer's IP
```

**How to find your IP:**
- Windows: `ipconfig` in Command Prompt
- Mac/Linux: `ifconfig` or `ip addr`

#### 6. Select board settings:
```
Board: AI Thinker ESP32-CAM
Upload Speed: 115200
Flash Frequency: 80MHz
Flash Mode: QIO
Partition Scheme: Huge APP (3MB No OTA)
Port: COM X (your USB port)
```

#### 7. Upload:
- Connect IO0 to GND
- Press Reset button (if available)
- Click Upload in Arduino IDE
- Wait for "Hard resetting via RTS pin..."
- **Disconnect IO0 from GND**
- Press Reset

#### 8. Verify:
- Open Serial Monitor (115200 baud)
- You should see:
  ```
  ✓ Camera initialized
  ✓ WiFi connected
  IP address: 192.168.1.100
  ✓ System ready!
  ```

---

### Step 4: First Test (2 minutes)

#### 1. Access Web UI:
Open browser: http://localhost:3000

#### 2. Check stream:
You should see live video from ESP32-CAM

#### 3. Check status:
- Server: Running ✓
- ESP32-CAM: Connected ✓
- FPS: ~10

#### 4. Test door control:
Click "Open Door" - LED on ESP32 should light up for 3 seconds

---

### Step 5: Train Your First Face (3 minutes)

#### 1. In Web UI, find "Learn New Face" section

#### 2. Enter name (e.g., "John")

#### 3. Take or upload 3-5 photos:
- Different angles
- Different lighting
- Different expressions
- Good lighting, clear face

#### 4. Click "Learn Face"

#### 5. Wait for confirmation: "Successfully learned face"

#### 6. Your face now appears in "Trained Faces" list

---

### Step 6: Test Recognition (1 minute)

#### 1. Stand in front of camera

#### 2. Watch "Recent Recognitions" section

#### 3. Your name should appear when recognized

#### 4. Check confidence score (higher = better match)

---

## ✅ Verification Checklist

After setup, verify everything works:

- [ ] Server is running
- [ ] ESP32-CAM connected to WiFi
- [ ] Video stream is visible
- [ ] Can control relay/door
- [ ] Can train faces
- [ ] Face recognition works
- [ ] Recognition appears in UI

---

## 🐛 Common Issues & Quick Fixes

### ❌ ESP32 not connecting to WiFi

**Fix:**
1. Check SSID and password
2. Ensure WiFi is 2.4GHz (not 5GHz)
3. Move ESP32 closer to router
4. Check Serial Monitor for error messages

### ❌ No video stream

**Fix:**
1. Check ESP32_IP in .env or server config
2. Ping ESP32 from computer: `ping 192.168.1.100`
3. Check firewall settings
4. Verify server is running: http://localhost:3000/api/status

### ❌ Face recognition not working

**Fix:**
1. Check "Recognition available: true" in status
2. Download models: `node server/scripts/download-models.js`
3. Ensure good lighting
4. Train with more photos (5-10)
5. Check server logs for errors

### ❌ Upload failed

**Fix:**
1. Verify IO0 connected to GND
2. Check correct COM port selected
3. Press Reset before upload
4. Try lower upload speed (115200)
5. Check FTDI connections

---

## 📊 Expected Performance

| Metric | Value |
|--------|-------|
| Stream FPS | 8-12 |
| Recognition Time | 200-500ms |
| Memory Usage | ~500MB |
| CPU Usage | 30-50% |

---

## 🎓 Next Steps

Now that everything works:

1. **Train more faces**: Add family members, friends
2. **Adjust settings**: Tune recognition threshold
3. **Add relay**: Connect to door lock
4. **Customize UI**: Edit public/index.html
5. **Read docs**: Check docs/ for advanced features

---

## 📚 Resources

- [Full Documentation](../README.md)
- [ESP32 Setup Guide](docs/ESP32_SETUP.md)
- [Docker Guide](docs/DOCKER_GUIDE.md)
- [API Reference](docs/API_REFERENCE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

---

## 💡 Pro Tips

1. **Better Recognition**: Train with 5-10 photos from different angles
2. **Performance**: Use Docker for consistent performance
3. **Lighting**: Good lighting = better recognition
4. **Backup**: Regularly backup server/face_data folder
5. **Updates**: Check GitHub for updates and improvements

---

## 🤝 Need Help?

- 📖 Read the docs
- 🐛 Check troubleshooting guide
- 💬 Open GitHub issue
- 📧 Contact support

---

**Congratulations! Your ESP32-CAM Face Recognition System is ready! 🎉**

Enjoy your smart door system! 🚪🔓
