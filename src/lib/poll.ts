type VisibilityDoc = Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;

/**
 * Runs `task` now and every `intervalMs` while the page is visible. Stops when the tab is
 * hidden; runs straight away and restarts when it is visible again. Returns a cleanup.
 */
export function pollWhileVisible(task: () => void, intervalMs: number, doc: VisibilityDoc = document): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };
  const start = () => {
    if (timer !== undefined) return;
    task();
    timer = setInterval(task, intervalMs);
  };
  const onVisibility = () => (doc.hidden ? stop() : start());

  onVisibility();
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
    stop();
    doc.removeEventListener("visibilitychange", onVisibility);
  };
}
