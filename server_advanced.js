const express = require('express');
const axios = require('axios');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs').promises;
const path = require('path');
const { createCanvas, loadImage } = require('canvas');
const RecognitionQueue = require('./recognition-queue');

// Worker Threads cho nhận diện (tách khỏi luồng chính)
const recognitionQueue = new RecognitionQueue(2); // 2 worker threads

const app = express();

// Cấu hình
const ESP32_IP = process.env.ESP32_IP || '192.168.1.100';
const SERVER_PORT = process.env.PORT || 3000;
const FACE_DATA_DIR = path.join(__dirname, 'face_data');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Storage cho upload
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Biến lưu trữ
let faceDescriptors = new Map(); // Map<name, Float32Array[]>
let isQueueReady = false;

// Stream state - ESP32 push frames vào đây
let latestFrame = null;
let streamClients = new Set(); // Set of response objects
let frameCount = 0;

// Cache và tối ưu hóa
let lastRecognitionTime = 0;
const RECOGNITION_THROTTLE = 500; // ms - giảm tần suất nhận diện
const recognitionCache = new Map(); // Cache kết quả nhận diện
const CACHE_TTL = 2000; // ms

// Cấu hình tối ưu
const OPTIMIZATIONS = {
  inputSize: 320, // Giảm từ 512 xuống 320 (nhanh hơn 2x)
  scoreThreshold: 0.5, // Tăng threshold để skip faces không rõ
  maxFaces: 3, // Giới hạn số faces detect
  resizeImage: true // Resize ảnh trước khi nhận diện
};

// Khởi tạo Recognition Queue với Worker Threads
async function initializeRecognitionQueue() {
  try {
    console.log('Initializing recognition queue with worker threads...');
    await recognitionQueue.initialize();
    isQueueReady = true;
    console.log('✓ Recognition queue ready (multi-threaded)');
  } catch (error) {
    console.error('Error initializing queue:', error);
    console.log('⚠ Running in streaming-only mode (no face recognition)');
  }
}

// Resize ảnh để tối ưu tốc độ
async function resizeImage(imageBuffer, maxWidth = 640) {
  try {
    const img = await loadImage(imageBuffer);
    
    if (img.width <= maxWidth) {
      return imageBuffer; // Không cần resize
    }
    
    const scale = maxWidth / img.width;
    const newWidth = maxWidth;
    const newHeight = Math.floor(img.height * scale);
    
    const canvas = createCanvas(newWidth, newHeight);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, newWidth, newHeight);
    
    return canvas.toBuffer('image/jpeg', { quality: 0.8 });
  } catch (error) {
    console.error('Resize error:', error);
    return imageBuffer;
  }
}

// Load face descriptors từ file
async function loadFaceDescriptors() {
  try {
    await fs.mkdir(FACE_DATA_DIR, { recursive: true });
    const files = await fs.readdir(FACE_DATA_DIR);
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        const data = await fs.readFile(path.join(FACE_DATA_DIR, file), 'utf8');
        const { name, descriptors } = JSON.parse(data);
        faceDescriptors.set(name, descriptors);
        console.log(`Loaded face data for: ${name}`);
      }
    }
    console.log(`Total faces loaded: ${faceDescriptors.size}`);
    
    // Sync với workers
    if (isQueueReady) {
      const descriptorsObj = Object.fromEntries(faceDescriptors);
      await recognitionQueue.loadDescriptors(descriptorsObj);
      console.log('✓ Descriptors synced to worker threads');
    }
  } catch (error) {
    console.error('Error loading face descriptors:', error);
  }
}

// Lưu face descriptors
async function saveFaceDescriptor(name, descriptors) {
  try {
    const data = {
      name: name,
      descriptors: descriptors,
      timestamp: new Date().toISOString()
    };
    await fs.writeFile(
      path.join(FACE_DATA_DIR, `${name}.json`),
      JSON.stringify(data, null, 2)
    );
    console.log(`Saved face data for: ${name}`);
    
    // Sync với workers
    if (isQueueReady) {
      faceDescriptors.set(name, descriptors);
      const descriptorsObj = Object.fromEntries(faceDescriptors);
      await recognitionQueue.loadDescriptors(descriptorsObj);
    }
  } catch (error) {
    console.error('Error saving face descriptor:', error);
    throw error;
  }
}

