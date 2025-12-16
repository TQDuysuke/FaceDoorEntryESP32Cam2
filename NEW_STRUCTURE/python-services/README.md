# Python Face Recognition Services

## Overview
Python-based microservices for face recognition and learning using the `face_recognition` library (dlib-based).

## Services

### 1. Recognition Service (Port 3002)
Real-time face recognition from images.

**Features:**
- Face detection using HOG (CPU) or CNN (GPU)
- Face encoding comparison
- Multi-face detection
- Configurable tolerance
- Auto-reload face data

**Endpoints:**
- `GET /health` - Health check
- `POST /recognize` - Recognize faces in image
- `POST /reload` - Reload face data from disk
- `GET /profiles` - List all loaded profiles

### 2. Learning Service (Port 3001)
Train new face profiles from multiple images.

**Features:**
- Multi-image training
- Automatic face detection
- Quality warnings
- Profile management
- Auto-notify recognition service

**Endpoints:**
- `GET /health` - Health check
- `POST /learn` - Learn new face from images
- `POST /delete` - Delete face profile
- `GET /list` - List all profiles

## Installation

### Local Development
```bash
cd python-services/recognition
pip install -r requirements.txt
python app.py

cd ../learning
pip install -r requirements.txt
python app.py
```

### Docker
```bash
# Build
docker-compose build face-recognition face-learning

# Run
docker-compose up -d face-recognition face-learning

# Logs
docker logs -f face-recognition-service
docker logs -f face-learning-service
```

## Configuration

### Recognition Service
Edit `recognition/app.py`:
```python
RECOGNITION_TOLERANCE = 0.6  # Lower = more strict (0.0-1.0)
MODEL = 'hog'  # 'hog' (CPU, fast) or 'cnn' (GPU, accurate)
```

### Learning Service
Edit `learning/app.py`:
```python
MODEL = 'hog'  # 'hog' (CPU, fast) or 'cnn' (GPU, accurate)
```

## Usage Examples

### Health Check
```bash
curl http://localhost:3002/health
# Response: {"status": "ok", "service": "face-recognition", ...}

curl http://localhost:3001/health
# Response: {"status": "ok", "service": "face-learning", ...}
```

### Learn New Face
```bash
curl -X POST http://localhost:3001/learn \
  -F "name=John Doe" \
  -F "images=@photo1.jpg" \
  -F "images=@photo2.jpg" \
  -F "images=@photo3.jpg"

# Response:
# {
#   "success": true,
#   "samples": 3,
#   "descriptors": [[...], [...], [...]],
#   "warnings": [],
#   "processing_time": 1.234
# }
```

### Recognize Face
```bash
curl -X POST http://localhost:3002/recognize \
  -F "image=@test.jpg"

# Response:
# {
#   "success": true,
#   "faces": [
#     {
#       "name": "John Doe",
#       "confidence": 0.876,
#       "location": [100, 200, 300, 150]
#     }
#   ],
#   "count": 1,
#   "processing_time": 0.345
# }
```

### List Profiles
```bash
curl http://localhost:3001/list

# Response:
# {
#   "success": true,
#   "profiles": [
#     {
#       "name": "John Doe",
#       "samples": 3,
#       "created": "2025-12-16T...",
#       "updated": "2025-12-16T..."
#     }
#   ],
#   "count": 1
# }
```

### Delete Profile
```bash
curl -X POST http://localhost:3001/delete \
  -H "Content-Type: application/json" \
  -d '{"name": "John Doe"}'

# Response:
# {
#   "success": true,
#   "message": "Deleted profile: John Doe"
# }
```

### Reload Recognition Data
```bash
curl -X POST http://localhost:3002/reload

# Response:
# {
#   "success": true,
#   "profiles": 5,
#   "encodings": 15
# }
```

## Data Format

### Face Data JSON
Location: `../server/face_data/{name}.json`

