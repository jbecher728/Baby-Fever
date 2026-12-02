// Children: up to 6 per family. Each child is a record in the "kids" collection:
// { name, dueDate, birthDate, color, order }. The active child is chosen per phone.
import { store } from './store.js';
import { todayStr, daysBetween, addDays, getPrefs, setPrefs } from './util.js';

export const MAX_KIDS = 6;
export const KID_COLORS = ['#e8664a', '#3f86c6', '#e0a21b', '#2f8a5b', '#8a5cc7', '#d14f8a'];
export const FIRST = 'first'; // fixed id for the first child, so two phones upgrading never create two

// Move data from the single-baby version (family/main) into the first child record.
export function ensureKids() {
  if (store.all('kids').length) return;
  const f = store.family();
  if (f.dueDate || f.birthDate || f.babyName) {
    store.put('kids', { id: FIRST, name: f.babyName || '', dueDate: f.dueDate || '', birthDate: f.birthDate || '', color: KID_COLORS[0], order: 0 });
  }
}

export function kids() {
  return store.all('kids').sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a._u - b._u);
}
export function kidName(k, list = kids()) {
  if (!k) return 'Baby';
  if (k.name) return k.name;
  const i = list.findIndex((x) => x.id === k.id);
  return list.length > 1 ? `Baby ${i + 1}` : 'Baby';
}
export function activeKid() {
  const list = kids();
  return list.find((k) => k.id === getPrefs().kid) || list[0] || null;
}
export function setActiveKid(id) { setPrefs({ kid: id }); }
export function addKid(data = {}) {
  const list = kids();
  if (list.length >= MAX_KIDS) return null;
  const used = new Set(list.map((k) => k.color));
  const color = KID_COLORS.find((c) => !used.has(c)) || KID_COLORS[list.length % KID_COLORS.length];
  const id = list.length ? undefined : FIRST;
  return store.put('kids', { id, name: '', dueDate: '', birthDate: '', color, order: list.length ? Math.max(...list.map((k) => k.order ?? 0)) + 1 : 0, ...data });
}
// A log entry or check belongs to a child; entries from the single-baby version belong to the first child.
export const kidOf = (rec) => rec.kid || FIRST;

export function babyState(k = activeKid()) {
  if (!k) return { mode: 'none' };
  const today = todayStr();
  const name = kidName(k);
  if (k.birthDate) {
    return { mode: 'born', kid: k, id: k.id, name, ageDays: daysBetween(k.birthDate, today), birthDate: k.birthDate, dueDate: k.dueDate };
  }
  if (k.dueDate) {
    const left = daysBetween(today, k.dueDate);
    const pregDays = 280 - left;
    return { mode: 'pregnant', kid: k, id: k.id, name, dueDate: k.dueDate, daysLeft: left, pregDays, week: Math.floor(pregDays / 7), day: ((pregDays % 7) + 7) % 7 };
  }
  return { mode: 'none', kid: k, id: k.id, name };
}

export function ageText(days) {
  if (days < 0) return 'not born yet';
  if (days < 14) return `${days} day${days === 1 ? '' : 's'} old`;
  if (days < 7 * 13) { const w = Math.floor(days / 7), d = days % 7; return `${w} week${w === 1 ? '' : 's'}${d ? `, ${d} day${d === 1 ? '' : 's'}` : ''} old`; }
  const m = ageMonths(days);
  if (m < 24) return `${m} months old`;
  const y = Math.floor(m / 12), r = m % 12;
  return `${y} year${y > 1 ? 's' : ''}${r ? `, ${r} month${r > 1 ? 's' : ''}` : ''} old`;
}
export function ageMonths(days) { return Math.floor(days / 30.44); }

export const dueFromLmp = (lmp) => addDays(lmp, 280);
export const weekDate = (due, week) => addDays(due, week * 7 - 280);
