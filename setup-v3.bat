@echo off
echo ================================
echo ESP32 Face Recognition Server
echo Multi-Threading Setup v3.0
echo ================================
echo.

echo [1/3] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo Error installing dependencies!
    pause
    exit /b 1
)

echo.
echo [2/3] Downloading AI models...
call node scripts/download-models.js
if %errorlevel% neq 0 (
    echo Warning: Models download may have failed
    echo You can download manually later
)

echo.
echo [3/3] Creating directories...
if not exist "face_data" mkdir face_data
if not exist "models" mkdir models

echo.
echo ================================
echo ✓ Setup completed successfully!
echo ================================
echo.
echo To start the server:
echo   npm start
echo.
echo Or with Node directly:
echo   node server_advanced.js
echo.
echo Documentation:
echo   - README_v3_MULTITHREADING.md
echo   - MULTITHREADING_GUIDE.md
echo   - OPTIMIZATION_GUIDE.md
echo.
pause
