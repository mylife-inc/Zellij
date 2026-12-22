import { setTimeout as delay } from 'node:timers/promises';

// A watch process has no single-build deadline. Each build gets its own
// budget. Observe exits immediately, including while a download is in flight.
export async function withPreview(run, exercise) {
  const stopped = run.done.then(
    ({ code, signal }) => new Error(`preview exited (${signal ?? code})`),
    error => error,
  );
  async function phase(name, action, budget = 90_000) {
    const start = performance.now();
    const controller = new AbortController();
    let timer;
    try {
      return await Promise.race([
        stopped.then(error => { throw error; }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`deadline ${budget} ms`)), budget);
        }),
        action(controller.signal),
      ]);
    } catch (cause) {
      const elapsed = Math.round(performance.now() - start);
      throw new Error(`${name} after ${elapsed} ms: ${cause.message}\n${run.output()}`, { cause });
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }
  try {
    return await exercise(phase);
  } finally {
    const force = setTimeout(() => run.child.kill('SIGKILL'), 5_000);
    try {
      run.child.kill();
      await stopped;
    } finally { clearTimeout(force); }
  }
}

export async function waitForValue(signal, check) {
  for (;;) {
    signal.throwIfAborted();
    const value = await check();
    if (value) return value;
    await delay(50, undefined, { signal });
  }
}
