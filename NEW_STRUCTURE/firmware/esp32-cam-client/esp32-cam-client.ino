/*
 * ESP32-CAM Face Recognition Client
 * 
 * Firmware cho ESP32-CAM AI Thinker
 * Push video frames đến Node.js server để nhận diện khuôn mặt
 * 
 * Features:
 * - WiFi connectivity
 * - Camera streaming (push mode)
 * - Relay control (mở cửa)
 * - Web interface cho cấu hình
 * - OTA updates support
 * 
 * Version: 4.0.0
 * Author: ESP32-CAM Face Recognition Team
 * License: MIT
 */

#include <WiFi.h>
#include <WiFiClient.h>
#include <HTTPClient.h>
#include "esp_camera.h"
#include "esp_timer.h"
#include "Arduino.h"
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"
#include "driver/rtc_io.h"
#include <ArduinoJson.h>
#include "esp_http_server.h"

// ============================================
// CONFIGURATION - Chỉnh sửa phần này
// ============================================

// WiFi credentials
const char* WIFI_SSID = "Homelab 2.4G";      // Thay đổi tên WiFi
const char* WIFI_PASSWORD = "thanganbikhung";    // Thay đổi mật khẩu WiFi

// Server configuration
String SERVER_IP = "192.168.1.36";               // IP máy chạy Node.js server
int SERVER_PORT = 3000;
String PUSH_ENDPOINT = "/push-frame";

// Camera settings
#define CAMERA_MODEL_AI_THINKER                 // AI Thinker ESP32-CAM
#define FRAME_SIZE FRAMESIZE_VGA                // VGA (640x480) - balance between quality & speed
#define JPEG_QUALITY 20                         // 0-63 (lower = better quality, higher size)
#define FRAME_RATE 10                           // Target FPS

// Pin definitions
#define RELAY_PIN 2                             // GPIO2 - built-in LED/relay control
#define FLASH_LED_PIN 4                         // GPIO4 - camera flash LED

// ============================================
// CAMERA PIN DEFINITION (AI THINKER)
// ============================================
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// ============================================
// GLOBAL VARIABLES
// ============================================
httpd_handle_t control_httpd = NULL;

// Status tracking
bool relayState = false;
unsigned long relayOffTime = 0;
unsigned long lastPushTime = 0;
unsigned long lastStatusPrint = 0;
int pushInterval = 1000 / FRAME_RATE;           // ms between frames
int framesPushed = 0;
int failedPushes = 0;
bool serverConnected = false;

// ============================================
// FUNCTION PROTOTYPES
// ============================================
bool initCamera();
bool initWiFi();
bool pushFrameToServer(camera_fb_t *fb);
void startControlServer();
void updateRelayState();
void printStatus();

// ============================================
// SETUP
// ============================================
void setup() {
  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();
  Serial.println("====================================");
  Serial.println("ESP32-CAM Face Recognition Client");
  Serial.println("Version 4.0.0");
  Serial.println("====================================");

  // Disable brownout detector
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);

  // Initialize pins
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(FLASH_LED_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
  digitalWrite(FLASH_LED_PIN, LOW);

  // Initialize camera
  Serial.println("\n[1/3] Initializing camera...");
  if (!initCamera()) {
    Serial.println("❌ Camera init failed!");
    Serial.println("Please check:");
    Serial.println("  - Camera module is properly connected");
    Serial.println("  - Selected correct camera model (AI_THINKER)");
    Serial.println("Rebooting in 5 seconds...");
    delay(5000);
    ESP.restart();
  }
  Serial.println("✓ Camera initialized");

  // Connect to WiFi
  Serial.println("\n[2/3] Connecting to WiFi...");
  if (!initWiFi()) {
    Serial.println("❌ WiFi connection failed!");
    Serial.println("Please check:");
    Serial.println("  - SSID and password are correct");
    Serial.println("  - WiFi is 2.4GHz (ESP32 doesn't support 5GHz)");
    Serial.println("  - WiFi router is powered on and in range");
    Serial.println("Rebooting in 5 seconds...");
    delay(5000);
    ESP.restart();
  }
  Serial.println("✓ WiFi connected");
  Serial.print("  IP address: ");
  Serial.println(WiFi.localIP());

  // Start control server
  Serial.println("\n[3/3] Starting control server...");
  startControlServer();
  Serial.println("✓ Control server started");

  Serial.println("\n====================================");
  Serial.println("✓ System ready!");
  Serial.println("====================================");
  Serial.printf("Stream target: http://%s:%d%s\n", SERVER_IP.c_str(), SERVER_PORT, PUSH_ENDPOINT.c_str());
  Serial.printf("Control panel: http://%s\n", WiFi.localIP().toString().c_str());
  Serial.printf("Target FPS: %d\n", FRAME_RATE);
  Serial.println("====================================\n");
}

