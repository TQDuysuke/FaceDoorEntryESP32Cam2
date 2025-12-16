/**
 * ESP32-CAM Face Recognition Server
 * 
 * Main server file - Express.js backend with Worker Threads
 * for real-time face recognition
 * 
 * Features:
 * - MJPEG streaming from ESP32-CAM
 * - Multi-threaded face recognition
 * - RESTful API
 * - Face training and management
 * - Real-time WebSocket updates (optional)
 * 
 * Version: 4.0.0
 */

require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const multer = require('multer');
const compression = require('compression');
const helmet = require('helmet');
const fs = require('fs').promises;
const path = require('path');

const config = require('./config');

// Python Services URLs
const LEARNING_SERVICE_URL = process.env.LEARNING_SERVICE_URL || 'http://localhost:3001';
const RECOGNITION_SERVICE_URL = process.env.RECOGNITION_SERVICE_URL || 'http://localhost:3002';

// ============================================
// SERVER INITIALIZATION
// ============================================
const app = express();

// ============================================
// MIDDLEWARE
// ============================================
app.use(helmet({
  contentSecurityPolicy: false,  // Disable for iframe support
  crossOriginEmbedderPolicy: false
}));
app.use(compression());
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Multer config for file uploads
const storage = multer.memoryStorage();
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }  // 5MB limit
});

// ============================================
// GLOBAL VARIABLES
// ============================================
const FACE_DATA_DIR = path.join(__dirname, 'face_data');

// Python services status
let learningServiceReady = false;
let recognitionServiceReady = false;

// Stream management
let latestFrame = null;
let streamClients = new Set();
let frameCount = 0;
let lastFrameTime = Date.now();

// Recognition cache
let lastRecognitionTime = 0;
const recognitionCache = new Map();

// Statistics
const stats = {
  totalFrames: 0,
  totalRecognitions: 0,
  successfulRecognitions: 0,
  startTime: Date.now(),
  lastRecognition: null
};

// ============================================
// INITIALIZATION FUNCTIONS
// ============================================

async function initializeServer() {
  console.log('====================================');
  console.log('ESP32-CAM Face Recognition Server');
  console.log('Version 4.0.0');
  console.log('====================================\n');

  // Create face_data directory
  await fs.mkdir(FACE_DATA_DIR, { recursive: true });
  console.log('✓ Face data directory ready');

  // Check Python Recognition Service
  console.log('\nChecking Python Recognition Service...');
  try {
    const response = await axios.get(`${RECOGNITION_SERVICE_URL}/health`, { timeout: 5000 });
    recognitionServiceReady = true;
    console.log('✓ Recognition service ready:', response.data);
  } catch (error) {
    console.error('✗ Recognition service unavailable:', error.message);
    console.log('⚠ Face recognition will not be available');
  }

  // Check Python Learning Service
  console.log('\nChecking Python Learning Service...');
  try {
    const response = await axios.get(`${LEARNING_SERVICE_URL}/health`, { timeout: 5000 });
    learningServiceReady = true;
    console.log('✓ Learning service ready:', response.data);
  } catch (error) {
    console.error('✗ Learning service unavailable:', error.message);
    console.log('⚠ Face learning will not be available');
  }

  // Python services handle their own data loading - no need to load here

  console.log('\n====================================');
  console.log('✓ Server initialization complete');
  console.log('====================================\n');
}

// No longer needed - Python services handle their own data loading

// No longer needed - Python learning service saves data directly

// Delete face descriptor (proxy to Python learning service)
async function deleteFaceDescriptor(name) {
  try {
    const response = await axios.post(`${LEARNING_SERVICE_URL}/delete`, 
      { name },
      { headers: { 'Content-Type': 'application/json' } }
    );
    
    console.log(`✓ Deleted face data for: ${name}`);
    return true;
  } catch (error) {
    console.error(`Error deleting face data for ${name}:`, error.message);
    return false;
  }
}

// No longer needed - Python service handles image processing

