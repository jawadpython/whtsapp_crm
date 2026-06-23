export class OperationTimeoutError extends Error {
  constructor(label, timeoutMs) {
    super(`${label} timed out after ${timeoutMs}ms`);
    this.name = 'OperationTimeoutError';
    this.timeoutMs = timeoutMs;
    this.label = label;
  }
}

export const withTimeout = (promise, timeoutMs, label = 'Operation') => {
  if (!timeoutMs || timeoutMs <= 0) {
    return promise;
  }

  let timer;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new OperationTimeoutError(label, timeoutMs));
    }, timeoutMs);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
};

export const throwIfAborted = (signal) => {
  if (signal?.aborted) {
    throw new Error(signal.reason ?? 'Operation aborted');
  }
};
