// ESP32-CAM Push Stream to Server
// ESP32 chụp ảnh và PUSH đến server, không tạo stream endpoint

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

// WiFi credentials
char ssid[] = "AIoTlab 2.4G";
char pass[] = "1234567890";

// Server configuration
String serverIP = "192.168.1.6";  // IP máy chạy Node.js server
int serverPort = 3000;
String pushEndpoint = "/push-frame";

#define RELAY_PIN 2
#define LED_PIN 4

// CẤU HÌNH CAMERA (AI THINKER)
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

httpd_handle_t control_httpd = NULL;

// Trạng thái
bool relayState = false;
unsigned long relayOffTime = 0;
unsigned long lastPushTime = 0;
int pushInterval = 100; // Push frame mỗi 100ms (~10 FPS)
int framesPushed = 0;
int failedPushes = 0;

// Push frame đến server
bool pushFrameToServer(camera_fb_t *fb) {
  HTTPClient http;
  
  String url = "http://" + serverIP + ":" + String(serverPort) + pushEndpoint;
  
  http.begin(url);
  http.addHeader("Content-Type", "image/jpeg");
  http.setTimeout(2000);
  
  int httpCode = http.POST(fb->buf, fb->len);
  http.end();
  
  if (httpCode == 200) {
    framesPushed++;
    return true;
  } else {
    failedPushes++;
    Serial.printf("Push failed: %d\n", httpCode);
    return false;
  }
}

// Relay control handler
static esp_err_t relay_handler(httpd_req_t *req) {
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
    int duration = doc["duration"] | 2000;

    if (strcmp(action, "open") == 0) {
      digitalWrite(RELAY_PIN, HIGH);
      relayState = true;
      relayOffTime = millis() + duration;
      Serial.printf("Relay ON for %dms\n", duration);
    } else if (strcmp(action, "close") == 0) {
      digitalWrite(RELAY_PIN, LOW);
      relayState = false;
      Serial.println("Relay OFF");
    }
  }

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, "{\"success\":true}");
  return ESP_OK;
}

// Status handler
static esp_err_t status_handler(httpd_req_t *req) {
  StaticJsonDocument<400> doc;

  doc["relay"] = relayState;
  doc["ip"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["uptime"] = millis() / 1000;
  doc["serverIP"] = serverIP;
  doc["framesPushed"] = framesPushed;
  doc["failedPushes"] = failedPushes;
  doc["pushInterval"] = pushInterval;

  String response;
  serializeJson(doc, response);

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, response.c_str());
  return ESP_OK;
}

// Config handler - Thay đổi server IP qua API
static esp_err_t config_handler(httpd_req_t *req) {
  char buf[200];
  int ret = httpd_req_recv(req, buf, sizeof(buf) - 1);
  if (ret <= 0) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  buf[ret] = '\0';

  StaticJsonDocument<300> doc;
  DeserializationError error = deserializeJson(doc, buf);

  if (!error) {
    if (doc.containsKey("serverIP")) {
      serverIP = doc["serverIP"].as<String>();
      Serial.println("Server IP updated to: " + serverIP);
    }
    if (doc.containsKey("serverPort")) {
      serverPort = doc["serverPort"];
    }
    if (doc.containsKey("pushInterval")) {
      pushInterval = doc["pushInterval"];
    }
  }

  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, "{\"success\":true}");
  return ESP_OK;
}

