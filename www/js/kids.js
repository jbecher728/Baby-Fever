// Child switcher and the add/edit child sheet.
import { store } from './store.js';
import { $, esc, sheet, closeSheet, toast, ask, todayStr, getPrefs, setPrefs } from './util.js';
import { kids, kidName, activeKid, setActiveKid, addKid, MAX_KIDS, KID_COLORS, FIRST, dueFromLmp, babyState, ageText } from './baby.js';

const dot = (c) => `<i class="kdot" style="background:${esc(c || KID_COLORS[0])}"></i>`;

// Row of chips to pick the child this screen is about. withAll adds an "Everyone" chip (Log).
export function switcherHtml({ withAll = false, allOn = false } = {}) {
  const list = kids();
  if (list.length < 2 && !withAll) return list.length ? '' : '';
  if (list.length < 2) return '';
  const act = activeKid();
  return `<div class="seg kids" role="tablist" aria-label="Choose child">
    ${withAll ? `<button class="chip ${allOn ? 'on' : ''}" data-kid="*">Everyone</button>` : ''}
    ${list.map((k) => `<button class="chip ${!allOn && k.id === act?.id ? 'on' : ''}" data-kid="${esc(k.id)}">${dot(k.color)}${esc(kidName(k, list))}</button>`).join('')}
  </div>`;
}
export function bindSwitcher(root, onPick) {
  root.querySelectorAll('[data-kid]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.kid;
    if (id !== '*') setActiveKid(id);
    onPick(id);
  }));
}
export const kidDot = dot;

// Add or edit a child. Returns nothing; saves on tap.
export function editKid(k = null) {
  const list = kids();
  if (!k && list.length >= MAX_KIDS) return toast(`Up to ${MAX_KIDS} children`);
  const isNew = !k;
  k = k || {};
  const s = sheet(`<h2>${isNew ? (list.length ? 'Add a child' : 'Add your baby') : `Edit ${esc(kidName(k, list))}`}</h2>
    <label class="f"><span>Name <span class="hint">(optional — fine to add later)</span></span><input id="k-name" value="${esc(k.name || '')}" autocomplete="off"></label>
    <div class="seg" id="k-mode">${[['due', 'Expecting'], ['born', 'Already born']].map(([v, t]) => `<button type="button" class="chip ${(k.birthDate ? 'born' : 'due') === v ? 'on' : ''}" data-m="${v}">${t}</button>`).join('')}</div>
    <div data-show="due"><label class="f"><span>Due date</span><input type="date" id="k-due" value="${esc(k.dueDate || '')}"></label>
      <details class="more"><summary>Don’t know the due date?</summary><label class="f"><span>First day of last period</span><input type="date" id="k-lmp"></label><p class="hint">The due date is estimated as 280 days later. Your provider will confirm it.</p></details>
      ${isNew && list.some((x) => x.dueDate && !x.birthDate) ? `<p class="hint">Twins or more? Add each baby with the same due date.</p>` : ''}</div>
    <div data-show="born"><label class="f"><span>Birth date</span><input type="date" id="k-birth" value="${esc(k.birthDate || '')}"></label></div>
    <label class="f"><span>Color</span></label><div class="row gap wrap" id="k-color" style="margin:-6px 0 14px">${KID_COLORS.map((c) => `<button type="button" class="swatch ${((k.color || KID_COLORS[list.length % 6]) === c) ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Color"></button>`).join('')}</div>
    <div class="row gap between">${!isNew ? '<button class="btn ghost" id="k-del">Remove</button>' : '<span></span>'}<button class="btn" id="k-save">Save</button></div>`);
  let mode = k.birthDate ? 'born' : 'due';
  let color = k.color || KID_COLORS[list.length % 6];
  const show = () => s.querySelectorAll('[data-show]').forEach((d) => (d.hidden = d.dataset.show !== mode));
  show();
  $('#k-mode', s).onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; s.querySelectorAll('#k-mode .chip').forEach((c) => c.classList.toggle('on', c === b)); show(); };
  $('#k-color', s).onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; s.querySelectorAll('.swatch').forEach((c) => c.classList.toggle('on', c === b)); };
  $('#k-save', s).onclick = () => {
    const name = $('#k-name', s).value.trim();
    let dueDate = $('#k-due', s).value || ($('#k-lmp', s).value ? dueFromLmp($('#k-lmp', s).value) : '');
    const birthDate = mode === 'born' ? $('#k-birth', s).value : '';
    if (mode === 'born' && !birthDate) return toast('Add the birth date');
    if (mode === 'due' && !dueDate) return toast('Add the due date');
    if (mode === 'born') dueDate = k.dueDate || '';
    if (isNew) {
      const id = addKid({ name, dueDate, birthDate, color });
      if (!id) return toast(`Up to ${MAX_KIDS} children`);
      setActiveKid(id);
    } else {
      store.put('kids', { ...k, name, dueDate, birthDate, color });
    }
    closeSheet();
  };
  $('#k-del', s)?.addEventListener('click', async () => {
    if (await ask(`Remove ${kidName(k, list)} on both phones? Their log entries stay but are hidden.`, 'Remove')) {
      store.remove('kids', k.id);
      if (getPrefs().kid === k.id) setPrefs({ kid: '' });
    }
  });
}

