// Where the family is: pregnant (week/day) or baby born (age).
import { store } from './store.js';
import { todayStr, daysBetween, addDays } from './util.js';

export function babyState() {
  const f = store.family();
  const today = todayStr();
  if (f.birthDate) {
    const ageDays = daysBetween(f.birthDate, today);
    return { mode: 'born', ageDays, birthDate: f.birthDate, name: f.babyName || '' , dueDate: f.dueDate};
  }
  if (f.dueDate) {
    const left = daysBetween(today, f.dueDate);
    const pregDays = 280 - left;
    return { mode: 'pregnant', dueDate: f.dueDate, daysLeft: left, pregDays, week: Math.floor(pregDays / 7), day: ((pregDays % 7) + 7) % 7, name: f.babyName || '' };
  }
  return { mode: 'none' };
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
