// ESP32-CAM Face Recognition - Web UI JavaScript

// State
let faces = [];
let recognitionLog = [];
let isLearning = false;
let lastRecognitionTime = 0;
let recognitionPolling = null;

// Audio for notifications
const successSound = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZSA==');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    console.log('ESP32-CAM Face Recognition UI v5.0.0');
    
    // Load initial data
    refreshStatus();
    loadFaces();
    
    // Auto-refresh every 2 seconds
    setInterval(refreshStatus, 2000);
    
    // Start recognition polling
    startRecognitionPolling();
    
    // Setup stream error handling
    const streamImg = document.getElementById('stream');
    streamImg.onerror = () => {
        document.getElementById('esp32Status').textContent = 'Disconnected ✗';
        document.getElementById('esp32Status').className = 'value error';
    };
    streamImg.onload = () => {
        document.getElementById('esp32Status').textContent = 'Connected ✓';
        document.getElementById('esp32Status').className = 'value success';
    };
});

/**
 * Start polling for recognition results
 */
function startRecognitionPolling() {
    recognitionPolling = setInterval(async () => {
        try {
            const response = await fetch('/api/recognize/latest');
            if (response.ok) {
                const data = await response.json();
                if (data.timestamp > lastRecognitionTime) {
                    lastRecognitionTime = data.timestamp;
                    handleRecognitionResult(data);
                }
            }
        } catch (error) {
            console.error('Recognition polling error:', error);
        }
    }, 1000); // Poll every second
}

/**
 * Handle recognition result
 */
async function handleRecognitionResult(result) {
    if (!result || !result.faces || result.faces.length === 0) return;
    
    const face = result.faces[0]; // Get first detected face
    const timestamp = new Date();
    
    // Add to log
    addRecognitionToLog({
        name: face.name,
        confidence: face.confidence,
        timestamp: timestamp,
        isKnown: face.name !== 'Unknown'
    });
    
    // Auto unlock if enabled and face is known
    const autoUnlock = document.getElementById('autoUnlock')?.checked;
    if (autoUnlock && face.name !== 'Unknown' && face.confidence > 0.7) {
        await unlockDoor(face.name);
    }
    
    // Play sound if enabled
    const playSound = document.getElementById('playSound')?.checked;
    if (playSound && face.name !== 'Unknown') {
        playNotificationSound();
    }
    
    // Show notification
    showNotification(
        face.name !== 'Unknown' ? `Welcome ${face.name}!` : 'Unknown person detected',
        face.name !== 'Unknown' ? 'success' : 'warning'
    );
}

/**
 * Refresh system status
 */
async function refreshStatus() {
    try {
        const response = await fetch('/api/status');
        const data = await response.json();
        
        // Update status indicators
        document.getElementById('serverStatus').textContent = 'Running ✓';
        document.getElementById('serverStatus').className = 'value success';
        
        document.getElementById('fps').textContent = data.stream.fps.toFixed(1);
        
        // Update face count from API
        const facesResponse = await fetch('/api/faces');
        const facesData = await facesResponse.json();
        document.getElementById('faceCount').textContent = facesData.length || 0;
    } catch (error) {
        console.error('Failed to fetch status:', error);
        document.getElementById('serverStatus').textContent = 'Error ✗';
        document.getElementById('serverStatus').className = 'value error';
    }
}

/**
 * Load trained faces list
 */
async function loadFaces() {
    try {
        const response = await fetch('/api/faces');
        faces = await response.json();
        
        const facesList = document.getElementById('facesList');
        
        if (faces.length === 0) {
            facesList.innerHTML = `
                <div class="empty-state" style="grid-column: 1/-1;">
                    <span class="material-icons empty-icon">face_retouching_off</span>
                    <p>No trained faces yet</p>
                </div>
            `;
            return;
        }
        
        facesList.innerHTML = faces.map(face => `
            <div class="face-card">
                <span class="material-icons" style="font-size: 48px; color: var(--primary-color); margin-bottom: 8px;">account_circle</span>
                <div class="face-name">${face.name}</div>
                <div class="face-info">${face.samples} sample(s)</div>
                <button class="btn btn-small btn-danger" onclick="deleteFace('${face.name}')">
                    <span class="material-icons" style="font-size: 16px;">delete</span>
                    <span>Delete</span>
                </button>
            </div>
        `).join('');
    } catch (error) {
        console.error('Failed to load faces:', error);
    }
}

/**
 * Learn from current frame (capture from video stream)
 */