// Nhận diện khuôn mặt từ image buffer (sử dụng Worker Queue)
async function recognizeFace(imageBuffer, useOptimizations = true) {
  if (!isQueueReady) {
    return { error: 'Recognition queue not ready' };
  }

  try {
    // Throttle: Tránh nhận diện quá nhanh
    const now = Date.now();
    if (useOptimizations && now - lastRecognitionTime < RECOGNITION_THROTTLE) {
      return { throttled: true };
    }
    lastRecognitionTime = now;

    // Resize ảnh để tăng tốc
    if (useOptimizations && OPTIMIZATIONS.resizeImage) {
      imageBuffer = await resizeImage(imageBuffer, 640);
    }

    // Gửi đến worker queue (không block main thread)
    const result = await recognitionQueue.recognize(imageBuffer, {
      scoreThreshold: OPTIMIZATIONS.scoreThreshold,
      maxFaces: OPTIMIZATIONS.maxFaces,
      threshold: 0.6
    });

    // Cache kết quả
    if (result.results && result.results.length > 0) {
      result.results.forEach(r => {
        if (r.name !== 'Unknown') {
          recognitionCache.set(r.name, {
            timestamp: Date.now(),
            result: r.name
          });
        }
      });
    }

    return result;
  } catch (error) {
    console.error('Recognition error:', error);
    return { error: error.message };
  }
}

// Learn face từ nhiều ảnh (sử dụng Worker Queue)
async function learnFace(name, imageBuffers) {
  if (!isQueueReady) {
    throw new Error('Recognition queue not ready');
  }

  // Gửi đến worker queue
  const descriptors = await recognitionQueue.learn(imageBuffers);

  if (descriptors.length === 0) {
    throw new Error('No face detected in images');
  }

  // Lưu và sync với workers
  await saveFaceDescriptor(name, descriptors);

  return { success: true, samples: descriptors.length };
}

// ============= API ENDPOINTS =============

// ESP32 PUSH frame endpoint - ESP32 gửi frame đến đây
app.post('/push-frame', express.raw({ type: 'image/jpeg', limit: '1mb' }), (req, res) => {
  if (!req.body || req.body.length === 0) {
    return res.status(400).send('No frame data');
  }

  // Lưu frame mới nhất
  latestFrame = req.body;
  frameCount++;

  // Broadcast đến tất cả clients đang xem stream
  const boundary = '\r\n--frame\r\n';
  const header = `Content-Type: image/jpeg\r\nContent-Length: ${req.body.length}\r\n\r\n`;
  
  streamClients.forEach(client => {
    try {
      client.write(boundary);
      client.write(header);
      client.write(req.body);
    } catch (error) {
      streamClients.delete(client);
    }
  });

  res.sendStatus(200);
});

// Stream endpoint - Clients kết nối vào đây để xem stream
app.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'Connection': 'close'
  });

  // Thêm client vào set
  streamClients.add(res);
  console.log(`Client connected to stream. Total clients: ${streamClients.size}`);

  // Gửi frame mới nhất nếu có
  if (latestFrame) {
    const boundary = '\r\n--frame\r\n';
    const header = `Content-Type: image/jpeg\r\nContent-Length: ${latestFrame.length}\r\n\r\n`;
    res.write(boundary);
    res.write(header);
    res.write(latestFrame);
  }

  // Xử lý khi client disconnect
  req.on('close', () => {
    streamClients.delete(res);
    console.log(`Client disconnected. Remaining clients: ${streamClients.size}`);
  });

  req.on('error', () => {
    streamClients.delete(res);
  });
});