// Root handler
static esp_err_t index_handler(httpd_req_t *req) {
  const char* html = R"rawliteral(
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ESP32-CAM Push Stream</title>
    <style>
        body { font-family: Arial; text-align: center; margin: 20px; background: #f0f0f0; }
        .container { max-width: 600px; margin: 0 auto; background: white; padding: 20px; border-radius: 10px; }
        .info { background: #e3f2fd; padding: 15px; margin: 10px 0; border-radius: 5px; text-align: left; }
        .status { background: #c8e6c9; padding: 10px; margin: 10px 0; border-radius: 5px; }
        input { padding: 8px; width: 200px; margin: 5px; }
        button { padding: 10px 20px; margin: 5px; cursor: pointer; background: #2196F3; color: white; border: none; border-radius: 5px; }
        button:hover { background: #1976D2; }
    </style>
</head>
<body>
    <div class="container">
        <h1>📹 ESP32-CAM</h1>
        <h2>Push Stream Mode</h2>
        
        <div class="info">
            <p><strong>Mode:</strong> Pushing frames to server</p>
            <p><strong>My IP:</strong> <span id="myIP">Loading...</span></p>
            <p><strong>Server:</strong> <span id="serverInfo">Loading...</span></p>
            <p><strong>Frames pushed:</strong> <span id="frames">0</span></p>
            <p><strong>Failed:</strong> <span id="failed">0</span></p>
        </div>

        <h3>🔧 Configuration</h3>
        <div>
            <input type="text" id="serverIP" placeholder="Server IP">
            <input type="number" id="serverPort" placeholder="Port" value="3000">
            <br>
            <input type="number" id="interval" placeholder="Interval (ms)" value="100">
            <br>
            <button onclick="updateConfig()">Update Config</button>
        </div>

        <h3>🚪 Door Control</h3>
        <div>
            <button onclick="openDoor()">Open Door</button>
            <button onclick="closeDoor()">Close Door</button>
        </div>

        <div class="status" id="status">Ready</div>
    </div>

    <script>
        function updateStatus() {
            fetch('/status')
                .then(r => r.json())
                .then(data => {
                    document.getElementById('myIP').textContent = data.ip;
                    document.getElementById('serverInfo').textContent = data.serverIP + ':3000';
                    document.getElementById('frames').textContent = data.framesPushed;
                    document.getElementById('failed').textContent = data.failedPushes;
                });
        }

        function updateConfig() {
            const config = {
                serverIP: document.getElementById('serverIP').value,
                serverPort: parseInt(document.getElementById('serverPort').value),
                pushInterval: parseInt(document.getElementById('interval').value)
            };

            fetch('/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(config)
            })
            .then(r => r.json())
            .then(data => {
                document.getElementById('status').textContent = 'Config updated!';
                updateStatus();
            });
        }

        function openDoor() {
            fetch('/relay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'open', duration: 2000 })
            })
            .then(r => r.json())
            .then(() => {
                document.getElementById('status').textContent = 'Door opened!';
            });
        }

        function closeDoor() {
            fetch('/relay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'close' })
            })
            .then(r => r.json())
            .then(() => {
                document.getElementById('status').textContent = 'Door closed!';
            });
        }

        setInterval(updateStatus, 2000);
        updateStatus();
    </script>
</body>
</html>
)rawliteral";

  httpd_resp_set_type(req, "text/html");
  httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", "*");
  httpd_resp_sendstr(req, html);
  return ESP_OK;
}

void startControlServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;
  config.ctrl_port = 32768;

  httpd_uri_t relay_uri = {
    .uri       = "/relay",
    .method    = HTTP_POST,
    .handler   = relay_handler,
    .user_ctx  = NULL
  };

  httpd_uri_t status_uri = {
    .uri       = "/status",
    .method    = HTTP_GET,
    .handler   = status_handler,
    .user_ctx  = NULL
  };

  httpd_uri_t config_uri = {
    .uri       = "/config",
    .method    = HTTP_POST,
    .handler   = config_handler,
    .user_ctx  = NULL
  };

  httpd_uri_t index_uri = {
    .uri       = "/",
    .method    = HTTP_GET,
    .handler   = index_handler,
    .user_ctx  = NULL
  };

  Serial.printf("Starting control server on port: '%d'\n", config.server_port);
  if (httpd_start(&control_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(control_httpd, &relay_uri);
    httpd_register_uri_handler(control_httpd, &status_uri);
    httpd_register_uri_handler(control_httpd, &config_uri);
    httpd_register_uri_handler(control_httpd, &index_uri);
    Serial.println("Control HTTP server started");
  } else {
    Serial.println("Failed to start HTTP server");
  }
}

void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);

  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();
  Serial.println("ESP32-CAM Push Stream to Server");

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  // Camera config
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

  // Cấu hình phù hợp cho push stream
  if (psramFound()) {
    config.frame_size = FRAMESIZE_VGA;  // 640x480 - tốt cho push
    config.jpeg_quality = 12;
    config.fb_count = 2;
    Serial.println("PSRAM found - Using VGA");
  } else {
    config.frame_size = FRAMESIZE_QVGA;  // 320x240
    config.jpeg_quality = 15;
    config.fb_count = 1;
    Serial.println("No PSRAM - Using QVGA");
  }

  // Camera init
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
    Serial.println("Restarting...");
    delay(1000);
    ESP.restart();
  }
  
  Serial.println("Camera initialized successfully!");
  
  // Delay để camera ổn định
  delay(500);
  
  // Test capture một frame
  camera_fb_t *test_fb = esp_camera_fb_get();
  if (test_fb) {
    Serial.printf("Test capture OK - Size: %d bytes\n", test_fb->len);
    esp_camera_fb_return(test_fb);
  } else {
    Serial.println("Test capture FAILED - Camera may not be working!");
  }

  // Cải thiện chất lượng
  sensor_t * s = esp_camera_sensor_get();
  if (s != NULL) {
    s->set_brightness(s, 0);
    s->set_contrast(s, 0);
    s->set_saturation(s, 0);
    s->set_whitebal(s, 1);
    s->set_awb_gain(s, 1);
    s->set_exposure_ctrl(s, 1);
    s->set_aec2(s, 0);
    s->set_gain_ctrl(s, 1);
    s->set_hmirror(s, 0);
    s->set_vflip(s, 0);
  }

  // WiFi connection
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, pass);
  WiFi.setSleep(false);

  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.println("WiFi connected!");
  Serial.print("ESP32-CAM IP: http://");
  Serial.println(WiFi.localIP());
  Serial.printf("Will push frames to: http://%s:%d%s\n", 
                serverIP.c_str(), serverPort, pushEndpoint.c_str());

  startControlServer();
  
  Serial.println("\n=================================");
  Serial.println("✓ Setup complete!");
  Serial.println("✓ Starting frame push loop...");
  Serial.println("=================================\n");
}

