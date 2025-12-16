#!/usr/bin/env python3
"""
Python Face Recognition Service
Real-time face recognition using face_recognition library
Port: 3002
"""

import os
import json
import time
import numpy as np
import face_recognition
import cv2
from flask import Flask, request, jsonify
from flask_cors import CORS
from io import BytesIO
from PIL import Image
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Storage for known face encodings
known_face_encodings = []
known_face_names = []
known_face_data = {}

# Paths
FACE_DATA_DIR = os.path.join('/app', '..', 'server', 'face_data')

# Configuration
RECOGNITION_TOLERANCE = 0.6  # Lower = more strict (default 0.6)
MODEL = 'hog'  # 'hog' (fast CPU) or 'cnn' (accurate but slow, needs GPU)

def load_face_data():
    """Load all face encodings from face_data directory"""
    global known_face_encodings, known_face_names, known_face_data
    
    known_face_encodings = []
    known_face_names = []
    known_face_data = {}
    
    if not os.path.exists(FACE_DATA_DIR):
        logger.warning(f"Face data directory not found: {FACE_DATA_DIR}")
        return 0
    
    count = 0
    for filename in os.listdir(FACE_DATA_DIR):
        if filename.endswith('.json'):
            filepath = os.path.join(FACE_DATA_DIR, filename)
            try:
                with open(filepath, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    name = data.get('name', filename.replace('.json', ''))
                    descriptors = data.get('descriptors', [])
                    
                    for desc in descriptors:
                        encoding = np.array(desc)
                        known_face_encodings.append(encoding)
                        known_face_names.append(name)
                    
                    known_face_data[name] = {
                        'samples': len(descriptors),
                        'created': data.get('created', ''),
                        'updated': data.get('updated', '')
                    }
                    count += 1
                    logger.info(f"Loaded {len(descriptors)} encodings for {name}")
            except Exception as e:
                logger.error(f"Error loading {filename}: {e}")
    
    logger.info(f"Total loaded: {count} profiles, {len(known_face_encodings)} encodings")
    return count

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({
        'status': 'ok',
        'service': 'face-recognition',
        'profiles': len(known_face_data),
        'encodings': len(known_face_encodings),
        'model': MODEL,
        'tolerance': RECOGNITION_TOLERANCE
    })

@app.route('/reload', methods=['POST'])
def reload_data():
    """Reload face data from disk"""
    try:
        count = load_face_data()
        return jsonify({
            'success': True,
            'profiles': count,
            'encodings': len(known_face_encodings)
        })
    except Exception as e:
        logger.error(f"Reload error: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/recognize', methods=['POST'])
def recognize():
    """
    Recognize faces in uploaded image
    
    Expected: multipart/form-data with 'image' file
    Returns: {
        'success': bool,
        'faces': [{'name': str, 'confidence': float, 'location': [top, right, bottom, left]}],
        'count': int,
        'processing_time': float
    }
    """
    start_time = time.time()
    
    try:
        # Get image from request
        if 'image' not in request.files:
            return jsonify({'success': False, 'error': 'No image provided'}), 400
        
        image_file = request.files['image']
        
        # Read and decode image
        image_bytes = image_file.read()
        image = Image.open(BytesIO(image_bytes))
        
        # Convert to RGB numpy array
        rgb_image = np.array(image.convert('RGB'))
        
        # Find faces in image
        face_locations = face_recognition.face_locations(rgb_image, model=MODEL)
        
        if len(face_locations) == 0:
            return jsonify({
                'success': True,
                'faces': [],
                'count': 0,
                'processing_time': round(time.time() - start_time, 3)
            })
        
        # Get face encodings
        face_encodings = face_recognition.face_encodings(rgb_image, face_locations)
        
        results = []
        for (top, right, bottom, left), face_encoding in zip(face_locations, face_encodings):
            # Compare with known faces
            if len(known_face_encodings) == 0:
                results.append({
                    'name': 'Unknown',
                    'confidence': 0.0,
                    'location': [top, right, bottom, left]
                })
                continue
            
            # Calculate face distances
            face_distances = face_recognition.face_distance(known_face_encodings, face_encoding)
            best_match_index = np.argmin(face_distances)
            
            name = "Unknown"
            confidence = 0.0
            
            if face_distances[best_match_index] < RECOGNITION_TOLERANCE:
                name = known_face_names[best_match_index]
                # Convert distance to confidence (0-1, higher is better)
                confidence = round(1.0 - face_distances[best_match_index], 3)
            
            results.append({
                'name': name,
                'confidence': confidence,
                'location': [top, right, bottom, left]
            })
        
        processing_time = round(time.time() - start_time, 3)
        
        logger.info(f"Recognized {len(results)} faces in {processing_time}s")
        
        return jsonify({
            'success': True,
            'faces': results,
            'count': len(results),
            'processing_time': processing_time
        })
        
    except Exception as e:
        logger.error(f"Recognition error: {e}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/profiles', methods=['GET'])
def get_profiles():
    """Get list of known face profiles"""
    return jsonify({
        'success': True,
        'profiles': known_face_data,
        'count': len(known_face_data)
    })

if __name__ == '__main__':
    logger.info("=" * 50)
    logger.info("Python Face Recognition Service")
    logger.info("=" * 50)
    logger.info(f"Model: {MODEL}")
    logger.info(f"Tolerance: {RECOGNITION_TOLERANCE}")
    
    # Load face data
    logger.info("Loading face data...")
    profiles_loaded = load_face_data()
    logger.info(f"Loaded {profiles_loaded} profiles")
    
    logger.info("=" * 50)
    logger.info("Starting Flask server on 0.0.0.0:3002")
    logger.info("=" * 50)
    
    app.run(host='0.0.0.0', port=3002, debug=False)
