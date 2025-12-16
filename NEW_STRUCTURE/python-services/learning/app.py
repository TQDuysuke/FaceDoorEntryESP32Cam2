#!/usr/bin/env python3
"""
Python Face Learning Service
Train face recognition from multiple images
Port: 3001
"""

import os
import json
import time
from datetime import datetime
import numpy as np
import face_recognition
from flask import Flask, request, jsonify
from flask_cors import CORS
from io import BytesIO
from PIL import Image
import logging
import requests

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Paths
FACE_DATA_DIR = os.path.join('/app', '..', 'server', 'face_data')

# Configuration
MODEL = 'hog'  # 'hog' (fast CPU) or 'cnn' (accurate but slow, needs GPU)
RECOGNITION_SERVICE_URL = os.getenv('RECOGNITION_SERVICE_URL', 'http://face-recognition:3002')

def ensure_face_data_dir():
    """Ensure face_data directory exists"""
    os.makedirs(FACE_DATA_DIR, exist_ok=True)

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({
        'status': 'ok',
        'service': 'face-learning',
        'model': MODEL,
        'face_data_dir': FACE_DATA_DIR
    })

@app.route('/learn', methods=['POST'])
def learn():
    """
    Learn face from multiple images
    
    Expected: multipart/form-data with:
    - name: person's name
    - images: multiple image files
    
    Returns: {
        'success': bool,
        'samples': int,
        'descriptors': [[float]],
        'warnings': [str]
    }
    """
    start_time = time.time()
    
    try:
        # Get name from form
        name = request.form.get('name', '').strip()
        if not name:
            return jsonify({'success': False, 'error': 'Name is required'}), 400
        
        # Get images from request
        if 'images' not in request.files:
            return jsonify({'success': False, 'error': 'No images provided'}), 400
        
        images = request.files.getlist('images')
        if len(images) == 0:
            return jsonify({'success': False, 'error': 'No images provided'}), 400
        
        logger.info(f"Learning face for '{name}' from {len(images)} images")
        
        # Process each image and extract face encodings
        all_encodings = []
        warnings = []
        
        for idx, image_file in enumerate(images):
            try:
                # Read and decode image
                image_bytes = image_file.read()
                image = Image.open(BytesIO(image_bytes))
                
                # Convert to RGB numpy array
                rgb_image = np.array(image.convert('RGB'))
                
                # Find faces in image
                face_locations = face_recognition.face_locations(rgb_image, model=MODEL)
                
                if len(face_locations) == 0:
                    warnings.append(f"Image {idx + 1}: No face detected")
                    continue
                
                if len(face_locations) > 1:
                    warnings.append(f"Image {idx + 1}: Multiple faces detected, using the largest one")
                    # Get the largest face
                    areas = [(b - t) * (r - l) for (t, r, b, l) in face_locations]
                    largest_idx = np.argmax(areas)
                    face_locations = [face_locations[largest_idx]]
                
                # Get face encoding
                encodings = face_recognition.face_encodings(rgb_image, face_locations)
                
                if len(encodings) > 0:
                    all_encodings.append(encodings[0].tolist())
                    logger.info(f"Image {idx + 1}: Extracted face encoding")
                else:
                    warnings.append(f"Image {idx + 1}: Could not encode face")
                
            except Exception as e:
                logger.error(f"Error processing image {idx + 1}: {e}")
                warnings.append(f"Image {idx + 1}: {str(e)}")
        
        if len(all_encodings) == 0:
            return jsonify({
                'success': False,
                'error': 'No faces detected in any images',
                'warnings': warnings
            }), 400
        
        # Save face data
        ensure_face_data_dir()
        
        face_file = os.path.join(FACE_DATA_DIR, f"{name}.json")
        
        # Load existing data if exists
        if os.path.exists(face_file):
            with open(face_file, 'r', encoding='utf-8') as f:
                existing_data = json.load(f)
                created_at = existing_data.get('created', datetime.now().isoformat())
        else:
            created_at = datetime.now().isoformat()
        
        # Prepare face data
        face_data = {
            'name': name,
            'descriptors': all_encodings,
            'created': created_at,
            'updated': datetime.now().isoformat(),
            'samples': len(all_encodings)
        }
        
        # Save to file
        with open(face_file, 'w', encoding='utf-8') as f:
            json.dump(face_data, f, indent=2, ensure_ascii=False)
        
        logger.info(f"Saved {len(all_encodings)} encodings for '{name}' to {face_file}")
        
        # Notify recognition service to reload
        try:
            reload_response = requests.post(
                f"{RECOGNITION_SERVICE_URL}/reload",
                timeout=5
            )
            if reload_response.status_code == 200:
                logger.info("Recognition service reloaded successfully")
            else:
                logger.warning(f"Recognition service reload failed: {reload_response.status_code}")
        except Exception as e:
            logger.warning(f"Could not notify recognition service: {e}")
        
        processing_time = round(time.time() - start_time, 3)
        
        return jsonify({
            'success': True,
            'samples': len(all_encodings),
            'descriptors': all_encodings,
            'warnings': warnings,
            'processing_time': processing_time
        })
        
    except Exception as e:
        logger.error(f"Learning error: {e}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/delete', methods=['POST'])
def delete_face():
    """Delete a face profile"""
    try:
        data = request.get_json()
        name = data.get('name', '').strip()
        
        if not name:
            return jsonify({'success': False, 'error': 'Name is required'}), 400
        
        face_file = os.path.join(FACE_DATA_DIR, f"{name}.json")
        
        if not os.path.exists(face_file):
            return jsonify({'success': False, 'error': 'Profile not found'}), 404
        
        os.remove(face_file)
        logger.info(f"Deleted profile: {name}")
        
        # Notify recognition service to reload
        try:
            requests.post(f"{RECOGNITION_SERVICE_URL}/reload", timeout=5)
        except:
            pass
        
        return jsonify({'success': True, 'message': f"Deleted profile: {name}"})
        
    except Exception as e:
        logger.error(f"Delete error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/list', methods=['GET'])
def list_profiles():
    """List all face profiles"""
    try:
        ensure_face_data_dir()
        
        profiles = []
        for filename in os.listdir(FACE_DATA_DIR):
            if filename.endswith('.json'):
                filepath = os.path.join(FACE_DATA_DIR, filename)
                try:
                    with open(filepath, 'r', encoding='utf-8') as f:
                        data = json.load(f)
                        profiles.append({
                            'name': data.get('name', filename.replace('.json', '')),
                            'samples': data.get('samples', 0),
                            'created': data.get('created', ''),
                            'updated': data.get('updated', '')
                        })
                except Exception as e:
                    logger.error(f"Error reading {filename}: {e}")
        
        return jsonify({
            'success': True,
            'profiles': profiles,
            'count': len(profiles)
        })
        
    except Exception as e:
        logger.error(f"List error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

if __name__ == '__main__':
    logger.info("=" * 50)
    logger.info("Python Face Learning Service")
    logger.info("=" * 50)
    logger.info(f"Model: {MODEL}")
    logger.info(f"Face data directory: {FACE_DATA_DIR}")
    
    # Ensure directories exist
    ensure_face_data_dir()
    
    logger.info("=" * 50)
    logger.info("Starting Flask server on 0.0.0.0:3001")
    logger.info("=" * 50)
    
    app.run(host='0.0.0.0', port=3001, debug=False)
