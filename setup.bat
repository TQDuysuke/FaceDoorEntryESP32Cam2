@echo off
echo ================================
echo ESP32-CAM Face Recognition Setup
echo ================================
echo.

REM Kiểm tra Docker
docker --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Docker chua duoc cai dat!
    echo Vui long cai Docker Desktop tu: https://www.docker.com/products/docker-desktop
    exit /b 1
)

echo ✓ Docker da duoc cai dat
echo.

REM Tạo file .env nếu chưa có
if not exist .env (
    echo 📝 Tao file .env...
    copy .env.example .env
    echo ⚠️  Vui long cap nhat ESP32_IP trong file .env
)

REM Tạo thư mục cần thiết
echo 📁 Tao thu muc...
if not exist face_data mkdir face_data
if not exist models mkdir models

REM Download models nếu chưa có
if not exist models\ssd_mobilenetv1_model-weights_manifest.json (
    echo 📥 Tai AI models...
    node scripts\download-models.js
)

echo.
echo ✅ Setup hoan tat!
echo.
echo De chay server, dung lenh:
echo   docker-compose up -d
echo.
echo De xem logs:
echo   docker-compose logs -f
echo.
echo De dung:
echo   docker-compose down
echo.
pause
