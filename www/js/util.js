// Small helpers shared by every screen.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export function uid() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Date.now().toString(36) + [...a].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
}

// ---- dates (always local time; date-only strings are YYYY-MM-DD) ----
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseDate(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}
export function addDays(s, n) {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
export function daysBetween(a, b) {
  // whole days from a to b (date strings)
  const A = parseDate(a), B = parseDate(b);
  return Math.round((B - A) / 86400000);
}
export function fmtDate(s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
  const d = parseDate(s);
  return d ? d.toLocaleDateString(undefined, opts) : '';
}
export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function fmtClock(ms) {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function ago(ms) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} min ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}
export function dur(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function localDateTimeValue(ms = Date.now()) {
  const d = new Date(ms);
  return `${todayStr(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---- local, device-only preferences (never synced) ----
const PREFS_KEY = 'bf.prefs';
export function getPrefs() {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; }
}
export function setPrefs(patch) {
  const p = { ...getPrefs(), ...patch };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {}
  return p;
}
export function deviceId() {
  let p = getPrefs();
  if (!p.deviceId) p = setPrefs({ deviceId: uid() });
  return p.deviceId;
}

// ---- UI bits ----
export function toast(msg, ms = 2600) {
  let t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

// Simple modal sheet. Returns the sheet element; content is an HTML string the caller escaped.
export function sheet(html, { onClose } = {}) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-x" aria-label="Close">×</button>${html}</div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('.sheet-x')) closeSheet(); });
  wrap._onClose = onClose;
  requestAnimationFrame(() => wrap.classList.add('open'));
  return wrap.querySelector('.sheet');
}
export function closeSheet() {
  const w = $('.sheet-wrap');
  if (!w) return;
  w._onClose?.();
  w.remove();
}

// In-page confirm (window.confirm is unreliable in installed apps).
export function ask(question, yes = 'Yes', no = 'Cancel') {
  return new Promise((res) => {
    const s = sheet(`<h3>${esc(question)}</h3><div class="row gap end"><button class="btn ghost" data-a="0">${esc(no)}</button><button class="btn danger" data-a="1">${esc(yes)}</button></div>`, { onClose: () => res(false) });
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const v = b.dataset.a === '1';
      s.closest('.sheet-wrap')._onClose = null;
      closeSheet();
      res(v);
    });
  });
}

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isNative = () => !!(window.CapBridge?.Capacitor ?? window.Capacitor)?.isNativePlatform?.();

// Save/share a generated file: Web Share (AirDrop / Nearby Share) → Capacitor plugins → download.
export async function shareFile(filename, text, mime = 'application/json') {
  const file = new File([text], filename, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const B = window.CapBridge;
  if (isNative() && B) {
    try {
      const r = await B.Filesystem.writeFile({ path: filename, data: text, directory: B.Directory.Cache, encoding: B.Encoding.UTF8 });
      await B.Share.share({ title: filename, files: [r.uri], dialogTitle: 'Send or save' });
      return true;
    } catch (e) {
      if (/cancel/i.test(String(e?.message))) return false;
      console.warn(e);
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return true;
}

export function openExternal(url) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