async function learnFromCurrentFrame() {
    const name = document.getElementById('faceName').value.trim();
    const samples = parseInt(document.getElementById('sampleCount').value);
    
    if (!name) {
        alert('Please enter a name');
        return;
    }

    if (samples < 3 || samples > 10) {
        alert('Number of samples must be between 3-10');
        return;
    }

    if (isLearning) return;
    isLearning = true;

    const progressBar = document.getElementById('learnProgress');
    const progressFill = document.getElementById('progressFill');
    const btn = document.getElementById('learnFromFrameBtn');
    
    progressBar.style.display = 'block';
    btn.disabled = true;
    btn.textContent = '⏳ Capturing...';

    try {
        showNotification(`Starting to learn face: ${name} (${samples} samples from video stream)`, 'info');
        
        const images = [];
        const streamImg = document.getElementById('stream');
        
        // Capture multiple samples from video stream
        for (let i = 0; i < samples; i++) {
            const progress = ((i + 1) / samples * 100).toFixed(0);
            progressFill.style.width = progress + '%';
            progressFill.textContent = `${i + 1}/${samples}`;
            
            showNotification(`Capturing sample ${i + 1}/${samples}...`, 'info');
            
            // Capture current frame from video stream
            const canvas = document.createElement('canvas');
            canvas.width = streamImg.naturalWidth || streamImg.width;
            canvas.height = streamImg.naturalHeight || streamImg.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(streamImg, 0, 0, canvas.width, canvas.height);
            
            // Convert canvas to blob
            const blob = await new Promise(resolve => {
                canvas.toBlob(resolve, 'image/jpeg', 0.95);
            });
            
            images.push(blob);
            
            // Delay between captures to get different angles
            if (i < samples - 1) {
                await new Promise(resolve => setTimeout(resolve, 800));
            }
        }
        
        showNotification(`Captured ${samples} samples, processing with AI...`, 'info');
        
        // Send all images to server for learning
        const formData = new FormData();
        formData.append('name', name);
        
        images.forEach((blob, index) => {
            formData.append('images', blob, `frame_${index}.jpg`);
        });

        const response = await fetch('/api/learn', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();
        
        if (response.ok) {
            showNotification(`✓ Successfully learned face for ${name} (${samples} samples from video stream)`, 'success');
            document.getElementById('faceName').value = '';
            loadFaces();
            refreshStatus();
        } else {
            showNotification(`✗ Error: ${data.error}`, 'error');
            alert(`Error: ${data.error}`);
        }
    } catch (error) {
        showNotification(`✗ Error: ${error.message}`, 'error');
        alert(`Error: ${error.message}`);
        console.error('Learn from frame error:', error);
    } finally {
        isLearning = false;
        progressBar.style.display = 'none';
        progressFill.style.width = '0%';
        btn.disabled = false;
        btn.textContent = '📸 Learn from Current Frame';
    }
}

/**
 * Learn new face
 */
async function learnFace() {
    const name = document.getElementById('faceName').value.trim();
    const files = document.getElementById('faceImages').files;
    
    if (!name) {
        alert('Please enter a name');
        return;
    }
    
    if (files.length === 0) {
        alert('Please select at least one image');
        return;
    }
    
    if (files.length < 3) {
        alert('Recommended: 3-10 images for better accuracy');
    }
    
    const formData = new FormData();
    formData.append('name', name);
    
    for (let i = 0; i < files.length; i++) {
        formData.append('images', files[i]);
    }
    
    try {
        const button = event.target;
        button.disabled = true;
        button.textContent = '⏳ Learning...';
        
        const response = await fetch('/api/learn', {
            method: 'POST',
            body: formData
        });
        
        const result = await response.json();
        
        if (response.ok) {
            alert(`✓ Successfully learned face for ${name} (${result.samples} samples)`);
            document.getElementById('faceName').value = '';
            document.getElementById('faceImages').value = '';
            loadFaces();
            refreshStatus();
        } else {
            alert('✗ Error: ' + result.error);
        }
    } catch (error) {
        console.error('Failed to learn face:', error);
        alert('✗ Failed to learn face. Check console for details.');
    } finally {
        const button = document.querySelector('.learn-section button');
        button.disabled = false;
        button.textContent = '📸 Learn Face';
    }
}

/**
 * Delete face
 */
async function deleteFace(name) {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) {
        return;
    }
    
    try {
        const response = await fetch(`/api/faces/${encodeURIComponent(name)}`, {
            method: 'DELETE'
        });
        
        if (response.ok) {
            alert(`✓ Deleted face: ${name}`);
            loadFaces();
            refreshStatus();
        } else {
            alert('✗ Failed to delete face');
        }
    } catch (error) {
        console.error('Failed to delete face:', error);
        alert('✗ Failed to delete face. Check console for details.');
    }
}

/**
 * Open door
 */
async function openDoor() {
    try {
        const response = await fetch('/api/relay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'open', duration: 3000 })
        });
        
        if (response.ok) {
            showNotification('✓ Door opened for 3 seconds', 'success');
        } else {
            showNotification('✗ Failed to open door', 'error');
        }
    } catch (error) {
        console.error('Failed to open door:', error);
        showNotification('✗ Failed to communicate with ESP32', 'error');
    }
}

/**
 * Close door
 */