void loop() {
  // Auto tắt relay
  if (relayState && millis() >= relayOffTime) {
    digitalWrite(RELAY_PIN, LOW);
    relayState = false;
    Serial.println("Relay auto OFF");
  }

  // Push frame theo interval
  if (millis() - lastPushTime >= pushInterval) {
    lastPushTime = millis();
    
    camera_fb_t *fb = esp_camera_fb_get();
    if (fb) {
      // Kiểm tra frame hợp lệ
      if (fb->len > 0 && fb->buf != NULL) {
        bool success = pushFrameToServer(fb);
        
        if (framesPushed % 100 == 0 && framesPushed > 0) {
          Serial.printf("Stats: Pushed=%d, Failed=%d, Success Rate=%.1f%%\n", 
                        framesPushed, failedPushes, 
                        (float)framesPushed / (framesPushed + failedPushes) * 100);
        }
      } else {
        Serial.printf("Invalid frame! len=%d, buf=%p\n", fb->len, fb->buf);
        failedPushes++;
      }
      
      esp_camera_fb_return(fb);
    } else {
      Serial.println("Camera capture failed! Restarting camera...");
      failedPushes++;
      
      // Sau 10 lần fail liên tiếp, restart ESP32
      if (failedPushes > 10 && framesPushed == 0) {
        Serial.println("Too many failures, restarting ESP32...");
        delay(1000);
        ESP.restart();
      }
    }
  }

  delay(1);
}