```json
{
  "name": "John Doe",
  "descriptors": [
    [0.123, -0.456, 0.789, ...],  // 128-dimensional encoding
    [0.234, -0.567, 0.890, ...],
    [0.345, -0.678, 0.901, ...]
  ],
  "created": "2025-12-16T12:34:56.789Z",
  "updated": "2025-12-16T12:35:01.234Z",
  "samples": 3
}
```

## Architecture

```
┌─────────────────────────────────────┐
│   Client (Main Server)              │
└────────┬────────────────────────┬───┘
         │                        │
         │ POST /recognize        │ POST /learn
         │                        │
┌────────▼──────────┐      ┌──────▼────────────┐
│ Recognition       │      │ Learning          │
│ Service :3002     │◄─────│ Service :3001     │
│                   │ POST │                   │
│ - Load profiles   │ /reload  - Train faces  │
│ - Detect faces    │      │ - Save profiles   │
│ - Match encoding  │      │ - Notify reload   │
└────────┬──────────┘      └──────┬────────────┘
         │                        │
         └────────┬───────────────┘
                  │ Read/Write
           ┌──────▼───────┐
           │  face_data/  │
           │   *.json     │
           └──────────────┘
```

## Performance

### Speed Benchmarks (CPU)
- Face Detection: ~200-400ms per image
- Face Encoding: ~100-200ms per face
- Face Matching: ~1-5ms per comparison
- Total Recognition: ~300-600ms per image

### Accuracy
- Face Detection: ~99% (frontal faces)
- Face Recognition: 99.38% (LFW benchmark)
- False Positive Rate: <1%

### Resource Usage
- Memory: ~200-400MB per service
- CPU: 1-2 cores during processing
- Disk: Minimal (only JSON files)

## Troubleshooting

### Service won't start
```bash
# Check logs
docker logs face-recognition-service

# Common issues:
# - Missing dependencies (rebuild image)
# - Port conflict (change port mapping)
# - Permission issues (check volumes)
```

### Face not detected
- Ensure good lighting
- Face should be frontal and clear
- Minimum face size: ~80x80 pixels
- Try different images

### Low accuracy
- Increase training samples (5-10 images)
- Use diverse angles and lighting
- Adjust RECOGNITION_TOLERANCE
- Consider CNN model for better accuracy

### Slow performance
- Use HOG model (faster, CPU)
- Reduce image size before sending
- Enable GPU support for CNN model
- Scale horizontally (multiple instances)

## GPU Support (Optional)

To use GPU acceleration with CNN model:

1. Install CUDA-enabled dlib:
```bash
pip uninstall dlib
pip install dlib-gpu
```

2. Change MODEL to 'cnn':
```python
MODEL = 'cnn'
```

3. Update Dockerfile to use NVIDIA runtime

## Dependencies

### Python Packages
```
Flask==3.0.0
flask-cors==4.0.0
face-recognition==1.3.0
opencv-python-headless==4.8.1.78
numpy==1.24.3
Pillow==10.1.0
requests==2.31.0
```

### System Libraries (Debian/Ubuntu)
```
build-essential
cmake
libopencv-dev
libboost-all-dev
libgtk-3-dev
libavcodec-dev
libavformat-dev
libswscale-dev
```

## Security

### Recommendations
1. Use environment variables for sensitive data
2. Enable HTTPS in production
3. Implement rate limiting
4. Validate image uploads (size, type)
5. Sanitize file names
6. Use authentication tokens

### Example with API Key
```python
@app.before_request
def check_api_key():
    api_key = request.headers.get('X-API-Key')
    if api_key != os.getenv('API_KEY'):
        return jsonify({'error': 'Unauthorized'}), 401
```

## License
MIT

## Credits
- [face_recognition](https://github.com/ageitgey/face_recognition) by Adam Geitgey
- [dlib](http://dlib.net/) by Davis King
- [OpenCV](https://opencv.org/)
