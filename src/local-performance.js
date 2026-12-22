// In-memory diagnostics for the isolated Emulator preview only. No payloads,
// identities, customer data, persistent storage or external telemetry.
const host = String(globalThis.location?.hostname || '').toLowerCase();
const enabled = globalThis.__USE_EMULATORS__ === true
  && ['localhost', '127.0.0.1'].includes(host)
  && String(globalThis.__FIREBASE_CONFIG__?.projectId || '').startsWith('demo-');
const records = [];
const limit = 500;

function recordLocalPerformance(entry) {
  if (!enabled || !entry || typeof entry !== 'object') return;
  const item = {
    kind: String(entry.kind || '').slice(0, 32),
    name: String(entry.name || '').slice(0, 80),
    phase: entry.phase ? String(entry.phase).slice(0, 24) : undefined,
    status: entry.status ? String(entry.status).slice(0, 24) : undefined,
    errorCode: entry.errorCode ? String(entry.errorCode).slice(0, 48) : undefined,
    durationMs: Number.isFinite(entry.durationMs) ? Math.max(0, +entry.durationMs.toFixed(2)) : undefined,
    appCheckMs: Number.isFinite(entry.appCheckMs) ? Math.max(0, +entry.appCheckMs.toFixed(2)) : undefined,
    networkMs: Number.isFinite(entry.networkMs) ? Math.max(0, +entry.networkMs.toFixed(2)) : undefined,
    timestamp: Date.now(),
  };
  records.push(item);
  if (records.length > limit) records.splice(0, records.length - limit);
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return +sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)].toFixed(2);
}

if (enabled && globalThis.window) {
  globalThis.window.__MZ_PERFORMANCE__ = {
    snapshot: () => records.map(item => ({ ...item })),
    clear: () => { records.length = 0; },
    summary: () => {
      const groups = new Map();
      records.forEach(item => {
        const key = `${item.kind}:${item.name}${item.phase ? `:${item.phase}` : ''}`;
        const values = groups.get(key) || [];
        if (Number.isFinite(item.durationMs)) values.push(item.durationMs);
        groups.set(key, values);
      });
      return [...groups].map(([name, values]) => ({
        name, samples: values.length, medianMs: percentile(values, 0.5), p95Ms: percentile(values, 0.95),
      }));
    },
  };
  if (globalThis.PerformanceObserver) {
    try {
      new PerformanceObserver(list => list.getEntries().forEach(entry => recordLocalPerformance({
        kind: 'long-task', name: 'main-thread', durationMs: entry.duration,
      }))).observe({ type: 'longtask', buffered: true });
    } catch { /* Long Task API is optional in the local browser. */ }
  }
}

export { enabled as localPerformanceEnabled, recordLocalPerformance };
