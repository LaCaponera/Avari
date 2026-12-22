// Outbox sync. Actions taken without connection are stored (encrypted) and
// replayed in order when the phone is back online.
//
//   network error  → stop; try again on the next reconnect (keep the action)
//   server 5xx     → stop; keep the action
//   401            → the session expired: stop and KEEP the action; it is
//                    sent after the owner logs in again with the same account
//   server 4xx     → the action no longer makes sense (e.g. the order was
//                    already cancelled from the web): drop it and report it
//   success        → drop it
//
// Replays are safe: state changes are idempotent on the server or return a
// 4xx, and new garments carry a clientRequestId so a retried upload never
// creates a duplicate.
//
// The pending list is read again after every action, so garments queued while
// the flush is running (the owner keeps publishing) go out in the same flush.
// onStart(action | null) tells the app which action is being sent right now.
export function createSync({ storage, execute, isNetworkError, onStart = () => {} }) {
  let running = null;

  async function next(tried) {
    return (await storage.pending()).find((a) => !tried.has(a.id)) || null;
  }

  async function flushOnce() {
    const report = { sent: 0, rejected: [], stoppedBy: null };
    const tried = new Set(); // never loop on an action whose removal failed
    for (let action = await next(tried); action; action = await next(tried)) {
      tried.add(action.id);
      onStart(action);
      try {
        await execute(action);
        await storage.done(action.id);
        report.sent += 1;
      } catch (err) {
        if (isNetworkError(err)) {
          report.stoppedBy = 'offline';
          report.error = { action: action.label, reason: err.reason || 'unreachable', message: err.message, detail: err.detail || null };
          break;
        }
        if (err?.status === 401) {
          report.stoppedBy = 'auth';
          report.error = { action: action.label, status: 401, message: err.message };
          break;
        }
        if (err?.status >= 400 && err?.status < 500) {
          await storage.done(action.id);
          report.rejected.push({ action, message: err.message });
          continue;
        }
        report.stoppedBy = 'server';
        report.error = { action: action.label, status: err?.status ?? null, message: err?.message || String(err) };
        break;
      }
    }
    onStart(null);
    report.left = (await storage.pending()).length;
    return report;
  }

  return {
    // One flush at a time: a reconnect event and a pull-to-refresh can both
    // ask for a sync; the second one waits for the first.
    flush() {
      if (!running) running = flushOnce().finally(() => (running = null));
      return running;
    },
  };
}