async function closeDoor() {
    try {
        const response = await fetch('/api/relay', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'close' })
        });
        
        if (response.ok) {
            showNotification('✓ Door closed', 'success');
        } else {
            showNotification('✗ Failed to close door', 'error');
        }
    } catch (error) {
        console.error('Failed to close door:', error);
        showNotification('✗ Failed to communicate with ESP32', 'error');
    }
}

/**
 * Add recognition result to UI
 */
function addRecognitionResult(recognition) {
    const results = document.getElementById('results');
    
    if (results.querySelector('.empty-state')) {
        results.innerHTML = '';
    }
    
    const timestamp = new Date(recognition.timestamp).toLocaleTimeString();
    const resultItem = document.createElement('div');
    resultItem.className = 'result-item';
    
    const names = recognition.result.results.map(r => r.name).join(', ');
    const confidence = recognition.result.results[0]?.confidence || 'N/A';
    
    resultItem.innerHTML = `
        <span class="time">
            <span class="material-icons" style="font-size: 14px; vertical-align: middle;">access_time</span>
            ${timestamp}
        </span>
        <span class="name">
            <span class="material-icons" style="font-size: 16px; vertical-align: middle;">person</span>
            ${names}
        </span>
        <span class="confidence">${confidence}</span>
    `;
    
    results.insertBefore(resultItem, results.firstChild);
    
    // Keep only last 10 results
    while (results.children.length > 10) {
        results.removeChild(results.lastChild);
    }
}

/**
 * Add recognition to log
 */
function addRecognitionToLog(recognition) {
    recognitionLog.unshift(recognition);
    
    // Keep only last 50 entries
    if (recognitionLog.length > 50) {
        recognitionLog = recognitionLog.slice(0, 50);
    }
    
    updateRecognitionLogUI();
}

/**
 * Update recognition log UI
 */
function updateRecognitionLogUI() {
    const logContainer = document.getElementById('recognitionLog');
    
    if (recognitionLog.length === 0) {
        logContainer.innerHTML = `
            <div class="empty-state">
                <span class="material-icons empty-icon">visibility_off</span>
                <p>Waiting for face detection...</p>
            </div>
        `;
        return;
    }
    
    logContainer.innerHTML = recognitionLog.map(item => `
        <div class="recognition-item ${item.isKnown ? 'success' : 'unknown'}">
            <span class="material-icons recognition-icon ${item.isKnown ? '' : 'unknown'}">
                ${item.isKnown ? 'check_circle' : 'help_outline'}
            </span>
            <div class="recognition-content">
                <div class="recognition-name ${item.isKnown ? '' : 'unknown'}">
                    ${item.name}
                </div>
                <div class="recognition-info">
                    ${item.isKnown ? `
                        <span class="recognition-confidence">
                            <span class="material-icons" style="font-size: 12px;">verified</span>
                            ${(item.confidence * 100).toFixed(1)}%
                        </span>
                    ` : ''}
                    <span class="recognition-time">
                        ${formatTime(item.timestamp)}
                    </span>
                </div>
            </div>
            ${item.doorUnlocked ? `
                <div class="door-status">
                    <span class="material-icons" style="font-size: 18px;">lock_open</span>
                    Door Unlocked
                </div>
            ` : ''}
        </div>
    `).join('');
}

/**
 * Clear recognition log
 */
function clearRecognitionLog() {
    if (confirm('Clear all recognition logs?')) {
        recognitionLog = [];
        updateRecognitionLogUI();
        showNotification('Recognition log cleared', 'success');
    }
}

/**
 * Unlock door for recognized person
 */
async function unlockDoor(personName) {
    try {
        const response = await fetch('/api/door/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                name: personName,
                duration: 5000 
            })
        });
        
        if (response.ok) {
            // Update the latest log entry to show door was unlocked
            if (recognitionLog.length > 0) {
                recognitionLog[0].doorUnlocked = true;
                updateRecognitionLogUI();
            }
            
            showNotification(`🔓 Door unlocked for ${personName}`, 'success');
            return true;
        } else {
            showNotification('Failed to unlock door', 'error');
            return false;
        }
    } catch (error) {
        console.error('Door unlock error:', error);
        showNotification('Failed to communicate with door controller', 'error');
        return false;
    }
}

/**
 * Play notification sound
 */
function playNotificationSound() {
    try {
        successSound.currentTime = 0;
        successSound.play().catch(e => console.log('Could not play sound:', e));
    } catch (error) {
        console.log('Sound playback not supported');
    }
}

/**
 * Format timestamp
 */
function formatTime(date) {
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) {
        return 'Just now';
    } else if (diff < 3600000) {
        const mins = Math.floor(diff / 60000);
        return `${mins} minute${mins > 1 ? 's' : ''} ago`;
    } else {
        return date.toLocaleTimeString();
    }
}

/**
 * Show notification
 */
function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
        notification.remove();
    }, 3000);
}
