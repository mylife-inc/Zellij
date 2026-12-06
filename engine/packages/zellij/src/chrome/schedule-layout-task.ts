/**
 * Prefer a rendering frame, but keep navigation work live if frames pause while
 * the event loop still runs. One bounded timer per pending task; no idle polling.
 * Neither route can recover a blocked main thread or force a native repaint.
 */
export function scheduleLayoutTask(callback: () => void): () => void {
  let settled = false;
  const cancel = () => {
    settled = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
  const run = () => {
    if (settled) return;
    cancel();
    callback();
  };
  const frame = requestAnimationFrame(run);
  const timer = window.setTimeout(run, 100);
  return cancel;
}