// Recognize face in image (proxy to Python recognition service)
async function recognizeFace(imageBuffer, useOptimizations = true) {
  if (!recognitionServiceReady) {
    return { error: 'Recognition service not available' };
  }

  try {
    // Throttle recognition requests
    const now = Date.now();
    if (useOptimizations && now - lastRecognitionTime < config.recognition.throttle) {
      return { throttled: true };
    }
    lastRecognitionTime = now;

    // Create FormData with image
    const FormData = require('form-data');
    const formData = new FormData();
    formData.append('image', imageBuffer, 'image.jpg');

    // Call Python recognition service
    const response = await axios.post(`${RECOGNITION_SERVICE_URL}/recognize`, formData, {
      headers: formData.getHeaders(),
      timeout: 10000
    });

    const result = response.data;

    stats.totalRecognitions++;
    if (result.success && result.faces && result.faces.length > 0) {
      stats.successfulRecognitions++;
      stats.lastRecognition = { timestamp: now, result };
    }

    // Transform Python response to match old format
    return {
      results: result.faces || [],
      processingTime: result.processing_time || 0
    };
  } catch (error) {
    console.error('Recognition error:', error.message);
    return { error: error.message };
  }
}

// Learn face from multiple images (using Python learning service)
async function learnFace(name, imageBuffers) {
  try {
    console.log(`[Server] Learning face for: ${name} with ${imageBuffers.length} images`);
    
    // Create FormData to send to learning service
    const FormData = require('form-data');
    const formData = new FormData();
    formData.append('name', name);
    
    imageBuffers.forEach((buffer, index) => {
      formData.append('images', buffer, `image_${index}.jpg`);
    });

    // Call Python learning service
    const response = await axios.post(`${LEARNING_SERVICE_URL}/learn`, formData, {
      headers: formData.getHeaders(),
      timeout: 30000,
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });

    const result = response.data;

    if (!result.success || !result.descriptors || result.descriptors.length === 0) {
      throw new Error(result.error || 'No faces detected in images');
    }

    console.log(`[Server] Python service trained ${result.samples} samples`);
    if (result.warnings && result.warnings.length > 0) {
      console.log(`[Server] Warnings:`, result.warnings);
    }

    // Python service already saved the data, no need to call saveFaceDescriptor
    
    return { 
      success: true, 
      samples: result.samples,
      warnings: result.warnings || []
    };
  } catch (error) {
    console.error('[Server] Learn face error:', error.response?.data || error.message);
    throw error;
  }
}

// ============================================
// API ROUTES
// ============================================

// ESP32 push frame endpoint
app.post('/push-frame', express.raw({ type: 'image/jpeg', limit: '2mb' }), async (req, res) => {
  if (!req.body || req.body.length === 0) {
    return res.status(400).send('No frame data');
  }

  // Update frame
  latestFrame = req.body;
  frameCount++;
  stats.totalFrames++;
  lastFrameTime = Date.now();

  // Broadcast to stream clients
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

  // Optional: Trigger recognition
  if (recognitionServiceReady && frameCount % 5 === 0) {  // Recognize every 5th frame
    recognizeFace(req.body, true).catch(err => {
      console.error('Background recognition error:', err);
    });
  }

  res.sendStatus(200);
});

// Stream endpoint
app.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0',
    'Connection': 'close'
  });

  streamClients.add(res);
  console.log(`✓ Client connected to stream (total: ${streamClients.size})`);

  // Send latest frame if available
  if (latestFrame) {
    try {
      const boundary = '\r\n--frame\r\n';
      const header = `Content-Type: image/jpeg\r\nContent-Length: ${latestFrame.length}\r\n\r\n`;
      res.write(boundary);
      res.write(header);
      res.write(latestFrame);
    } catch (error) {
      streamClients.delete(res);
    }
  }

  // Handle client disconnect
  req.on('close', () => {
    streamClients.delete(res);
    console.log(`Client disconnected from stream (remaining: ${streamClients.size})`);
  });
});

// Status endpoint
app.get('/api/status', (req, res) => {
  const uptime = Math.floor((Date.now() - stats.startTime) / 1000);
  const fps = frameCount > 0 ? (frameCount / uptime).toFixed(2) : 0;

  res.json({
    status: 'running',
    version: '5.0.0',  // Python-powered
    uptime: uptime,
    services: {
      recognition: recognitionServiceReady,
      learning: learningServiceReady
    },
    stream: {
      connected: streamClients.size,
      totalFrames: stats.totalFrames,
      fps: parseFloat(fps),
      lastFrame: Date.now() - lastFrameTime
    },
    recognition: {
      total: stats.totalRecognitions,
      successful: stats.successfulRecognitions
    },
    esp32: {
      ip: config.esp32.ip,
      connected: Date.now() - lastFrameTime < 5000
    }
  });
});

