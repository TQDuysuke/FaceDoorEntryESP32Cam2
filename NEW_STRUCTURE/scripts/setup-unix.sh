#!/bin/bash
# ============================================
# ESP32-CAM Face Recognition - Unix Setup
# ============================================

set -e  # Exit on error

echo "===================================="
echo "ESP32-CAM Face Recognition System"
echo "Unix/Linux/Mac Setup Script"
echo "===================================="
echo ""

# Check Node.js
echo "[1/4] Checking Node.js..."
if ! command -v node &> /dev/null; then
    echo "✗ Node.js is not installed!"
    echo "Please install Node.js from https://nodejs.org/"
    echo "Recommended: Node.js 18 LTS or higher"
    exit 1
fi
echo "✓ Node.js found"
node --version
echo ""

# Navigate to server directory
cd server

# Install dependencies
echo "[2/4] Installing dependencies..."
npm install
echo "✓ Dependencies installed"
echo ""

# Download AI models
echo "[3/4] Downloading AI models..."
node scripts/download-models.js
echo "✓ Models downloaded"
echo ""

# Create face_data directory
echo "[4/4] Creating directories..."
mkdir -p face_data
echo "✓ face_data directory created"
echo ""

# Create .env file if it doesn't exist
cd ..
if [ ! -f ".env" ]; then
    echo "Creating .env file..."
    cp .env.example .env
    echo "✓ .env file created"
    echo ""
    echo "⚠ IMPORTANT: Edit .env file and set your configuration!"
    echo "Especially ESP32_IP - the IP address of your ESP32-CAM"
    echo ""
else
    echo "✓ .env file already exists"
    echo ""
fi

echo "===================================="
echo "✓ Setup completed successfully!"
echo "===================================="
echo ""
echo "Next steps:"
echo "1. Edit .env file and set ESP32_IP"
echo "2. Flash firmware to ESP32-CAM (see docs/ESP32_SETUP.md)"
echo "3. Run server: cd server && npm start"
echo "4. Or with Docker: docker-compose up -d"
echo ""
echo "Web UI: http://localhost:3000"
echo "Stream: http://localhost:3000/stream"
echo ""
