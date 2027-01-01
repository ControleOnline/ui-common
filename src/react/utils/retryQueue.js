// Serial job queue. A failing job used to be retried every 10 ms forever, which kept the JS thread
// busy until the app was restarted (ui-ppc#196). Now: exponential backoff (1 s, 2 s ... 60 s), dropped
// after MAX_ATTEMPTS, and no retry while the app is in the background or offline.
const RETRY_BASE_MS = 1000;
const RETRY_MAX_MS = 60 * 1000;
const MAX_ATTEMPTS = 10;

const retryDelayMs = attempt => Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(attempt - 1, 0));

const isOfflineError = error => /network request failed|failed to fetch|network error/i.test(String(error?.message || error));

class Queue {
  constructor({waitUntilActive = () => null, onDrop = () => {}} = {}) {
    this.queue = [];
    this.isProcessing = false;
    this.timeout = [];
    this.onFinish = null;
    this.attempts = 0;
    // Returns null when the app can work now, or a promise resolved when it can again.
    this.waitUntilActive = waitUntilActive;
    this.onDrop = onDrop;
  }

  addToQueue(func) {
    this.queue.push(func);
  }

  executeQueue(func, callback) {
    this.addToQueue(func);
    this.initQueue(callback);
  }

  execute(func, id, wait = 10) {
    const debounced = function (...args) {
      clearTimeout(this.timeout[id]);
      this.timeout[id] = setTimeout(() => {
        this.addToQueue(() => func(...args));
      }, wait);
    };

    debounced.cancel = id => {
      clearTimeout(this.timeout[id]);
    };
    return debounced;
  }

  finalize = () => {
    if (this.onFinish && typeof this.onFinish == 'function') this.onFinish();
    this.isProcessing = false;
    this.onFinish = null;
  };

  processQueue() {
    if (this.queue.length === 0) return this.finalize();
    this.isProcessing = true;

    const resumed = this.waitUntilActive();
    if (resumed) return resumed.then(() => this.processQueue());

    let result;
    try {
      result = Promise.resolve(this.queue[0]());
    } catch (error) {
      result = Promise.reject(error);
    }

    return result.then(
      () => {
        this.attempts = 0;
        this.queue.shift();
        return this.processQueue();
      },
      error => this.retry(error),
    );
  }

  retry(error) {
    // Offline is not the job's fault: it waits at the longest interval without being dropped.
    const offline = isOfflineError(error);
    if (!offline) this.attempts += 1;

    if (this.attempts >= MAX_ATTEMPTS) {
      const attempts = this.attempts;
      this.attempts = 0;
      this.queue.shift();
      this.onDrop(error, attempts);
      return this.processQueue();
    }

    setTimeout(() => this.processQueue(), offline ? RETRY_MAX_MS : retryDelayMs(this.attempts));
    return undefined;
  }

  initQueue(callback) {
    if (typeof callback == 'function') this.onFinish = callback;
    if (this.isProcessing === true) return;
    this.processQueue();
  }
}

module.exports = {MAX_ATTEMPTS, RETRY_BASE_MS, RETRY_MAX_MS, Queue, retryDelayMs};
