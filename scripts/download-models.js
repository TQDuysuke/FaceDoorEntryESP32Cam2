const fs = require('fs');
const https = require('https');
const path = require('path');

const MODEL_DIR = path.join(__dirname, '..', 'models');
const BASE_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights/';

const MODELS = [
  'ssd_mobilenetv1_model-weights_manifest.json',
  'ssd_mobilenetv1_model-shard1',
  'ssd_mobilenetv1_model-shard2',
  'face_landmark_68_model-weights_manifest.json',
  'face_landmark_68_model-shard1',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model-shard1',
  'face_recognition_model-shard2'
];

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    
    https.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download ${url}: ${response.statusCode}`));
        return;
      }
      
      response.pipe(file);
      
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function downloadModels() {
  // Create models directory
  if (!fs.existsSync(MODEL_DIR)) {
    fs.mkdirSync(MODEL_DIR, { recursive: true });
    console.log('✓ Created models directory');
  }

  console.log('Downloading face-api.js models...\n');

  for (const model of MODELS) {
    const url = BASE_URL + model;
    const dest = path.join(MODEL_DIR, model);
    
    try {
      process.stdout.write(`Downloading ${model}... `);
      await downloadFile(url, dest);
      console.log('✓');
    } catch (error) {
      console.log('✗');
      console.error(`Error: ${error.message}`);
    }
  }

  console.log('\n✓ All models downloaded successfully!');
  console.log(`Models location: ${MODEL_DIR}`);
}

downloadModels().catch(console.error);
