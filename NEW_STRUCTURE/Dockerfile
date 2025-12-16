# Multi-stage build with canvas and TensorFlow.js Node
FROM node:18-bullseye-slim

# Install build dependencies for canvas and runtime dependencies
RUN apt-get update && apt-get install -y \
    curl \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

WORKDIR /app

# Copy package files
COPY server/package*.json ./

# Install dependencies and rebuild native modules
RUN npm install --production && \
    npm rebuild canvas --build-from-source && \
    npm cache clean --force

# Copy models download script and download models
COPY server/scripts/download-models.js ./scripts/
RUN node scripts/download-models.js || echo "Models will be downloaded at runtime"

# Copy application code
COPY server/ ./

# Create face_data directory with proper permissions
RUN mkdir -p face_data && \
    chown -R node:node /app

# Switch to non-root user
USER node

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:3000/api/status || exit 1

# Start application
CMD ["node", "src/server.js"]
