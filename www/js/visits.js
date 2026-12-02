import { store } from './store.js';
import { $, esc, sheet, closeSheet, toast, ask, todayStr, addDays, fmtDate, fmtTime, parseDate, shareFile, isIOS, isNative } from './util.js';
import { babyState, weekDate } from './baby.js';
import { PRENATAL_PLAN, WELL_BABY, POSTPARTUM } from './content.js';
import { directionsUrl } from './places.js';

const C = 'appts';
let tab = 'upcoming';

export function upcoming() {
  const t = addDays(todayStr(), -1);
  return store.all(C).filter((a) => a.status !== 'done' && (a.date || '') >= t).sort(byDate);
}
const byDate = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

export function render(el) {
  const all = store.all(C);
  const t = todayStr();
  const up = all.filter((a) => a.status !== 'done' && a.date >= addDays(t, -1)).sort(byDate);
  const past = all.filter((a) => !(a.status !== 'done' && a.date >= addDays(t, -1))).sort(byDate).reverse();
  const list = tab === 'upcoming' ? up : past;
  const b = babyState();
  el.innerHTML = `<div class="row between gap"><h1>Visits</h1><button class="btn" id="v-add">+ Add</button></div>
    <div class="seg"><button class="chip ${tab === 'upcoming' ? 'on' : ''}" data-t="upcoming">Upcoming (${up.length})</button><button class="chip ${tab === 'past' ? 'on' : ''}" data-t="past">Past & done (${past.length})</button></div>
    ${b.mode !== 'none' ? `<div class="card sun"><div class="row between gap wrap"><div><b>Checkup schedule</b><div class="small">Add the usual ${b.mode === 'pregnant' ? 'prenatal and newborn' : 'well-baby'} checkups as “to book” reminders.</div></div><button class="btn small" id="v-plan">Add schedule</button></div></div>` : `<div class="card sun small">Set the due date or birth date on <a href="#today">Today</a> to add the recommended checkup schedule.</div>`}
    <div class="list">${list.length ? list.map((a) => itemHtml(a)).join('') : `<div class="empty">${tab === 'upcoming' ? 'No upcoming visits.' : 'Nothing here yet.'}</div>`}</div>`;
  el.querySelectorAll('[data-t]').forEach((c) => c.onclick = () => { tab = c.dataset.t; render(el); });
  $('#v-add', el).onclick = () => edit({});
  $('#v-plan', el)?.addEventListener('click', planSheet);
  bindItems($('.list', el));
}

export function itemHtml(a, compact = false) {
  const d = parseDate(a.date);
  const place = a.placeId ? store.get('places', a.placeId) : null;
  const cls = a.status === 'done' ? 'done' : a.status === 'plan' ? 'plan' : '';
  return `<div class="item" data-id="${esc(a.id)}">
    <div class="when ${cls}"><small>${d ? esc(d.toLocaleDateString(undefined, { month: 'short' })) : ''}</small>${d ? d.getDate() : '?'}<small>${d ? esc(d.toLocaleDateString(undefined, { weekday: 'short' })) : ''}</small></div>
    <div class="body"><div class="title">${esc(a.title || 'Visit')} ${a.status === 'plan' ? '<span class="tag">To book</span>' : a.status === 'done' ? '<span class="tag ok">Done</span>' : ''}</div>
      <div class="meta">${[a.status === 'plan' ? (a.window ? `Aim for around ${fmtDate(a.date)} · ${a.window}` : `Around ${fmtDate(a.date)}`) : fmtTime(a.time), place?.name, a.who ? `For ${a.who}` : '', a.by ? `added by ${a.by}` : ''].filter(Boolean).map(esc).join(' · ')}</div>
      ${!compact && a.questions ? `<div class="small" style="margin-top:4px"><b>Ask:</b> ${esc(a.questions)}</div>` : ''}
      ${!compact && a.notes ? `<div class="small muted" style="margin-top:4px">${esc(a.notes)}</div>` : ''}
      <div class="acts">
        <button class="btn ghost small" data-va="edit">${a.status === 'plan' ? 'Booked it' : 'Edit'}</button>
        ${a.status !== 'done' ? `<button class="btn ghost small" data-va="done">Done</button>` : ''}
        ${a.status !== 'plan' && a.status !== 'done' ? `<button class="btn ghost small" data-va="cal">Add to calendar</button>` : ''}
        ${place && (place.address || place.lat) ? `<a class="btn ghost small" href="${esc(directionsUrl(place))}" target="_blank" rel="noopener">Directions</a>` : ''}
        ${place?.phone ? `<a class="btn ghost small" href="tel:${esc(place.phone.replace(/[^\d+]/g, ''))}">Call</a>` : ''}
      </div></div></div>`;
}