// ============================================
// MAIN LOOP
// ============================================
void loop() {
  unsigned long currentMillis = millis();

  // Update relay state (auto-off after duration)
  updateRelayState();

  // Push frame to server at specified interval
  if (currentMillis - lastPushTime >= pushInterval) {
    lastPushTime = currentMillis;

    // Capture frame
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
      Serial.println("❌ Camera capture failed");
      failedPushes++;
      return;
    }

    // Push to server
    bool success = pushFrameToServer(fb);
    
    // Return buffer to driver
    esp_camera_fb_return(fb);

    // Update connection status
    serverConnected = success;
  }

  // Print status every 5 seconds
  if (currentMillis - lastStatusPrint >= 5000) {
    lastStatusPrint = currentMillis;
    printStatus();
  }

  // Small delay to prevent watchdog issues
  delay(1);
}

// ============================================
// CAMERA INITIALIZATION
// ============================================
bool initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAME_SIZE;
  config.jpeg_quality = JPEG_QUALITY;
  config.fb_count = 2;
  config.grab_mode = CAMERA_GRAB_LATEST;

  // Init camera
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
    return false;
  }

  // Get sensor settings
  sensor_t* s = esp_camera_sensor_get();
  if (s != NULL) {
    // Flip image if needed
    // s->set_vflip(s, 1);        // Vertical flip
    // s->set_hmirror(s, 1);      // Horizontal mirror
    
    // Adjust image settings
    s->set_brightness(s, 0);      // -2 to 2
    s->set_contrast(s, 0);        // -2 to 2
    s->set_saturation(s, 0);      // -2 to 2
    s->set_whitebal(s, 1);        // White balance
    s->set_awb_gain(s, 1);        // Auto white balance gain
    s->set_wb_mode(s, 0);         // White balance mode
    s->set_exposure_ctrl(s, 1);   // Auto exposure
    s->set_aec2(s, 0);            // AEC algorithm
    s->set_gain_ctrl(s, 1);       // Auto gain
    s->set_agc_gain(s, 0);        // AGC gain
    s->set_gainceiling(s, (gainceiling_t)0);  // Gain ceiling
    s->set_bpc(s, 0);             // Black pixel correction
    s->set_wpc(s, 1);             // White pixel correction
    s->set_raw_gma(s, 1);         // Raw gamma
    s->set_lenc(s, 1);            // Lens correction
    s->set_special_effect(s, 0);  // No special effect
    s->set_dcw(s, 1);             // Downsize enable
    s->set_colorbar(s, 0);        // No color bar
  }

  return true;
}

// ============================================
// WIFI INITIALIZATION
// ============================================
bool initWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Connecting to WiFi");
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  Serial.println();

  if (WiFi.status() != WL_CONNECTED) {
    return false;
  }

  return true;
}

// ============================================
// PUSH FRAME TO SERVER
// ============================================
bool pushFrameToServer(camera_fb_t* fb) {
  if (fb == NULL || fb->len == 0) {
    return false;
  }

  HTTPClient http;
  
  String url = "http://" + SERVER_IP + ":" + String(SERVER_PORT) + PUSH_ENDPOINT;
  
  http.begin(url);
  http.addHeader("Content-Type", "image/jpeg");
  http.setTimeout(3000);  // 3 second timeout
  
  int httpCode = http.POST(fb->buf, fb->len);
  http.end();
  
  if (httpCode == 200 || httpCode == 201) {
    framesPushed++;
    return true;
  } else {
    failedPushes++;
    if (httpCode > 0) {
      Serial.printf("Push failed: HTTP %d\n", httpCode);
    } else {
      Serial.printf("Push failed: %s\n", http.errorToString(httpCode).c_str());
    }
    return false;
  }
}

// ============================================
// HTTP SERVER HANDLERS
// ============================================

