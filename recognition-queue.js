// recognition-queue.js - Queue manager cho recognition tasks
const { Worker } = require('worker_threads');
const EventEmitter = require('events');
const path = require('path');

class RecognitionQueue extends EventEmitter {
  constructor(workerCount = 2) {
    super();
    this.workers = [];
    this.workerCount = workerCount;
    this.queue = [];
    this.processing = 0;
    this.messageId = 0;
    this.pendingTasks = new Map();
    this.isInitialized = false;
    
    // Statistics
    this.stats = {
      totalProcessed: 0,
      totalFailed: 0,
      averageTime: 0,
      queueSize: 0
    };
  }

  // Khởi tạo worker pool
  async initialize() {
    console.log(`[Queue] Initializing ${this.workerCount} worker threads...`);
    
    for (let i = 0; i < this.workerCount; i++) {
      const worker = new Worker(path.join(__dirname, 'recognition-worker.js'));
      
      worker.on('message', (msg) => this.handleWorkerMessage(i, msg));
      worker.on('error', (error) => {
        console.error(`[Queue] Worker ${i} error:`, error);
      });
      worker.on('exit', (code) => {
        if (code !== 0) {
          console.error(`[Queue] Worker ${i} exited with code ${code}`);
          // Restart worker
          this.restartWorker(i);
        }
      });

      this.workers.push({
        worker,
        busy: false,
        index: i
      });

      // Load models trong worker
      await this.sendToWorker(i, { type: 'loadModels' });
    }

    this.isInitialized = true;
    console.log(`[Queue] ✓ ${this.workerCount} workers initialized`);
  }

  // Restart worker
  restartWorker(index) {
    console.log(`[Queue] Restarting worker ${index}...`);
    
    if (this.workers[index]) {
      this.workers[index].worker.terminate();
    }

    const worker = new Worker(path.join(__dirname, 'recognition-worker.js'));
    
    worker.on('message', (msg) => this.handleWorkerMessage(index, msg));
    worker.on('error', (error) => {
      console.error(`[Queue] Worker ${index} error:`, error);
    });
    worker.on('exit', (code) => {
      if (code !== 0) {
        console.error(`[Queue] Worker ${index} exited with code ${code}`);
      }
    });

    this.workers[index] = {
      worker,
      busy: false,
      index
    };

    // Reload models
    this.sendToWorker(index, { type: 'loadModels' });
  }

  // Gửi message đến worker
  sendToWorker(workerIndex, message) {
    return new Promise((resolve, reject) => {
      const id = this.messageId++;
      this.pendingTasks.set(id, { resolve, reject, startTime: Date.now() });
      
      this.workers[workerIndex].worker.postMessage({ ...message, id });
      
      // Timeout sau 30s
      setTimeout(() => {
        if (this.pendingTasks.has(id)) {
          this.pendingTasks.delete(id);
          reject(new Error('Worker timeout'));
        }
      }, 30000);
    });
  }

  // Xử lý message từ worker
  handleWorkerMessage(workerIndex, msg) {
    const { id, type, result, descriptors, success, error } = msg;
    const task = this.pendingTasks.get(id);

    if (!task) return;

    this.pendingTasks.delete(id);
    
    const elapsedTime = Date.now() - task.startTime;
    
    // Update statistics
    this.stats.averageTime = (this.stats.averageTime * this.stats.totalProcessed + elapsedTime) 
      / (this.stats.totalProcessed + 1);

    if (error) {
      this.stats.totalFailed++;
      task.reject(new Error(error));
    } else {
      this.stats.totalProcessed++;
      
      switch (type) {
        case 'modelLoaded':
          task.resolve(success);
          break;
        case 'descriptorsLoaded':
          task.resolve(true);
          break;
        case 'recognitionResult':
          task.resolve(result);
          break;
        case 'learnResult':
          task.resolve(descriptors);
          break;
        default:
          task.resolve({ type, result, descriptors });
      }
    }

    // Worker sẵn sàng, xử lý task tiếp theo
    this.workers[workerIndex].busy = false;
    this.processing--;
    this.processQueue();
  }

  // Lấy worker rảnh
  getAvailableWorker() {
    return this.workers.find(w => !w.busy);
  }

  // Thêm task vào queue
  addTask(task) {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.stats.queueSize = this.queue.length;
      this.processQueue();
    });
  }

  // Xử lý queue
  async processQueue() {
    if (this.queue.length === 0) return;

    const availableWorker = this.getAvailableWorker();
    if (!availableWorker) return;

    const { task, resolve, reject } = this.queue.shift();
    this.stats.queueSize = this.queue.length;
    
    availableWorker.busy = true;
    this.processing++;

    try {
      const result = await this.sendToWorker(availableWorker.index, task);
      resolve(result);
    } catch (error) {
      reject(error);
    }
  }

  // Load face descriptors vào tất cả workers
  async loadDescriptors(descriptors) {
    const promises = this.workers.map((w, i) => 
      this.sendToWorker(i, { 
        type: 'loadDescriptors', 
        data: { descriptors } 
      })
    );
    await Promise.all(promises);
    console.log('[Queue] Descriptors loaded to all workers');
  }

  // Nhận diện face (async, không block)
  async recognize(imageBuffer, options = {}) {
    if (!this.isInitialized) {
      throw new Error('Queue not initialized');
    }

    return this.addTask({
      type: 'recognize',
      data: {
        imageBuffer: Array.from(imageBuffer),
        options
      }
    });
  }

  // Learn face (async)
  async learn(imageBuffers) {
    if (!this.isInitialized) {
      throw new Error('Queue not initialized');
    }

    return this.addTask({
      type: 'learn',
      data: {
        imageBuffers: imageBuffers.map(buf => Array.from(buf))
      }
    });
  }

  // Lấy statistics
  getStats() {
    return {
      ...this.stats,
      workers: this.workers.length,
      busyWorkers: this.workers.filter(w => w.busy).length,
      processing: this.processing
    };
  }

  // Cleanup
  async terminate() {
    console.log('[Queue] Terminating all workers...');
    await Promise.all(this.workers.map(w => w.worker.terminate()));
    this.workers = [];
    this.queue = [];
    this.isInitialized = false;
  }
}

module.exports = RecognitionQueue;
