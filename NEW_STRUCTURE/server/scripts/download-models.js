/**
 * Download face-api.js Models
 * 
 * Downloads required AI models for face recognition
 * Run this before starting the server
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const MODEL_DIR = path.join(__dirname, '../models');
const MODEL_BASE_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';

const MODELS = [
  // SSD MobileNet v1 - Face detection
  'ssd_mobilenetv1_model-shard1',
  'ssd_mobilenetv1_model-shard2',
  'ssd_mobilenetv1_model-weights_manifest.json',
  
  // Face Landmark 68 - Facial landmarks
  'face_landmark_68_model-shard1',
  'face_landmark_68_model-weights_manifest.json',
  
  // Face Recognition - Face descriptors
  'face_recognition_model-shard1',
  'face_recognition_model-shard2',
  'face_recognition_model-weights_manifest.json'
];

/**
 * Download a single file
 */
function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    // Check if file already exists
    if (fs.existsSync(dest)) {
      console.log(`✓ ${path.basename(dest)} (already exists)`);
      return resolve();
    }

    console.log(`  Downloading ${path.basename(dest)}...`);

    const file = fs.createWriteStream(dest);
    
    https.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download: ${response.statusCode}`));
        return;
      }

      response.pipe(file);

      file.on('finish', () => {
        file.close();
        console.log(`✓ ${path.basename(dest)}`);
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});  // Delete incomplete file
      reject(err);
    });
  });
}

/**
 * Download all models
 */
async function downloadModels() {
  console.log('====================================');
  console.log('Downloading face-api.js Models');
  console.log('====================================\n');

  // Create models directory
  if (!fs.existsSync(MODEL_DIR)) {
    fs.mkdirSync(MODEL_DIR, { recursive: true });
    console.log(`✓ Created directory: ${MODEL_DIR}\n`);
  }

  console.log('Downloading models...\n');

  try {
    for (const model of MODELS) {
      const url = `${MODEL_BASE_URL}/${model}`;
      const dest = path.join(MODEL_DIR, model);
      await downloadFile(url, dest);
    }

    console.log('\n====================================');
    console.log('✓ All models downloaded successfully');
    console.log('====================================\n');
    
    return true;
  } catch (error) {
    console.error('\n✗ Error downloading models:', error.message);
    console.log('\nPlease try again or download manually from:');
    console.log(MODEL_BASE_URL);
    return false;
  }
}

// Run if called directly
if (require.main === module) {
  downloadModels()
    .then(success => process.exit(success ? 0 : 1))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = downloadModels;