export function bindItems(el) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-va]');
    if (!b) return;
    const a = store.get(C, b.closest('[data-id]').dataset.id);
    if (!a) return;
    if (b.dataset.va === 'edit') edit(a);
    if (b.dataset.va === 'done') { store.put(C, { ...a, status: 'done' }); toast('Marked done — add notes from the visit with Edit'); }
    if (b.dataset.va === 'cal') addToCalendar(a);
  });
}

function edit(a) {
  const placesList = store.all('places').sort((x, y) => (x.name || '').localeCompare(y.name || ''));
  const s = sheet(`<h2>${a.id ? 'Edit visit' : 'New visit'}</h2>
    <label class="f"><span>What</span><input id="e-title" value="${esc(a.title || '')}" placeholder="e.g. Anatomy ultrasound" autocomplete="off"></label>
    <div class="grid2"><label class="f"><span>Date</span><input type="date" id="e-date" value="${esc(a.date || todayStr())}"></label>
    <label class="f"><span>Time</span><input type="time" id="e-time" value="${esc(a.time || '')}"></label></div>
    <div class="grid2"><label class="f"><span>For</span><select id="e-who">${['', 'Mom', 'Baby', 'Both'].map((w) => `<option ${a.who === w ? 'selected' : ''} value="${w}">${w || '—'}</option>`).join('')}</select></label>
    <label class="f"><span>Status</span><select id="e-status">${[['booked', 'Booked'], ['plan', 'To book'], ['done', 'Done']].map(([v, t]) => `<option value="${v}" ${(a.status === 'plan' || !a.status ? 'booked' : a.status) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <label class="f"><span>Where</span><select id="e-place"><option value="">—</option>${placesList.map((p) => `<option value="${esc(p.id)}" ${a.placeId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><span class="hint">Add doctors and hospitals in Places.</span></label>
    <label class="f"><span>Questions to ask</span><textarea id="e-q" placeholder="Write them down as you think of them">${esc(a.questions || '')}</textarea></label>
    <label class="f"><span>Notes</span><textarea id="e-notes" placeholder="Results, weight, what the doctor said…">${esc(a.notes || '')}</textarea></label>
    <div class="row gap between">${a.id ? '<button class="btn ghost" id="e-del">Delete</button>' : '<span></span>'}<button class="btn" id="e-save">Save</button></div>`);
  $('#e-save', s).onclick = () => {
    const title = $('#e-title', s).value.trim();
    const date = $('#e-date', s).value;
    if (!title || !date) return toast('Add what and when');
    store.put(C, { ...a, title, date, time: $('#e-time', s).value, who: $('#e-who', s).value, status: $('#e-status', s).value, placeId: $('#e-place', s).value, questions: $('#e-q', s).value.trim(), notes: $('#e-notes', s).value.trim(), window: $('#e-status', s).value === 'plan' ? a.window : '' });
    closeSheet();
  };
  $('#e-del', s)?.addEventListener('click', async () => { if (await ask('Delete this visit on both phones?', 'Delete')) { store.remove(C, a.id); closeSheet(); } });
}

function planSheet() {
  const b = babyState();
  const s = sheet(`<h2>Add checkup schedule</h2><p class="small muted">Adds the usual visits as “to book” reminders. Your provider sets the real dates — tap “Booked it” on each one to fill in the date and time.</p>
    ${b.mode === 'pregnant' ? `<div class="checks"><label><input type="checkbox" id="p-pre" checked><span><b>Prenatal visits & tests</b> — from now until the due date</span></label></div>` : ''}
    <div class="checks"><label><input type="checkbox" id="p-pp" ${b.mode === 'pregnant' ? '' : 'checked'}><span><b>Mom’s postpartum visits</b> — within 3 weeks and by 12 weeks${b.mode === 'pregnant' ? ' (dates from the due date)' : ''}</span></label></div>
    <div class="checks"><label><input type="checkbox" id="p-well" ${b.mode === 'pregnant' ? '' : 'checked'}><span><b>Baby well-checkups</b> — 3–5 days to 3 years${b.mode === 'pregnant' ? ' (dates from the due date; update after birth)' : ''}</span></label></div>
    <button class="btn full" id="p-go" style="margin-top:12px">Add</button>`);
  $('#p-go', s).onclick = () => {
    const have = new Map(store.all(C).filter((a) => a.gen).map((a) => [a.gen, a]));
    const t = todayStr();
    let n = 0;
    const add = (gen, title, date, window, who) => {
      const ex = have.get(gen);
      if (ex) { // re-plan unbooked ones (e.g. moving from due date to real birth date)
        if (ex.status === 'plan' && ex.date !== date) { store.put(C, { ...ex, date }); n++; }
        return;
      }
      if (date < addDays(t, -3)) return;
      store.put(C, { gen, title, date, window, who, status: 'plan' });
      n++;
    };
    if ($('#p-pre', s)?.checked) for (const [w, title, win] of PRENATAL_PLAN) add(`pre-${w}`, title, weekDate(b.dueDate, w), win, 'Mom');
    const base = b.mode === 'born' ? b.birthDate : b.dueDate;
    if ($('#p-pp', s).checked) for (const [d, title, win] of POSTPARTUM) add(`pp-${d}`, title, addDays(base, d), win, 'Mom');
    if ($('#p-well', s).checked) for (const [d, title] of WELL_BABY) add(`well-${d}`, title, addDays(base, d), '', 'Baby');
    closeSheet();
    toast(n ? `Added or updated ${n} visits` : 'Those are already in your list');
  };
}

// ---------- calendar (.ics) ----------
function icsDate(date, time) {
  const d = date.replace(/-/g, '');
  return time ? `${d}T${time.replace(':', '')}00` : d;
}
function icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
async function addToCalendar(a) {
  const place = a.placeId ? store.get('places', a.placeId) : null;
  const start = icsDate(a.date, a.time);
  let end;
  if (a.time) {
    const [h, m] = a.time.split(':').map(Number);
    const e = new Date(2000, 0, 1, h + 1, m);
    end = icsDate(a.date, `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}`);
  } else end = addDays(a.date, 1).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Little Steps//EN', 'BEGIN:VEVENT', `UID:${a.id}@littlesteps`, `DTSTAMP:${stamp}`,
    a.time ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${start}`, a.time ? `DTEND:${end}` : `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${icsEsc(a.title)}`, place ? `LOCATION:${icsEsc([place.name, place.address].filter(Boolean).join(', '))}` : '',
    `DESCRIPTION:${icsEsc([a.questions && 'Ask: ' + a.questions, place?.phone && 'Phone: ' + place.phone].filter(Boolean).join('\n'))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  if (isIOS() && !isNative()) {
    // Safari offers "Add to Calendar" when opening a calendar file
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    location.href = url;
    return;
  }
  await shareFile(`${(a.title || 'visit').replace(/\W+/g, '-').toLowerCase()}.ics`, ics, 'text/calendar');
}
