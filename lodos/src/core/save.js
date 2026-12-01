// localStorage wrapper. Storage can be missing or throw (private mode, sandboxed frames):
// every access is guarded and the game works fully in-memory without it.
export class Save {
  constructor(key) {
    this.key = key;
    this.data = {};
    this.available = false;
    let raw = null;
    try {
      raw = window.localStorage.getItem(key);
      this.available = true;
    } catch (err) { this.available = false; return; }      // no storage at all: in-memory only
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') this.data = parsed;
    } catch (err) {
      // a damaged save (truncated write, quota) must not switch saving off for good: keep a copy, start clean
      try { window.localStorage.setItem(key + '.bad', raw); } catch (e) { /* no room for the copy */ }
      this.data = {};
    }
  }
  get(k, def) { const v = this.data[k]; return v === undefined ? def : v; }
  set(k, v) { this.data[k] = v; this.flush(); }
  remove(k) { delete this.data[k]; this.flush(); }
  clear() { this.data = {}; this.flush(); }
  flush() {
    if (!this.available) return false;
    try { window.localStorage.setItem(this.key, JSON.stringify(this.data)); return true; } catch (err) { return false; }
  }
}
