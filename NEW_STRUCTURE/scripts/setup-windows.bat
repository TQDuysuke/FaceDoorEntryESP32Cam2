@echo off
REM ============================================
REM ESP32-CAM Face Recognition - Windows Setup
REM ============================================

echo ====================================
echo ESP32-CAM Face Recognition System
echo Windows Setup Script
echo ====================================
echo.

REM Check Node.js
echo [1/4] Checking Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo X Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    echo Recommended: Node.js 18 LTS or higher
    pause
    exit /b 1
)
echo + Node.js found
node --version
echo.

REM Navigate to server directory
cd server

REM Install dependencies
echo [2/4] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo X npm install failed!
    pause
    exit /b 1
)
echo + Dependencies installed
echo.

REM Download AI models
echo [3/4] Downloading AI models...
node scripts\download-models.js
if %errorlevel% neq 0 (
    echo X Model download failed!
    pause
    exit /b 1
)
echo + Models downloaded
echo.

REM Create face_data directory
echo [4/4] Creating directories...
if not exist "face_data" mkdir face_data
echo + face_data directory created
echo.

REM Create .env file if it doesn't exist
cd..
if not exist ".env" (
    echo Creating .env file...
    copy .env.example .env
    echo + .env file created
    echo.
    echo IMPORTANT: Edit .env file and set your configuration!
    echo Especially ESP32_IP - the IP address of your ESP32-CAM
    echo.
) else (
    echo + .env file already exists
    echo.
)

echo ====================================
echo + Setup completed successfully!
echo ====================================
echo.
echo Next steps:
echo 1. Edit .env file and set ESP32_IP
echo 2. Flash firmware to ESP32-CAM (see docs/ESP32_SETUP.md)
echo 3. Run server: npm start  (in server directory)
echo 4. Or with Docker: docker-compose up -d
echo.
echo Web UI: http://localhost:3000
echo Stream: http://localhost:3000/stream
echo.

pause
