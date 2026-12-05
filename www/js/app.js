import { APP_NAME, APP_TAGLINE, APP_VERSION, AFFILIATE_NOTE } from './config.js';
import { store } from './store.js';
import { $, $$, esc, sheet, closeSheet, toast, ask, getPrefs, setPrefs, todayStr, fmtDate, ago, isNative } from './util.js';
import { babyState, ageText, ageMonths, dueFromLmp, ensureKids, kids, addKid, MAX_KIDS } from './baby.js';
import { switcherHtml, bindSwitcher, editKid, bornSheet, childrenSettingsHtml, bindChildrenSettings, genderLabel } from './kids.js';
import { WEEKS, MILESTONES } from './content.js';
import { openSync, exportFile, importFile } from './sync.js';
import * as guide from './guide.js';
import * as visits from './visits.js';
import * as places from './places.js';
import * as log from './log.js';
import * as tools from './tools.js';
import { openTutorial, shouldAutoOpen } from './tutorial.js';

document.title = APP_NAME;
$('#app-name').textContent = APP_NAME;

const views = { today: { render: renderToday }, guide, visits, places, log };
let current = null;

function route() {
  const name = (location.hash || '#today').slice(1);
  const v = views[name] ? name : 'today';
  closeSheet();
  current?.cleanup?.();
  current = views[v];
  for (const a of $$('.tabs a')) a.classList.toggle('on', a.dataset.tab === v);
  const el = $('#view');
  el.innerHTML = '';
  current.render(el);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
function rerender() {
  const y = window.scrollY;
  current?.cleanup?.();
  const el = $('#view');
  el.innerHTML = '';
  current?.render(el);
  window.scrollTo(0, y);
}
document.addEventListener('bf:rerender', rerender);
store.on((cols) => {
  if (cols.includes('family') || cols.includes('*')) ensureKids(); // data from the single-baby version
  // re-render the current screen when data changes (e.g. after a sync), unless the user is typing in it
  if (document.activeElement?.closest?.('#view input, #view textarea, #view select')) return;
  const y = window.scrollY;
  current?.cleanup?.();
  const el = $('#view');
  el.innerHTML = '';
  current?.render(el);
  window.scrollTo(0, y);
});
document.addEventListener('bf:storage-full', () => toast('Phone storage for this app is full. Export a backup and delete old log entries.', 5000));

$('#btn-sync').onclick = openSync;
$('#btn-settings').onclick = openSettings;

// ---------- Today ----------
function ring(frac, color) {
  const r = 62, c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, frac)));
  return `<svg class="ring" viewBox="0 0 150 150" role="img" aria-label="${Math.round(frac * 100)}% of the way">
    <circle class="track" cx="75" cy="75" r="${r}"/>
    <circle class="fill" cx="75" cy="75" r="${r}" ${color ? `style="stroke:${esc(color)}"` : ''} stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 75 75)"/>
    <svg class="feet" x="45" y="45" width="60" height="60" viewBox="0 0 64 64"><use href="#feet"/></svg></svg>`;
}