// Capture và nhận diện từ latest frame
app.get('/api/recognize', async (req, res) => {
  try {
    if (!latestFrame) {
      return res.status(404).json({ error: 'No frame available' });
    }

    const result = await recognizeFace(latestFrame);
    
    // Nếu nhận diện được người, tự động mở cửa
    if (result.results && result.results.length > 0) {
      const recognized = result.results.find(r => r.name !== 'Unknown');
      if (recognized) {
        // Gửi lệnh mở cửa đến ESP32
        try {
          await axios.post(`http://${ESP32_IP}/relay`, {
            action: 'open',
            duration: 2000
          });
          result.doorOpened = true;
        } catch (error) {
          console.error('Cannot control relay:', error.message);
        }
      }
    }

    res.json(result);
  } catch (error) {
    console.error('Recognition error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Learn face từ webcam/upload
app.post('/api/learn', upload.array('images', 10), async (req, res) => {
  try {
    const { name } = req.body;
    
    if (!name || !req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Name and images required' });
    }

    const imageBuffers = req.files.map(file => file.buffer);
    const result = await learnFace(name, imageBuffers);
    
    res.json({
      success: true,
      message: `Learned ${result.samples} samples for ${name}`
    });
  } catch (error) {
    console.error('Learn error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Learn từ latest frames
app.post('/api/learn-from-camera', async (req, res) => {
  try {
    const { name, samples = 5 } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Name required' });
    }

    if (!latestFrame) {
      return res.status(404).json({ error: 'No frame available' });
    }

    const imageBuffers = [];
    
    // Lưu frame hiện tại và đợi frame mới
    for (let i = 0; i < samples; i++) {
      if (latestFrame) {
        imageBuffers.push(Buffer.from(latestFrame));
      }
      // Delay để chờ frame mới từ ESP32
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    const result = await learnFace(name, imageBuffers);
    
    res.json({
      success: true,
      message: `Learned ${result.samples} samples for ${name}`
    });
  } catch (error) {
    console.error('Learn error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Xóa face
app.delete('/api/face/:name', async (req, res) => {
  try {
    const { name } = req.params;
    faceDescriptors.delete(name);
    
    const filePath = path.join(FACE_DATA_DIR, `${name}.json`);
    await fs.unlink(filePath);
    
    res.json({ success: true, message: `Deleted ${name}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Xóa tất cả
app.delete('/api/faces', async (req, res) => {
  try {
    faceDescriptors.clear();
    const files = await fs.readdir(FACE_DATA_DIR);
    
    for (const file of files) {
      if (file.endsWith('.json')) {
        await fs.unlink(path.join(FACE_DATA_DIR, file));
      }
    }
    
    res.json({ success: true, message: 'All faces deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List faces
app.get('/api/faces', async (req, res) => {
  const faces = Array.from(faceDescriptors.keys()).map(name => ({
    name,
    samples: faceDescriptors.get(name).length
  }));
  res.json({ faces, total: faces.length });
});

// Điều khiển relay
app.post('/api/relay', async (req, res) => {
  try {
    const response = await axios.post(`http://${ESP32_IP}/relay`, req.body);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Status
app.get('/api/status', async (req, res) => {
  try {
    const espStatus = await axios.get(`http://${ESP32_IP}/status`, { timeout: 2000 });
    res.json({
      esp32: espStatus.data,
      server: {
        queueReady: isQueueReady,
        facesCount: faceDescriptors.size,
        streamClients: streamClients.size,
        framesReceived: frameCount,
        hasLatestFrame: !!latestFrame,
        recognitionStats: isQueueReady ? recognitionQueue.getStats() : null
      }
    });
  } catch (error) {
    res.json({
      esp32: { error: 'Cannot connect to ESP32' },
      server: {
        queueReady: isQueueReady,
        facesCount: faceDescriptors.size,
        streamClients: streamClients.size,
        framesReceived: frameCount,
        hasLatestFrame: !!latestFrame,
        recognitionStats: isQueueReady ? recognitionQueue.getStats() : null
      }
    });
  }
});

// Capture ảnh đơn - trả về latest frame
app.get('/capture', (req, res) => {
  if (!latestFrame) {
    return res.status(404).send('No frame available');
  }
  
  res.setHeader('Content-Type', 'image/jpeg');
  res.send(latestFrame);
});

// ============= KHỞI ĐỘNG =============

async function startServer() {
  // Khởi tạo Recognition Queue với Worker Threads
  await initializeRecognitionQueue();
  
  // Load face descriptors và sync với workers
  await loadFaceDescriptors();

  // Route mặc định redirect đến index_advanced.html
  app.get('/', (req, res) => {
    res.redirect('/index_advanced.html');
  });

  app.listen(SERVER_PORT, () => {
    console.log('================================');
    console.log(`🚀 Server running at http://localhost:${SERVER_PORT}`);
    console.log(`📹 Waiting for ESP32 to push frames...`);
    console.log(`📊 Loaded faces: ${faceDescriptors.size}`);
    console.log(`🤖 Face recognition: ${isQueueReady ? 'Enabled (Multi-threaded)' : 'Disabled'}`);
    if (isQueueReady) {
      const stats = recognitionQueue.getStats();
      console.log(`🛠️  Worker threads: ${stats.workers}`);
    }
    console.log('================================');
    console.log(`\n📝 ESP32 should POST frames to: http://YOUR_SERVER_IP:${SERVER_PORT}/push-frame`);
    console.log(`🌐 Access web UI at: http://localhost:${SERVER_PORT}\n`);
  });
}

// Cleanup khi tắt
process.on('SIGINT', async () => {
  console.log('\n\nShutting down server...');
  await recognitionQueue.terminate();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n\nShutting down server...');
  await recognitionQueue.terminate();
  process.exit(0);
});

startServer();