// "Baby is here!" — also offers to mark twins/multiples with the same due date.
export function bornSheet(k = activeKid()) {
  const list = kids();
  const siblings = list.filter((x) => x.id !== k.id && !x.birthDate && x.dueDate && x.dueDate === k.dueDate);
  const s = sheet(`<h2>Congratulations!</h2><label class="f"><span>Birth date</span><input type="date" id="b-date" value="${todayStr()}"></label>
    <label class="f"><span>Name <span class="hint">(optional)</span></span><input id="b-name" value="${esc(k.name || '')}" autocomplete="off"></label>
    ${siblings.length ? `<div class="checks">${siblings.map((x) => `<label><input type="checkbox" data-sib="${esc(x.id)}" checked><span>Also born: ${esc(kidName(x, list))}</span></label>`).join('')}</div>` : ''}
    <button class="btn full" id="b-save" style="margin-top:12px">Save</button><p class="small muted">The app switches from pregnancy to baby mode. Then add the well-baby checkups in Visits.</p>`);
  $('#b-save', s).onclick = () => {
    const d = $('#b-date', s).value;
    if (!d) return;
    store.put('kids', { ...k, birthDate: d, name: $('#b-name', s).value.trim() });
    s.querySelectorAll('[data-sib]:checked').forEach((c) => { const x = store.get('kids', c.dataset.sib); if (x) store.put('kids', { ...x, birthDate: d }); });
    closeSheet();
  };
}

// Section for Settings
export function childrenSettingsHtml() {
  const list = kids();
  return `<div class="card flat"><h3>Children <span class="hint">(${list.length} of ${MAX_KIDS})</span></h3>
    <div class="list">${list.map((k) => { const b = babyState(k); return `<div class="item"><div class="body"><div class="title">${dot(k.color)}${esc(kidName(k, list))}</div><div class="meta">${b.mode === 'born' ? esc(ageText(b.ageDays)) : b.mode === 'pregnant' ? `Due ${esc(k.dueDate)}` : ''}</div></div><button class="btn ghost small" data-ek="${esc(k.id)}">Edit</button></div>`; }).join('') || '<p class="small muted">No children added yet.</p>'}</div>
    ${list.length < MAX_KIDS ? `<button class="btn soft" id="s-addkid" style="margin-top:10px">+ Add a child</button>` : ''}</div>`;
}
export function bindChildrenSettings(s) {
  s.querySelectorAll('[data-ek]').forEach((b) => b.onclick = () => editKid(store.get('kids', b.dataset.ek)));
  $('#s-addkid', s)?.addEventListener('click', () => editKid());
}
export { FIRST };