function renderToday(el) {
  const b = babyState();
  const prefs = getPrefs();
  let html = '';

  if (!prefs.role) {
    html += `<div class="card sun"><h3>Who is using this phone?</h3><p class="small">Shown next to things you add, so you both know who logged what.</p>
      <div class="row gap wrap">${['Mom', 'Dad', 'Partner', 'Grandparent', 'Caregiver'].map((r) => `<button class="chip" data-role="${r}">${r}</button>`).join('')}</div></div>`;
  }

  const list = kids();
  if (list.length > 1) {
    html += switcherHtml().replace('</div>', `${list.length < MAX_KIDS ? '<button class="chip" id="t-addkid" aria-label="Add a child">+ Add</button>' : ''}</div>`);
  }
  const multi = list.length > 1;
  const kidColor = b.kid?.color;

  if (!list.length) {
    html += `<div class="card coral"><h1>Welcome to ${esc(APP_NAME)}</h1><p>${esc(APP_TAGLINE)}</p>
      <button class="btn ghost small" id="t-tour" style="margin-bottom:12px">How to use the app (1 min)</button>
      <label class="f"><span>Due date</span><input type="date" id="t-due"></label>
      <details class="more"><summary>Don’t know the due date?</summary>
        <label class="f"><span>First day of last period</span><input type="date" id="t-lmp"></label>
        <p class="hint">The due date is estimated as 280 days later. Your provider will confirm it.</p></details>
      <details class="more"><summary>Baby already born?</summary>
        <label class="f"><span>Birth date</span><input type="date" id="t-birth"></label></details>
      <button class="btn full" id="t-save">Start</button></div>`;
  } else if (b.mode === 'none') {
    html += `<div class="card coral"><h2>Add a due date or birth date for ${esc(b.name)}</h2><button class="btn" id="t-editkid">Add dates</button></div>`;
  } else if (b.mode === 'pregnant') {
    const w = Math.max(4, Math.min(42, b.week));
    const [size, note] = WEEKS[w] || WEEKS[40];
    const left = b.daysLeft;
    html += `<div class="card"><div class="hero"><div>
        <div class="muted small">${multi || b.kid.name ? esc(b.name) + ' · ' : ''}${b.kid.gender ? esc(genderLabel(b.kid.gender)) + ' · ' : ''}Due ${esc(fmtDate(b.dueDate, { month: 'long', day: 'numeric', year: 'numeric' }))}</div>
        <div class="big">${b.week < 0 ? '—' : `Week ${b.week}`}</div>
        <div class="muted">${b.week >= 0 ? `${b.day} day${b.day === 1 ? '' : 's'} · ` : ''}${left > 0 ? `${left} days to go` : left === 0 ? 'Due today' : `${-left} days past due`}</div>
        <div class="size">About the size of a ${esc(size)}</div></div>
        ${ring(b.pregDays / 280, kidColor)}</div>
        <p class="small" style="margin-top:12px">${esc(note)}</p>
        <div class="row gap wrap"><a class="btn soft small" href="#guide">Read the guide</a><button class="btn ghost small" id="t-born">Baby is here!</button><button class="btn ghost small" id="t-editkid">Edit</button>${multi ? '' : `<button class="btn ghost small" id="t-addkid">+ Another baby</button>`}</div></div>`;
  } else {
    const m = ageMonths(b.ageDays);
    const ms = MILESTONES.find((x) => x[0] >= Math.max(2, m)) || MILESTONES[MILESTONES.length - 1];
    html += `<div class="card"><div class="hero"><div>
        <div class="muted small">${b.kid.gender ? esc(genderLabel(b.kid.gender)) + ' · ' : ''}Born ${esc(fmtDate(b.birthDate, { month: 'long', day: 'numeric', year: 'numeric' }))}</div>
        <div class="big">${esc(b.name)}</div>
        <div class="size">${esc(ageText(b.ageDays))}</div></div>${ring(Math.min(1, b.ageDays / 365), kidColor)}</div>
        <p class="small" style="margin-top:12px">${m < 24 ? `Coming up by ${esc(ms[1])}: ${esc(ms[2][0].toLowerCase())}, ${esc(ms[2][1].toLowerCase())}.` : 'Yearly checkups from age 3. Keep logging growth and visits here.'}</p>
        <div class="row gap wrap"><button class="btn ghost small" id="t-editkid">Edit</button>${multi ? '' : `<button class="btn ghost small" id="t-addkid">+ Another child</button>`}</div></div>`;
    html += log.summaryCard();
  }

  // next visit
  const next = visits.upcoming()[0];
  html += `<div class="sec-title"><h2>Next visit</h2><a href="#visits" class="small">All visits</a></div>`;
  if (next) {
    html += `<div id="t-next">${visits.itemHtml(next, true)}</div>`;
  } else {
    html += `<div class="card flat empty">No visits yet. <a href="#visits">Add the checkup schedule</a></div>`;
  }

  html += `<div class="sec-title"><h2>Tools</h2></div><div class="tiles">${tools.TILES.filter((t) => b.mode !== 'born' || !['contractions', 'kicks', 'bag'].includes(t.id)).map((t) => `<button class="tile" data-tool="${t.id}"><i>${t.icon}</i>${esc(t.label)}</button>`).join('')}</div>`;

  const last = prefs.lastSync;
  html += `<div class="card flat" style="margin-top:14px"><div class="row between gap"><div><b>Two phones, one plan</b><div class="small muted">${last ? `Last synced ${esc(ago(last))}` : 'Not synced yet. Data stays on this phone until you sync.'}</div></div><button class="btn alt small" id="t-sync">Sync</button></div></div>`;

  el.innerHTML = html;

  el.querySelectorAll('[data-role]').forEach((b) => b.onclick = () => { setPrefs({ role: b.dataset.role }); route(); });
  el.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => tools.open(b.dataset.tool));
  $('#t-sync', el).onclick = openSync;
  if ($('#t-next', el)) visits.bindItems($('#t-next', el));
  log.bindSummary?.(el);
  if (b.mode === 'none') {
    $('#t-save', el).onclick = () => {
      const due = $('#t-due', el).value, lmp = $('#t-lmp', el).value, birth = $('#t-birth', el).value;
      if (birth) addKid({ birthDate: birth });
      else if (due) addKid({ dueDate: due });
      else if (lmp) addKid({ dueDate: dueFromLmp(lmp) });
      else return toast('Add a due date to start');
      toast('Saved — add a name any time with Edit');
    };
  }
  $('#t-born', el)?.addEventListener('click', () => bornSheet());
  $('#t-tour', el)?.addEventListener('click', () => openTutorial());
  $('#t-addkid', el)?.addEventListener('click', () => editKid());
  $('#t-editkid', el)?.addEventListener('click', () => editKid(b.kid));
  bindSwitcher(el, rerender);
}