// Relay control handler
static esp_err_t relay_handler(httpd_req_t* req) {
  char buf[100];
  int ret = httpd_req_recv(req, buf, sizeof(buf) - 1);
  if (ret <= 0) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  buf[ret] = '\0';

  StaticJsonDocument<200> doc;
  DeserializationError error = deserializeJson(doc, buf);

  if (!error) {
    const char* action = doc["action"];
    int duration = doc["duration"] | 3000;  // Default 3 seconds

    if (strcmp(action, "open") == 0) {
      digitalWrite(RELAY_PIN, HIGH);
      relayState = true;
      relayOffTime = millis() + duration;
      Serial.printf("✓ Relay ON for %dms\n", duration);
    } else if (strcmp(action, "close") == 0) {
      digitalWrite(RELAY_PIN, LOW);
      relayState = false;
      relayOffTime = 0;
      Serial.println("✓ Relay OFF");
    }
  }

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, "{\"success\":true}");
  return ESP_OK;
}

// Status handler
static esp_err_t status_handler(httpd_req_t* req) {
  StaticJsonDocument<512> doc;

  doc["device"] = "ESP32-CAM";
  doc["version"] = "4.0.0";
  doc["relay"] = relayState;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptime"] = millis() / 1000;
  doc["serverIP"] = SERVER_IP;
  doc["serverPort"] = SERVER_PORT;
  doc["framesPushed"] = framesPushed;
  doc["failedPushes"] = failedPushes;
  doc["pushInterval"] = pushInterval;
  doc["serverConnected"] = serverConnected;
  doc["freeHeap"] = ESP.getFreeHeap();

  String response;
  serializeJson(doc, response);

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, response.c_str());
  return ESP_OK;
}

// Config handler
static esp_err_t config_handler(httpd_req_t* req) {
  char buf[300];
  int ret = httpd_req_recv(req, buf, sizeof(buf) - 1);
  if (ret <= 0) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  buf[ret] = '\0';

  StaticJsonDocument<400> doc;
  DeserializationError error = deserializeJson(doc, buf);

  if (!error) {
    if (doc.containsKey("serverIP")) {
      SERVER_IP = doc["serverIP"].as<String>();
      Serial.println("✓ Server IP updated: " + SERVER_IP);
    }
    if (doc.containsKey("serverPort")) {
      SERVER_PORT = doc["serverPort"];
      Serial.printf("✓ Server port updated: %d\n", SERVER_PORT);
    }
    if (doc.containsKey("pushInterval")) {
      pushInterval = doc["pushInterval"];
      Serial.printf("✓ Push interval updated: %dms\n", pushInterval);
    }
  }

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, "{\"success\":true}");
  return ESP_OK;
}

