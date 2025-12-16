// recognition-worker.js - Worker thread xử lý nhận diện face
const { parentPort, workerData } = require('worker_threads');
const { createCanvas, loadImage } = require('canvas');
const faceapi = require('face-api.js');
const canvas = require('canvas');
const path = require('path');

// Monkey-patch canvas cho face-api.js
const { Canvas, Image, ImageData } = canvas;
faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

let faceDescriptors = new Map();
let isModelLoaded = false;

// Load models
async function loadModels() {
  const MODEL_URL = path.join(__dirname, 'models');
  
  try {
    console.log('[Worker] Loading face-api.js models...');
    await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODEL_URL);
    await faceapi.nets.faceLandmark68Net.loadFromDisk(MODEL_URL);
    await faceapi.nets.faceRecognitionNet.loadFromDisk(MODEL_URL);
    isModelLoaded = true;
    console.log('[Worker] ✓ Models loaded successfully');
    return true;
  } catch (error) {
    console.error('[Worker] Error loading models:', error);
    return false;
  }
}

// Load face descriptors
function loadFaceDescriptors(descriptorsData) {
  faceDescriptors.clear();
  for (const [name, descriptors] of Object.entries(descriptorsData)) {
    faceDescriptors.set(name, descriptors.map(d => new Float32Array(d)));
  }
  console.log(`[Worker] Loaded ${faceDescriptors.size} face descriptors`);
}

// Nhận diện face
async function recognizeFace(imageBuffer, options) {
  if (!isModelLoaded) {
    return { error: 'Models not loaded' };
  }

  try {
    const img = await loadImage(imageBuffer);
    
    // Sử dụng options tối ưu
    const detectionOptions = new faceapi.SsdMobilenetv1Options({
      minConfidence: options.scoreThreshold || 0.5,
      maxResults: options.maxFaces || 3
    });
    
    const detections = await faceapi
      .detectAllFaces(img, detectionOptions)
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (detections.length === 0) {
      return { faces: 0, results: [] };
    }

    const results = [];

    for (const detection of detections) {
      let bestMatch = { name: 'Unknown', distance: 1.0 };

      // So sánh với face descriptors
      for (const [name, descriptors] of faceDescriptors.entries()) {
        const descriptor = descriptors[0]; // Chỉ dùng descriptor đầu tiên
        const distance = faceapi.euclideanDistance(
          detection.descriptor,
          descriptor
        );
        if (distance < bestMatch.distance) {
          bestMatch = { name, distance };
        }
      }

      const threshold = options.threshold || 0.6;
      const recognizedName = bestMatch.distance < threshold ? bestMatch.name : 'Unknown';
      
      results.push({
        name: recognizedName,
        confidence: (1 - bestMatch.distance).toFixed(2),
        box: {
          x: Math.round(detection.detection.box.x),
          y: Math.round(detection.detection.box.y),
          width: Math.round(detection.detection.box.width),
          height: Math.round(detection.detection.box.height)
        }
      });
    }

    return { faces: detections.length, results };
  } catch (error) {
    console.error('[Worker] Recognition error:', error);
    return { error: error.message };
  }
}

// Learn face
async function learnFace(imageBuffers) {
  if (!isModelLoaded) {
    throw new Error('Models not loaded');
  }

  const descriptors = [];

  for (const buffer of imageBuffers) {
    const img = await loadImage(Buffer.from(buffer));
    const detection = await faceapi
      .detectSingleFace(img)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (detection) {
      descriptors.push(Array.from(detection.descriptor));
    }
  }

  if (descriptors.length === 0) {
    throw new Error('No face detected in images');
  }

  return descriptors;
}

// Message handler
parentPort.on('message', async (msg) => {
  const { type, data, id } = msg;

  try {
    switch (type) {
      case 'loadModels':
        const success = await loadModels();
        parentPort.postMessage({ type: 'modelLoaded', success, id });
        break;

      case 'loadDescriptors':
        loadFaceDescriptors(data.descriptors);
        parentPort.postMessage({ type: 'descriptorsLoaded', id });
        break;

      case 'recognize':
        const result = await recognizeFace(Buffer.from(data.imageBuffer), data.options);
        parentPort.postMessage({ type: 'recognitionResult', result, id });
        break;

      case 'learn':
        const descriptors = await learnFace(data.imageBuffers);
        parentPort.postMessage({ type: 'learnResult', descriptors, id });
        break;

      default:
        parentPort.postMessage({ type: 'error', error: 'Unknown command', id });
    }
  } catch (error) {
    parentPort.postMessage({ 
      type: 'error', 
      error: error.message, 
      id 
    });
  }
});

console.log('[Worker] Recognition worker started');
