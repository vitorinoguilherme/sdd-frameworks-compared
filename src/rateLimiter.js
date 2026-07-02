const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const store = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = (store.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS) return false;
  timestamps.push(now);
  store.set(ip, timestamps);
  return true;
}

function resetRateLimit() {
  store.clear();
}

module.exports = { checkRateLimit, resetRateLimit };