// Get all trained faces (from Python learning service)
app.get('/api/faces', async (req, res) => {
  try {
    const response = await axios.get(`${LEARNING_SERVICE_URL}/list`);
    res.json(response.data.profiles || []);
  } catch (error) {
    console.error('Error getting faces:', error.message);
    res.status(500).json({ error: 'Could not fetch face profiles' });
  }
});

// Learn new face
app.post('/api/learn', upload.array('images', 10), async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Name and images are required' });
    }

    const imageBuffers = req.files.map(file => file.buffer);
    const result = await learnFace(name, imageBuffers);

    res.json(result);
  } catch (error) {
    console.error('Learn face error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Recognize face in uploaded image
app.post('/api/recognize', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Image is required' });
    }

    const result = await recognizeFace(req.file.buffer, false);
    res.json(result);
  } catch (error) {
    console.error('Recognize error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete face
app.delete('/api/faces/:name', async (req, res) => {
  try {
    const { name } = req.params;
    const success = await deleteFaceDescriptor(name);

    if (success) {
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Face not found' });
    }
  } catch (error) {
    console.error('Delete face error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Control ESP32 relay
app.post('/api/relay', async (req, res) => {
  try {
    const { action, duration = 3000 } = req.body;

    if (!action || !['open', 'close'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action' });
    }

    const response = await axios.post(
      `http://${config.esp32.ip}/relay`,
      { action, duration },
      { timeout: 5000 }
    );

    res.json({ success: true, data: response.data });
  } catch (error) {
    console.error('Relay control error:', error);
    res.status(500).json({ error: 'Failed to control relay' });
  }
});

// Door unlock endpoint (for recognized faces)
app.post('/api/door/unlock', async (req, res) => {
  try {
    const { name, duration = 5000 } = req.body;

    console.log(`[Door] Unlocking for ${name}...`);

    // Send unlock command to ESP32
    const response = await axios.post(
      `http://${config.esp32.ip}/relay`,
      { action: 'open', duration },
      { timeout: 5000 }
    );

    // Log the access
    console.log(`[Door] ✓ Door unlocked for ${name} (${duration}ms)`);

    res.json({ 
      success: true, 
      message: `Door unlocked for ${name}`,
      duration 
    });
  } catch (error) {
    console.error('[Door] Unlock error:', error.message);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to unlock door' 
    });
  }
});

// Get latest recognition result (for polling)
let latestRecognition = null;

app.get('/api/recognize/latest', (req, res) => {
  if (latestRecognition) {
    res.json(latestRecognition);
  } else {
    res.json({ timestamp: 0, faces: [] });
  }
});

// Update this to save latest recognition
const originalRecognizeFace = recognizeFace;
recognizeFace = async function(imageBuffer, useOptimizations = true) {
  const result = await originalRecognizeFace(imageBuffer, useOptimizations);
  
  // Save latest recognition with timestamp
  if (result && result.results && result.results.length > 0) {
    latestRecognition = {
      timestamp: Date.now(),
      faces: result.results,
      processingTime: result.processingTime
    };
  }
  
  return result;
};

// ============================================
// START SERVER
// ============================================
async function startServer() {
  await initializeServer();

  app.listen(config.server.port, config.server.host, () => {
    console.log('====================================');
    console.log(`✓ Server running on http://${config.server.host}:${config.server.port}`);
    console.log('====================================');
    console.log(`\n📺 Web UI: http://localhost:${config.server.port}`);
    console.log(`📡 Stream: http://localhost:${config.server.port}/stream`);
    console.log(`🔌 API: http://localhost:${config.server.port}/api/status`);
    console.log(`\n🎯 ESP32-CAM: http://${config.esp32.ip}\n`);
  });
}

// Handle shutdown
process.on('SIGINT', async () => {
  console.log('\n\nShutting down server...');
  
  if (recognitionQueue) {
    await recognitionQueue.shutdown();
  }

  process.exit(0);
});

// Start!
startServer().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