// ---------- Settings ----------
function openSettings() {
  const p = getPrefs();
  const s = sheet(`<h2>Settings</h2>
    ${childrenSettingsHtml()}
    <div class="card flat"><h3>This phone only</h3>
      <label class="f"><span>I am</span><select id="s-role">${['', 'Mom', 'Dad', 'Partner', 'Grandparent', 'Caregiver'].map((r) => `<option ${p.role === r ? 'selected' : ''} value="${r}">${r || 'Not set'}</option>`).join('')}</select></label>
      <label class="f"><span>Appearance</span><select id="s-theme">${[['', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => `<option value="${v}" ${(p.theme || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f"><span>Map</span><select id="s-map"><option value="on" ${p.map !== 'off' ? 'selected' : ''}>Show map in Places</option><option value="off" ${p.map === 'off' ? 'selected' : ''}>Hide map (fully offline)</option></select>
      <span class="hint">Map pictures load from OpenStreetMap, which only sees the map area you look at — never your saved data.</span></label></div>
    <button class="btn soft full" id="s-tour" style="margin-bottom:14px">How to use the app</button>
    <div class="card flat"><h3>Your data</h3>
      <p class="small">Everything is stored only on this phone (${store.count()} items). There are no accounts and no servers. Syncing connects your two phones directly.</p>
      <div class="row gap wrap"><button class="btn alt" id="s-sync">Sync phones</button><button class="btn ghost" id="s-export">Save backup file</button>
      <label class="btn ghost">Restore backup<input type="file" id="s-import" accept=".json,application/json" hidden></label></div>
      <p class="small muted">Tip: save a backup now and then — if a phone is lost, the other phone still has everything after your last sync.</p>
      <button class="btn danger small" id="s-wipe">Erase all data on this phone</button></div>
    <div class="card flat"><h3>Shopping links</h3><p class="small">Checklist items you might buy have a Shop link to Amazon. ${esc(AFFILIATE_NOTE)} It costs you nothing extra and helps keep this app free. Tapping a link only opens Amazon — nothing from the app is sent.</p></div>
    <p class="disclaimer">${esc(APP_NAME)} ${APP_VERSION}. ${esc(APP_TAGLINE)} General information only — not medical advice. Always follow your own doctor, midwife or pediatrician. In an emergency call 911.</p>`);
  bindChildrenSettings(s);
  $('#s-tour', s).onclick = () => openTutorial();
  $('#s-role', s).onchange = (e) => setPrefs({ role: e.target.value });
  $('#s-theme', s).onchange = (e) => { setPrefs({ theme: e.target.value }); applyTheme(); };
  $('#s-map', s).onchange = (e) => { setPrefs({ map: e.target.value }); };
  $('#s-sync', s).onclick = openSync;
  $('#s-export', s).onclick = exportFile;
  $('#s-import', s).onchange = (e) => importFile(e.target.files[0]);
  $('#s-wipe', s).onclick = async () => {
    if (await ask('Erase everything on this phone? The other phone keeps its copy.', 'Erase')) { store.wipe(); closeSheet(); toast('Erased'); }
  };
}

function applyTheme() {
  const t = getPrefs().theme;
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}

applyTheme();
ensureKids();
route();
if (shouldAutoOpen() && !kids().length) setTimeout(() => openTutorial(), 400);

// Offline support for the web version
if ('serviceWorker' in navigator && location.protocol === 'https:' && !isNative()) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
