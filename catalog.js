/* ==========================================================================
   Shared catalog engine for catalog-2027.html and 2026.html.
   Each page sets window.CATALOG (which tab to load, which filters, what to
   show on cards) before this file loads. Field names are the sheet's column
   headers exactly as the Apps Script sends them.
   ========================================================================== */

const FEED_URL = window.FEED_URL;   // set in config.js

const C = window.CATALOG;
let all = [];
const active = {};                 // filter id -> Set of selected values

/* ---------- mobile tab menu (same behaviour as the home page) ---------- */
function toggleTabMenu() {
  const open = document.getElementById('tabContainer').classList.toggle('tabs-open');
  document.getElementById('tabMenuToggle').setAttribute('aria-expanded', open ? 'true' : 'false');
}
function closeTabMenu() {
  document.getElementById('tabContainer').classList.remove('tabs-open');
  document.getElementById('tabMenuToggle').setAttribute('aria-expanded', 'false');
}

/* ---------- small helpers ---------- */
const gv = (d, k) => String(d[k] ?? '').trim();
const name = d => gv(d, 'Variety');
const photo = d => { const p = gv(d, 'PhotoUrl'); return p.startsWith('http') ? p : ''; };
const blankish = v => !v || v === '--' || v.toLowerCase() === 'n/a';
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function num(s) { const m = String(s || '').match(/(\d+\.?\d*)/); return m ? parseFloat(m[1]) : 0; }
function uniq(arr) { return [...new Set(arr.filter(v => !blankish(v)))].sort(); }
function cardBg(n) { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h},30%,90%)`; }
function notesHtml(t) {
  return t.split(/\n+/).map(x => x.trim()).filter(Boolean).map(esc).join('<br>');
}

/* Status text -> one category, used for the Status filter and the card tag colour */
function statusCategory(s) {
  const sl = String(s || '').toLowerCase();
  if (!sl) return '';
  if (sl.includes('culled') || sl.includes('virus')) return 'Culled';
  if (sl.includes('died') || sl.includes('dead')) return 'Died';
  if (sl.includes('missing')) return 'Missing';
  if (sl.includes('planted') || sl.includes('sprout')) return 'Planted';
  if (sl.includes('potted')) return 'Potted-up';
  if (sl.includes('storage')) return 'In storage';
  if (sl.includes('cutting')) return 'Cutting';
  if (sl.includes('tuber')) return 'Tuber';
  return s;
}
const STATUS_CLASS = { Culled: 'culled', Died: 'died', Missing: 'missing', Planted: 'planted',
  'Potted-up': 'potted', 'In storage': 'storage', Cutting: 'cutting', Tuber: 'tuber' };

/* ---------- data load (JSONP, same as before) ---------- */
function load() {
  document.getElementById('loading').style.display = 'block';
  document.getElementById('grid').innerHTML = '';
  const cb = '_dl_' + Date.now();
  let s = null;
  const done = () => { if (s && s.parentNode) s.parentNode.removeChild(s); delete window[cb]; };
  const t = setTimeout(() => { done(); showErr(); }, 15000);
  window[cb] = d => {
    clearTimeout(t); done();
    if (!Array.isArray(d)) { showErr(d && d.error); return; }
    all = d.filter(r => name(r));
    applyUrlParams();
    buildFilters();
    applyFilters();
    document.getElementById('loading').style.display = 'none';
  };
  s = document.createElement('script');
  s.src = FEED_URL + '?tab=' + encodeURIComponent(C.tab) + '&callback=' + cb;
  s.onerror = () => { clearTimeout(t); done(); showErr(); };
  document.head.appendChild(s);
}
function showErr(msg) {
  document.getElementById('loading').innerHTML =
    `<p>The collection couldn't be loaded right now.${msg ? '<br>' + esc(msg) : ''}</p><button class="pill" onclick="load()">Try again</button>`;
}

/* ?garden=Home (from the Home Garden / Community Garden tabs) pre-selects that garden and sorts by bed location */
function applyUrlParams() {
  const p = new URLSearchParams(location.search);
  const g = p.get('garden');
  const gf = C.filters.find(f => f.id === 'garden');
  if (g && gf) {
    active.garden = new Set(g.split(',').map(x => x.trim()).filter(Boolean));
    if (C.locSort) document.getElementById('srt').value = 'loc_az';
  }
}

/* ---------- filters ---------- */
function buildFilters() {
  const box = document.getElementById('filters');
  box.innerHTML = '';
  C.filters.forEach(f => {
    active[f.id] = active[f.id] || new Set();
    const vals = f.order ? f.order.filter(v => all.some(d => f.get(d) === v)) : uniq(all.map(f.get));
    // keep a URL-selected value visible even if no row has it yet
    active[f.id].forEach(v => { if (!vals.includes(v)) vals.push(v); });
    if (!vals.length) return;
    const el = document.createElement('div');
    el.className = 'fg';
    el.innerHTML = `<span class="flbl">${esc(f.label)}</span><div class="fg-pills"></div>`;
    const pc = el.querySelector('.fg-pills');
    vals.forEach(v => {
      const b = document.createElement('button');
      b.className = 'pill' + (active[f.id].has(v) ? ' on' : '');
      b.textContent = v;
      b.onclick = () => {
        active[f.id].has(v) ? active[f.id].delete(v) : active[f.id].add(v);
        b.classList.toggle('on');
        applyFilters();
      };
      pc.appendChild(b);
    });
    box.appendChild(el);
  });
}

function clearAll() {
  Object.values(active).forEach(s => s.clear());
  document.getElementById('search').value = '';
  if (location.search) history.replaceState(null, '', location.pathname);
  buildFilters();
  applyFilters();
}