// Root handler - Web interface
static esp_err_t index_handler(httpd_req_t* req) {
  const char* html = R"rawliteral(
<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ESP32-CAM Control</title>
<style>body{font-family:Arial;margin:0;padding:20px;background:#f5f5f5}.container{max-width:600px;margin:0 auto;background:white;padding:20px;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,0.1)}h1{color:#333;text-align:center}
.status{background:#e3f2fd;padding:15px;margin:15px 0;border-radius:5px;border-left:4px solid #2196F3}.status.error{background:#ffebee;border-color:#f44336}.info-row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee}
.info-row:last-child{border-bottom:none}.label{font-weight:bold;color:#666}.value{color:#333}.btn{padding:12px 24px;margin:8px;cursor:pointer;border:none;border-radius:5px;font-size:16px;transition:all 0.3s}.btn-primary{background:#2196F3;color:white}
.btn-primary:hover{background:#1976D2}.btn-danger{background:#f44336;color:white}.btn-danger:hover{background:#d32f2f}.btn-group{text-align:center;margin:20px 0}input{width:100%;padding:10px;margin:8px 0;border:1px solid #ddd;border-radius:4px;box-sizing:border-box}
</style></head><body><div class="container"><h1>📹 ESP32-CAM</h1><div class="status" id="connStatus"><div class="info-row"><span class="label">Status:</span><span class="value" id="status">Loading...</span></div>
<div class="info-row"><span class="label">IP:</span><span class="value" id="ip">-</span></div><div class="info-row"><span class="label">Server:</span><span class="value" id="server">-</span></div><div class="info-row"><span class="label">Frames Pushed:</span>
<span class="value" id="frames">0</span></div><div class="info-row"><span class="label">Failed:</span><span class="value" id="failed">0</span></div><div class="info-row"><span class="label">Uptime:</span><span class="value" id="uptime">-</span></div></div>
<h3>🔧 Relay Control</h3><div class="btn-group"><button class="btn btn-primary" onclick="controlRelay('open',3000)">Open Door (3s)</button><button class="btn btn-danger" onclick="controlRelay('close',0)">Close Door</button></div>
<h3>⚙️ Configuration</h3><input type="text" id="serverIP" placeholder="Server IP"><input type="number" id="serverPort" placeholder="Server Port"><button class="btn btn-primary" onclick="updateConfig()">Update Config</button></div>
<script>function updateStatus(){fetch('/status').then(r=>r.json()).then(data=>{document.getElementById('status').textContent=data.serverConnected?'Connected ✓':'Disconnected ✗';document.getElementById('connStatus').className=data.serverConnected?'status':'status error';
document.getElementById('ip').textContent=data.ip;document.getElementById('server').textContent=data.serverIP+':'+data.serverPort;document.getElementById('frames').textContent=data.framesPushed;document.getElementById('failed').textContent=data.failedPushes;
document.getElementById('uptime').textContent=data.uptime+'s';document.getElementById('serverIP').value=data.serverIP;document.getElementById('serverPort').value=data.serverPort;}).catch(e=>console.error(e));}
function controlRelay(action,duration){fetch('/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:action,duration:duration})}).then(r=>r.json()).then(data=>alert(data.success?'Success!':'Failed')).catch(e=>alert('Error: '+e));}
function updateConfig(){const ip=document.getElementById('serverIP').value;const port=parseInt(document.getElementById('serverPort').value);fetch('/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({serverIP:ip,serverPort:port})})
.then(r=>r.json()).then(data=>{alert(data.success?'Config updated!':'Failed');updateStatus();}).catch(e=>alert('Error: '+e));}updateStatus();setInterval(updateStatus,2000);</script></body></html>
)rawliteral";

  httpd_resp_set_type(req, "text/html");
  httpd_resp_send(req, html, HTTPD_RESP_USE_STRLEN);
  return ESP_OK;
}

// ============================================
// START CONTROL SERVER
// ============================================
void startControlServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;
  config.ctrl_port = 32768;

  if (httpd_start(&control_httpd, &config) == ESP_OK) {
    // Register handlers
    httpd_uri_t index_uri = {
      .uri = "/",
      .method = HTTP_GET,
      .handler = index_handler,
      .user_ctx = NULL
    };
    httpd_register_uri_handler(control_httpd, &index_uri);

    httpd_uri_t status_uri = {
      .uri = "/status",
      .method = HTTP_GET,
      .handler = status_handler,
      .user_ctx = NULL
    };
    httpd_register_uri_handler(control_httpd, &status_uri);

    httpd_uri_t relay_uri = {
      .uri = "/relay",
      .method = HTTP_POST,
      .handler = relay_handler,
      .user_ctx = NULL
    };
    httpd_register_uri_handler(control_httpd, &relay_uri);

    httpd_uri_t config_uri = {
      .uri = "/config",
      .method = HTTP_POST,
      .handler = config_handler,
      .user_ctx = NULL
    };
    httpd_register_uri_handler(control_httpd, &config_uri);
  }
}

// ============================================
// UPDATE RELAY STATE
// ============================================
void updateRelayState() {
  if (relayState && relayOffTime > 0 && millis() >= relayOffTime) {
    digitalWrite(RELAY_PIN, LOW);
    relayState = false;
    relayOffTime = 0;
    Serial.println("✓ Relay auto-OFF");
  }
}

// ============================================
// PRINT STATUS
// ============================================
void printStatus() {
  Serial.println("------------------------------------");
  Serial.printf("Uptime: %lu s\n", millis() / 1000);
  Serial.printf("WiFi: %s (RSSI: %d dBm)\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
  Serial.printf("Server: %s (%s)\n", SERVER_IP.c_str(), serverConnected ? "Connected" : "Disconnected");
  Serial.printf("Frames: %d pushed, %d failed\n", framesPushed, failedPushes);
  Serial.printf("Free heap: %d bytes\n", ESP.getFreeHeap());
  Serial.println("------------------------------------");
}
