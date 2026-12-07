/**
 * NAFAS | نَفَس — Priority & FIFO Background Task Queue (Scalability Pillar 4)
 *
 * Isolates heavy client-side work (Canvas image compression, high-res 2000x1414
 * certificate PNG rendering, background cache refreshes) so UI interactions stay
 * responsive, retries transient failures with exponential backoff, and isolates
 * individual task errors so the queue continues draining cleanly.
 */

export interface BackgroundTaskOptions {
  id?: string;
  priority?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  onProgress?: (progress: number, stage?: string) => void;
}

export interface BackgroundQueueStats {
  pending: number;
  active: number;
  completed: number;
  failed: number;
}

interface QueuedTask<T> {
  id: string;
  priority: number;
  seq: number;
  maxRetries: number;
  baseDelayMs: number;
  onProgress?: (progress: number, stage?: string) => void;
  taskFn: (reportProgress: (pct: number, stage?: string) => void) => Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

const pendingQueue: QueuedTask<any>[] = [];
let sequenceCounter = 0;
let activeCount = 0;
let completedCount = 0;
let failedCount = 0;
let pumping = false;

const MAX_CONCURRENCY = 1;

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function insertSorted(task: QueuedTask<any>) {
  // Higher priority runs first; equal priorities execute strictly FIFO by seq
  let insertIdx = pendingQueue.length;
  for (let i = 0; i < pendingQueue.length; i++) {
    const existing = pendingQueue[i];
    if (task.priority > existing.priority) {
      insertIdx = i;
      break;
    }
    if (task.priority === existing.priority && task.seq < existing.seq) {
      insertIdx = i;
      break;
    }
  }
  pendingQueue.splice(insertIdx, 0, task);
}

async function runSingleTask<T>(task: QueuedTask<T>): Promise<void> {
  activeCount += 1;
  try {
    let attempt = 0;
    while (true) {
      try {
        task.onProgress?.(0, 'queued');
        const result = await task.taskFn((pct, stage) => {
          const clamped = Math.max(0, Math.min(100, Math.round(pct)));
          task.onProgress?.(clamped, stage);
        });
        task.onProgress?.(100, 'done');
        completedCount += 1;
        task.resolve(result);
        return;
      } catch (err) {
        if (attempt >= task.maxRetries) {
          failedCount += 1;
          task.reject(err);
          return;
        }
        const delay = task.baseDelayMs * Math.pow(2, attempt);
        attempt += 1;
        await sleepMs(delay);
      }
    }
  } finally {
    activeCount -= 1;
  }
}

async function pumpQueue(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    while (pendingQueue.length > 0 && activeCount < MAX_CONCURRENCY) {
      const next = pendingQueue.shift();
      if (!next) break;
      await runSingleTask(next);
      if (pendingQueue.length > 0) {
        await yieldFrame();
      }
    }
  } finally {
    pumping = false;
    if (pendingQueue.length > 0 && activeCount < MAX_CONCURRENCY) {
      void pumpQueue();
    }
  }
}

export function enqueueBackgroundTask<T>(
  taskFn: (reportProgress: (pct: number, stage?: string) => void) => Promise<T>,
  options: BackgroundTaskOptions = {}
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    sequenceCounter += 1;
    const task: QueuedTask<T> = {
      id: options.id || `task-${sequenceCounter}`,
      priority: typeof options.priority === 'number' && Number.isFinite(options.priority) ? options.priority : 0,
      seq: sequenceCounter,
      maxRetries: Math.max(0, Math.min(4, options.maxRetries ?? 1)),
      baseDelayMs: Math.max(0, options.baseDelayMs ?? 120),
      onProgress: options.onProgress,
      taskFn,
      resolve,
      reject,
    };
    insertSorted(task);
    void pumpQueue();
  });
}

export function getBackgroundQueueStats(): BackgroundQueueStats {
  return {
    pending: pendingQueue.length,
    active: activeCount,
    completed: completedCount,
    failed: failedCount,
  };
}
