import { GUIDE } from './content.js';
import { $, esc, getPrefs, setPrefs } from './util.js';
import { babyState } from './baby.js';
import * as tools from './tools.js';
import { openTutorial } from './tutorial.js';

export function render(el) {
  const b = babyState();
  const stages = GUIDE.map((g) => g.stage);
  let stage = getPrefs().guideStage;
  if (!stages.includes(stage)) stage = b.mode === 'born' ? (b.ageDays > 90 ? 'Growing' : 'Newborn') : 'Pregnancy';

  el.innerHTML = `<h1>Guide</h1>
    <p class="muted">The basics for both parents, in short steps. Tap a topic to open it.</p>
    <button class="btn soft small" id="g-tour" style="margin-bottom:12px">How to use this app</button>
    <div class="search"><input type="search" id="g-q" placeholder="Search: diapers, fever, sleep…" aria-label="Search the guide"></div>
    <div class="seg" id="g-seg">${stages.map((s) => `<button class="chip ${s === stage ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <div id="g-list"></div>
    <p class="disclaimer">General information from ACOG, the AAP and the CDC — not medical advice. Your own doctor, midwife or pediatrician comes first. Emergency: 911.</p>`;

  const list = $('#g-list', el);
  const draw = () => {
    const q = $('#g-q', el).value.trim().toLowerCase();
    let topics;
    if (q) {
      topics = GUIDE.flatMap((g) => g.topics.map((t) => ({ ...t, stage: g.stage })))
        .filter((t) => (t.title + ' ' + t.points.join(' ') + ' ' + (t.more || '')).toLowerCase().includes(q));
    } else {
      topics = GUIDE.find((g) => g.stage === stage).topics;
    }
    list.innerHTML = topics.length ? topics.map((t) => topicHtml(t, !!q)).join('') : `<div class="empty">Nothing found for “${esc(q)}”.</div>`;
    list.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => tools.open(b.dataset.tool));
  };
  $('#g-seg', el).onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    stage = b.dataset.s;
    setPrefs({ guideStage: stage });
    el.querySelectorAll('#g-seg .chip').forEach((c) => c.classList.toggle('on', c === b));
    $('#g-q', el).value = '';
    draw();
  };
  $('#g-q', el).oninput = draw;
  $('#g-tour', el).onclick = () => openTutorial();
  draw();
}

const TOOL_LABEL = { kicks: 'Open kick counter', contractions: 'Open contraction timer', bag: 'Open hospital bag checklist', milestones: 'Open milestone checklist' };

function topicHtml(t, open) {
  return `<details class="topic ${t.urgent ? 'urgent' : ''}" ${open ? 'open' : ''}>
    <summary>${esc(t.title)}${t.stage ? ` <span class="tag sky">${esc(t.stage)}</span>` : ''}</summary>
    <div class="in"><ul>${t.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    ${t.more ? `<details class="more"><summary>Explain more</summary><p>${esc(t.more)}</p></details>` : ''}
    ${t.tool ? `<button class="btn soft small" data-tool="${t.tool}">${TOOL_LABEL[t.tool]}</button>` : ''}</div></details>`;
}