function applyFilters() {
  const q = document.getElementById('search').value.toLowerCase().trim();
  const srt = document.getElementById('srt').value;
  const res = all.filter(d => {
    if (q && !C.searchKeys.some(k => gv(d, k).toLowerCase().includes(q))) return false;
    for (const f of C.filters) {
      const sel = active[f.id];
      if (sel && sel.size && !sel.has(f.get(d))) return false;
    }
    return true;
  });
  const cmpName = (a, b) => name(a).localeCompare(name(b));
  const loc = d => gv(d, C.locSort || '');
  res.sort((a, b) => {
    switch (srt) {
      case 'nz': return -cmpName(a, b);
      case 'loc_az': return (!loc(a)) - (!loc(b)) || loc(a).localeCompare(loc(b), undefined, { numeric: true, sensitivity: 'base' }) || cmpName(a, b);
      case 'loc_za': return (!loc(a)) - (!loc(b)) || loc(b).localeCompare(loc(a), undefined, { numeric: true, sensitivity: 'base' }) || cmpName(a, b);
      case 'ha': return num(gv(a, 'Est. Height')) - num(gv(b, 'Est. Height')) || cmpName(a, b);
      case 'hd': return num(gv(b, 'Est. Height')) - num(gv(a, 'Est. Height')) || cmpName(a, b);
      default: return cmpName(a, b);
    }
  });
  render(res);
  document.getElementById('count').textContent = `Displaying ${res.length} of ${all.length} ${C.countNoun}`;
}

/* ---------- cards ---------- */
const hidden = '<span style="visibility:hidden;" class="tag"> </span>';
function render(list) {
  const g = document.getElementById('grid');
  if (!list.length) { g.innerHTML = '<div class="empty"><p>No varieties match these filters.</p></div>'; return; }
  g.innerHTML = list.map(d => {
    const i = all.indexOf(d), n = name(d), img = photo(d), credit = gv(d, 'PhotoCredit');
    const h = gv(d, 'Est. Height'), bs = gv(d, 'Bloom Size');
    const click = C.popup === false ? ' style="cursor:default"' : ` onclick="openModal(${i})"`;
    return `<div class="card"${click}>
      <div class="cphoto"><div class="cph" style="background:${cardBg(n)};${img ? 'display:none' : ''}">🌸</div>${img ? `<img class="cimg" src="${esc(img)}" alt="${esc(n)}" loading="lazy" onerror="this.style.display='none';this.previousElementSibling.style.display='flex'">` : ''}</div>
      <div class="cbody">
        <div class="cname">${esc(n)}</div>
        <div class="ctags">
          ${C.cardTop(d) || ''}
          <div class="tag-row-3">${blankish(gv(d, 'Form')) ? '' : `<span class="tag tl">${esc(gv(d, 'Form'))}</span>`}</div>
          <div class="tag-row-4">${(h || bs) ? `<div class="dim-badge"><span class="dim-lbl">Est. Height</span><span class="dim-val">${h ? esc(h) : '—'}</span></div><div class="dim-badge"><span class="dim-lbl">Bloom Size</span><span class="dim-val">${bs ? esc(bs) : '—'}</span></div>` : ''}</div>
        </div>
        <div class="card-credits">${credit ? `📸 ${esc(credit)}` : ''}</div>
        <div class="card-notes">${C.notesKey && gv(d, C.notesKey) ? notesHtml(gv(d, C.notesKey)) : ''}</div>
      </div>
    </div>`;
  }).join('');
  /* Every card has the same rows (photo, name, each tag row, credit, notes), so
     each row lines up across the cards beside it even when a field is blank. */
  const first = g.querySelector('.card');
  if (first) g.style.setProperty('--card-rows', 2 + first.querySelector('.ctags').children.length + 2);
}

/* ---------- detail popup ---------- */
function openModal(i) {
  const d = all[i]; if (!d) return;
  const img = photo(d);
  const rows = C.modalFields.map(k => [k, gv(d, k)]).filter(([, v]) => !blankish(v));
  const notes = C.notesKey ? gv(d, C.notesKey) : '';
  document.getElementById('modal').innerHTML = `
    <button class="mclose" onclick="closeModal()">✕</button>
    ${img ? `<img class="mimg" src="${esc(img)}" alt="${esc(name(d))}" style="width:100%;max-height:420px;object-fit:cover;display:block;" onerror="this.remove()">` : ''}
    <div class="mbody">
      <div class="mname">${esc(name(d))}</div>
      <div class="mgrid">${rows.map(([k, v]) => `<div><div class="ml">${esc(k)}</div><div class="mv">${esc(v)}</div></div>`).join('')}</div>
      ${notes ? `<div style="font-size:1.36rem;color:var(--muted);font-style:italic;line-height:1.6;margin-top:1rem;border-top:1px solid var(--surface2);padding-top:1rem;"><strong>${esc(C.notesKey)}:</strong><br>${notesHtml(notes)}</div>` : ''}
      ${gv(d, 'PhotoCredit') ? `<div style="font-size:1.21rem;color:#a0aab5;margin-top:.8rem;text-transform:uppercase;font-family:sans-serif;"><strong>Photo Credit:</strong> ${esc(gv(d, 'PhotoCredit'))}</div>` : ''}
    </div>`;
  document.getElementById('overlay').classList.add('open');
}
function closeModal(e) {
  if (e && e.target !== document.getElementById('overlay')) return;
  document.getElementById('overlay').classList.remove('open');
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.getElementById('overlay').classList.remove('open'); });

window.addEventListener('DOMContentLoaded', load);
