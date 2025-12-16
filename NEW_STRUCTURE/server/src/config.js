/**
 * Server Configuration
 * 
 * Centralized configuration management
 * Loads from environment variables with sensible defaults
 */

module.exports = {
  // Server settings
  server: {
    port: parseInt(process.env.PORT) || 3000,
    host: process.env.HOST || '0.0.0.0',
    env: process.env.NODE_ENV || 'development'
  },

  // ESP32-CAM settings
  esp32: {
    ip: process.env.ESP32_IP || '192.168.1.100',
    port: 80
  },

  // Recognition settings
  recognition: {
    // Number of worker threads
    workerThreads: parseInt(process.env.WORKER_THREADS) || 2,
    
    // Throttle time between recognitions (ms)
    throttle: parseInt(process.env.RECOGNITION_THROTTLE) || 500,
    
    // Input image size for recognition (smaller = faster, less accurate)
    inputSize: parseInt(process.env.INPUT_SIZE) || 320,
    
    // Score threshold for face detection (0-1)
    scoreThreshold: parseFloat(process.env.SCORE_THRESHOLD) || 0.5,
    
    // Match threshold for face recognition (0-1, lower = more strict)
    matchThreshold: parseFloat(process.env.MATCH_THRESHOLD) || 0.6,
    
    // Maximum faces to detect per frame
    maxFaces: parseInt(process.env.MAX_FACES) || 3,
    
    // Whether to resize images before recognition
    resizeImage: process.env.RESIZE_IMAGE !== 'false'
  },

  // Stream settings
  stream: {
    fps: parseInt(process.env.STREAM_FPS) || 10,
    quality: parseInt(process.env.STREAM_QUALITY) || 80
  },

  // Security settings
  security: {
    apiKey: process.env.API_KEY || null,
    enableAuth: process.env.ENABLE_AUTH === 'true',
    corsOrigins: process.env.CORS_ORIGINS || '*'
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    toFile: process.env.LOG_TO_FILE === 'true'
  }
};
