import * as db from './store.js';
import { UNITS, recipeToMarkdown, markdownToRecipe, devicesOf, totalMinutes, slug } from './markdown.js';
import { createZip, readZip } from './zip.js';

const PRESET_TAGS = ['Suppe', 'Auflauf', 'Pasta', 'Lasagne', 'Chicken', 'Rind', 'Fisch', 'Vegetarisch', 'Vegan',
  'Salat', 'Frühstück', 'Dessert', 'Backen', 'Snack', 'Schnell', 'Meal Prep'];
const PRESET_DEVICES = ['Ofen', 'Herd', 'Airfryer', 'Pfanne', 'Topf', 'Mikrowelle', 'Mixer', 'Grill', 'Wok', 'Küchenmaschine'];

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const pickImages = document.getElementById('pick-images');
const pickBackup = document.getElementById('pick-backup');

let recipes = [];
let draft = null;
let backupFile = null;
let listScroll = 0;
const filter = { q: '', tags: new Set(), devices: new Set() };

// ---------- Helfer ----------

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  box: svg('<path d="M21 8v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8M2 4h20v4H2zM10 12h4"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  people: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  pot: svg('<path d="M4 10h16v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM2 10h2M20 10h2M9 6V4M15 6V4M12 6V3"/>'),
  camera: svg('<path d="M3 8a1 1 0 0 1 1-1h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><circle cx="12" cy="13" r="3.5"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
};

const urls = new WeakMap();
const url = blob => { if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob); };
const fmtTime = m => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
const uniq = list => {
  const seen = new Set();
  return list.filter(x => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
};
const has = (list, v) => list.some(x => x.toLowerCase() === v.toLowerCase());
const allTags = () => uniq([...PRESET_TAGS, ...recipes.flatMap(r => r.tags)]);
const allDevices = () => uniq([...PRESET_DEVICES, ...recipes.flatMap(devicesOf), ...(draft ? devicesOf(draft) : [])]);
const ext = blob => ({ 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg');
const mime = name => ({ png: 'image/png', webp: 'image/webp', heic: 'image/heic' }[name.split('.').pop().toLowerCase()] || 'image/jpeg');

const SOFT = ['#e9dcc9', '#dfe5d3', '#e6d4d0', '#d5dde6', '#e8e0c4', '#dcd6e6'];
const tint = s => SOFT[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % SOFT.length];

async function load() {
  recipes = (await db.getAll()).sort((a, b) => b.updated.localeCompare(a.updated));
}

// ---------- Routing ----------

function route() {
  const [view, id] = location.hash.slice(1).split('/');
  if (view === 'r') return renderDetail(recipes.find(r => r.id === id));
  if (view === 'edit' || view === 'new') return startEdit(id);
  renderList();
}

// ---------- Liste ----------

function renderList() {
  draft = null;
  const tags = uniq(recipes.flatMap(r => r.tags));
  const devices = uniq(recipes.flatMap(devicesOf));
  const chip = (v, kind, on) => `<button class="chip${on ? ' on' : ''}" data-act="filter" data-kind="${kind}" data-v="${h(v)}">${kind === 'devices' ? ICON.pot : ''}${h(v)}</button>`;

  app.innerHTML = `
    <header class="top">
      <h1>Rezepte</h1>
      <button class="icon-btn" data-act="backup" aria-label="Backup">${ICON.box}</button>
    </header>
    ${needsBackup() ? `<button class="banner" data-act="backup"><span>Deine Rezepte sind noch nicht gesichert.</span><b>Backup</b></button>` : ''}
    ${recipes.length ? `
      <label class="search">${ICON.search}<input type="search" id="q" placeholder="Rezepte, Zutaten, Tags …" value="${h(filter.q)}" autocomplete="off"></label>
      ${tags.length + devices.length ? `<div class="chips scroll">
        ${tags.map(t => chip(t, 'tags', filter.tags.has(t))).join('')}
        ${tags.length && devices.length ? '<span class="sep"></span>' : ''}
        ${devices.map(d => chip(d, 'devices', filter.devices.has(d))).join('')}
      </div>` : ''}` : ''}
    <div id="grid"></div>
    <a class="fab" href="#new" aria-label="Neues Rezept">${ICON.plus}</a>`;
  renderGrid();
  scrollTo(0, listScroll);
}

function matches(r) {
  const tags = r.tags.map(t => t.toLowerCase());
  const devs = devicesOf(r).map(d => d.toLowerCase());
  if ([...filter.tags].some(t => !tags.includes(t.toLowerCase()))) return false;
  if ([...filter.devices].some(d => !devs.includes(d.toLowerCase()))) return false;
  const text = [r.name, ...tags, ...devs, ...r.ingredients.flatMap(i => [i.name, i.note])].join(' ').toLowerCase();
  return filter.q.toLowerCase().split(/\s+/).every(w => text.includes(w));
}

function renderGrid() {
  const grid = document.getElementById('grid');
  if (!recipes.length) {
    grid.innerHTML = `<div class="empty"><div class="empty-icon">${ICON.pot}</div><p>Noch keine Rezepte.</p><p class="muted">Tippe auf + und leg dein erstes an.</p></div>`;
    return;
  }
  const list = recipes.filter(matches);
  grid.className = list.length ? 'grid' : '';
  grid.innerHTML = list.length ? list.map(r => {
    const min = totalMinutes(r);
    const sub = [min ? fmtTime(min) : '', r.tags[0] || ''].filter(Boolean).join(' · ');
    return `<a class="card" href="#r/${r.id}">
      <div class="thumb" style="background:${tint(r.name)}">${r.images[0] ? `<img src="${url(r.images[0])}" alt="" loading="lazy">` : `<span>${h(r.name[0])}</span>`}</div>
      <h3>${h(r.name)}</h3>${sub ? `<p>${h(sub)}</p>` : ''}
    </a>`;
  }).join('') : `<div class="empty"><p class="muted">Nichts gefunden.</p></div>`;
}

function needsBackup() {
  if (!recipes.length) return false;
  const last = localStorage.lastBackup;
  if (!last) return true;
  return recipes.some(r => r.updated > last) && Date.now() - new Date(last) > 7 * 864e5;
}

// ---------- Detail ----------

function renderDetail(r) {
  if (!r) return location.replace('#');
  const min = totalMinutes(r);
  const devs = devicesOf(r);
  const fact = (icon, value, label) => `<div class="fact">${icon}<div><b>${h(value)}</b><span>${label}</span></div></div>`;

  app.innerHTML = `
    <nav class="bar"><a href="#" class="link back">${ICON.back}Rezepte</a><a href="#edit/${r.id}" class="link">Bearbeiten</a></nav>
    ${r.images.length ? `<div class="gallery">${r.images.map(b => `<img src="${url(b)}" alt="">`).join('')}</div>` : ''}
    <article class="recipe">
      <h1>${h(r.name)}</h1>
      ${r.tags.length ? `<div class="chips">${r.tags.map(t => `<span class="chip">${h(t)}</span>`).join('')}</div>` : ''}
      ${min || r.servings || devs.length ? `<div class="facts">
        ${min ? fact(ICON.clock, fmtTime(min), 'Zeit') : ''}
        ${r.servings ? fact(ICON.people, r.servings, r.servings === 1 ? 'Portion' : 'Portionen') : ''}
        ${devs.length ? fact(ICON.pot, devs.join(', '), devs.length === 1 ? 'Gerät' : 'Geräte') : ''}
      </div>` : ''}
      ${r.ingredients.length ? `<h2>Zutaten</h2><ul class="ingredients">${r.ingredients.map(i => `
        <li><span class="amt">${h([i.amount, i.unit].filter(Boolean).join(' '))}</span>
        <span>${h(i.name)}${i.note ? ` <em>${h(i.note)}</em>` : ''}</span></li>`).join('')}</ul>` : ''}
      ${r.steps.length ? `<h2>Zubereitung</h2><ol class="steps">${r.steps.map((s, n) => `
        <li><span class="num">${n + 1}</span><div>
          <p>${h(s.text).replace(/\n/g, '<br>')}</p>
          ${s.minutes || s.devices.length ? `<div class="step-meta">
            ${s.minutes ? `<span>${ICON.clock}${fmtTime(s.minutes)}</span>` : ''}
            ${s.devices.map(d => `<span>${ICON.pot}${h(d)}</span>`).join('')}
          </div>` : ''}
        </div></li>`).join('')}</ol>` : ''}
    </article>`;
  scrollTo(0, 0);
}

// ---------- Bearbeiten ----------

const blankIngredient = () => ({ amount: '', unit: '', name: '', note: '' });
const blankStep = () => ({ text: '', minutes: null, devices: [] });

function startEdit(id) {
  const r = id && recipes.find(x => x.id === id);
  draft = r ? structuredClone(r) : {
    id: crypto.randomUUID(), name: '', tags: [], servings: null, images: [],
    ingredients: [blankIngredient()], steps: [blankStep()], created: null, updated: null,
  };
  renderEditor();
  scrollTo(0, 0);
}

function renderEditor(focusId) {
  const isNew = !recipes.some(r => r.id === draft.id);
  const ingNames = uniq(recipes.flatMap(r => r.ingredients.map(i => i.name)));

  app.innerHTML = `
    <nav class="bar sticky"><button class="link" data-act="cancel">Abbrechen</button>
      <span class="bar-title">${isNew ? 'Neues Rezept' : 'Bearbeiten'}</span>
      <button class="link strong" data-act="save">Sichern</button></nav>
    <form class="editor">
      <div class="photos">
        ${draft.images.map((b, i) => `<div class="photo"><img src="${url(b)}" alt=""><button type="button" class="rm-photo" data-act="rm-img" data-i="${i}" aria-label="Foto entfernen">${ICON.x}</button></div>`).join('')}
        <button type="button" class="photo add" data-act="add-img">${ICON.camera}<span>Foto</span></button>
      </div>

      <input class="title-input" data-bind="name" placeholder="Name des Rezepts" value="${h(draft.name)}">
      <label class="inline-field">${ICON.people}<span>Portionen</span>
        <input type="number" inputmode="numeric" min="1" data-bind="servings" value="${draft.servings ?? ''}" placeholder="–"></label>

      <h2>Tags</h2>
      ${draft.tags.length ? `<div class="chips">${draft.tags.map((t, i) => `<button type="button" class="chip on" data-act="rm-tag" data-i="${i}">${h(t)}<i>${ICON.x}</i></button>`).join('')}</div>` : ''}
      <label class="search small">${ICON.search}<input id="tag-input" placeholder="Tag suchen oder neu anlegen" autocomplete="off" enterkeyhint="done"></label>
      <div id="tag-suggest" class="chips"></div>

      <h2>Zutaten</h2>
      ${draft.ingredients.map((ing, i) => `
        <div class="ing-row">
          <input class="amt" inputmode="decimal" placeholder="Menge" data-bind="ingredients.${i}.amount" value="${h(ing.amount)}">
          <select data-bind="ingredients.${i}.unit" aria-label="Einheit">
            <option value="">–</option>${UNITS.map(u => `<option${u === ing.unit ? ' selected' : ''}>${u}</option>`).join('')}
          </select>
          <input placeholder="Zutat" list="ing-names" data-bind="ingredients.${i}.name" value="${h(ing.name)}">
          <button type="button" class="rm" data-act="rm-ing" data-i="${i}" aria-label="Zutat entfernen">${ICON.x}</button>
          <input class="note" placeholder="Info, z. B. rot, gehackt, TK" data-bind="ingredients.${i}.note" value="${h(ing.note)}">
        </div>`).join('')}
      <datalist id="ing-names">${ingNames.map(n => `<option value="${h(n)}">`).join('')}</datalist>
      <button type="button" class="add-row" data-act="add-ing">${ICON.plus}Zutat</button>

      <h2>Zubereitung</h2>
      ${draft.steps.map((s, i) => `
        <div class="step-edit">
          <div class="step-head">
            <span class="num">${i + 1}</span>
            <label class="minutes">${ICON.clock}<input type="number" inputmode="numeric" min="0" placeholder="0" data-bind="steps.${i}.minutes" value="${s.minutes ?? ''}">min</label>
            <button type="button" class="rm" data-act="rm-step" data-i="${i}" aria-label="Schritt entfernen">${ICON.x}</button>
          </div>
          <textarea rows="2" placeholder="Was ist zu tun?" data-bind="steps.${i}.text">${h(s.text)}</textarea>
          <div class="chips scroll">
            ${allDevices().map(d => `<button type="button" class="chip${has(s.devices, d) ? ' on' : ''}" data-act="toggle-dev" data-i="${i}" data-v="${h(d)}">${h(d)}</button>`).join('')}
            <button type="button" class="chip ghost" data-act="new-dev" data-i="${i}">${ICON.plus}Gerät</button>
          </div>
        </div>`).join('')}
      <button type="button" class="add-row" data-act="add-step">${ICON.plus}Schritt</button>

      ${isNew ? '' : `<button type="button" class="danger" data-act="delete">Rezept löschen</button>`}
    </form>`;
  renderTagSuggestions();
  if (focusId) document.getElementById(focusId)?.focus();
}

function renderTagSuggestions() {
  const input = document.getElementById('tag-input');
  const q = input.value.trim();
  const options = allTags().filter(t => !has(draft.tags, t) && t.toLowerCase().includes(q.toLowerCase())).slice(0, 14);
  const create = q && !has(allTags(), q) ? `<button type="button" class="chip ghost" data-act="add-tag" data-v="${h(q)}">${ICON.plus}„${h(q)}“ anlegen</button>` : '';
  document.getElementById('tag-suggest').innerHTML = create + options.map(t => `<button type="button" class="chip" data-act="add-tag" data-v="${h(t)}">${h(t)}</button>`).join('');
}

function addTag(v) {
  v = v.trim();
  if (!v) return;
  const existing = allTags().find(t => t.toLowerCase() === v.toLowerCase());
  if (!has(draft.tags, v)) draft.tags.push(existing || v);
  renderEditor('tag-input');
}

function bind(el) {
  const path = el.dataset.bind.split('.');
  const key = path.pop();
  const target = path.reduce((o, k) => o[k], draft);
  target[key] = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
}

async function resize(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
}

async function save() {
  const now = new Date().toISOString();
  const r = {
    ...draft,
    name: draft.name.trim(),
    ingredients: draft.ingredients.filter(i => i.name.trim()).map(i => ({ ...i, amount: i.amount.trim(), name: i.name.trim(), note: i.note.trim() })),
    steps: draft.steps.filter(s => s.text.trim()).map(s => ({ ...s, text: s.text.trim() })),
    created: draft.created || now,
    updated: now,
  };
  if (!r.name) return alert('Bitte gib dem Rezept einen Namen.');
  const isNew = !recipes.some(x => x.id === r.id);
  await db.put(r);
  await load();
  if (isNew) location.replace(`#r/${r.id}`);
  else history.back();
}

function leave() {
  if (history.length > 1) history.back();
  else location.replace('#');
}

// ---------- Backup ----------

async function buildBackup() {
  const enc = new TextEncoder();
  const files = [];
  for (const r of recipes) {
    const dir = `Rezepte/${slug(r.name)}-${r.id.slice(0, 4)}`;
    const names = r.images.map((b, i) => `bild-${i + 1}.${ext(b)}`);
    files.push({ name: `${dir}/rezept.md`, data: enc.encode(recipeToMarkdown(r, names)) });
    for (let i = 0; i < names.length; i++) {
      files.push({ name: `${dir}/${names[i]}`, data: new Uint8Array(await r.images[i].arrayBuffer()) });
    }
  }
  return new File([createZip(files)], 'rezepte-backup.zip', { type: 'application/zip' });
}

async function openBackup() {
  const last = localStorage.lastBackup;
  sheet.innerHTML = `
    <div class="sheet-head"><h2>Backup</h2><button class="link strong" data-act="close">Fertig</button></div>
    <p class="muted">Deine Rezepte sind nur auf diesem Gerät gespeichert. Sichere sie ab und zu als Datei, am besten in iCloud Drive.</p>
    <button class="btn primary" id="export-btn" data-act="export" disabled>Backup wird vorbereitet …</button>
    <button class="btn" data-act="import">Backup laden</button>
    <p class="muted small">Letztes Backup: ${last ? new Date(last).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'noch nie'}</p>`;
  sheet.showModal();
  backupFile = null;
  backupFile = await buildBackup();
  const btn = document.getElementById('export-btn');
  btn.disabled = !recipes.length;
  btn.textContent = recipes.length ? `Backup speichern (${recipes.length} ${recipes.length === 1 ? 'Rezept' : 'Rezepte'})` : 'Noch nichts zu sichern';
}

async function exportBackup() {
  try {
    if (navigator.canShare?.({ files: [backupFile] })) {
      await navigator.share({ files: [backupFile] });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(backupFile);
      a.download = backupFile.name;
      a.click();
    }
    localStorage.lastBackup = new Date().toISOString();
    sheet.close();
    route();
  } catch (e) {
    if (e.name !== 'AbortError') alert(`Backup fehlgeschlagen: ${e.message}`);
  }
}

async function importBackup(fileList) {
  const entries = [];
  for (const f of fileList) {
    if (f.name.toLowerCase().endsWith('.zip')) entries.push(...await readZip(f));
    else entries.push({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
  }
  const byName = new Map(entries.map(e => [e.name, e.data]));
  const dec = new TextDecoder();
  const found = [];
  for (const e of entries) {
    if (!e.name.toLowerCase().endsWith('.md') || e.name.includes('__MACOSX/')) continue;
    const dir = e.name.slice(0, e.name.lastIndexOf('/') + 1);
    const { imageNames, ...r } = markdownToRecipe(dec.decode(e.data));
    r.images = imageNames.filter(n => byName.has(dir + n)).map(n => new Blob([byName.get(dir + n)], { type: mime(n) }));
    found.push(r);
  }
  if (!found.length) return alert('In der Datei wurden keine Rezepte gefunden.');
  const replaced = found.filter(r => recipes.some(x => x.id === r.id)).length;
  const msg = `${found.length} ${found.length === 1 ? 'Rezept' : 'Rezepte'} laden?` +
    (replaced ? `\n${replaced} davon ${replaced === 1 ? 'ist' : 'sind'} schon vorhanden und ${replaced === 1 ? 'wird' : 'werden'} ersetzt.` : '');
  if (!confirm(msg)) return;
  for (const r of found) await db.put(r);
  await load();
  sheet.close();
  route();
}

// ---------- Ereignisse ----------

app.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) {
    if (e.target.closest('.card')) listScroll = scrollY;
    return;
  }
  const i = Number(el.dataset.i);
  const v = el.dataset.v;
  switch (el.dataset.act) {
    case 'backup': return openBackup();
    case 'filter': {
      const set = filter[el.dataset.kind];
      set.has(v) ? set.delete(v) : set.add(v);
      listScroll = scrollY;
      return renderList();
    }
    case 'cancel': return leave();
    case 'save': return save();
    case 'delete':
      if (!confirm(`„${draft.name}“ wirklich löschen?`)) return;
      await db.remove(draft.id);
      await load();
      return location.replace('#');
    case 'add-img': return pickImages.click();
    case 'rm-img': draft.images.splice(i, 1); return renderEditor();
    case 'add-tag': return addTag(v);
    case 'rm-tag': draft.tags.splice(i, 1); return renderEditor();
    case 'add-ing': draft.ingredients.push(blankIngredient()); return renderEditor();
    case 'rm-ing': draft.ingredients.splice(i, 1); return renderEditor();
    case 'add-step': draft.steps.push(blankStep()); return renderEditor();
    case 'rm-step': draft.steps.splice(i, 1); return renderEditor();
    case 'toggle-dev': {
      const devs = draft.steps[i].devices;
      const at = devs.findIndex(d => d.toLowerCase() === v.toLowerCase());
      at >= 0 ? devs.splice(at, 1) : devs.push(v);
      return renderEditor();
    }
    case 'new-dev': {
      const name = prompt('Welches Gerät?')?.trim();
      if (name && !has(draft.steps[i].devices, name)) draft.steps[i].devices.push(name);
      return renderEditor();
    }
  }
});

app.addEventListener('input', e => {
  if (e.target.id === 'q') { filter.q = e.target.value; renderGrid(); }
  else if (e.target.id === 'tag-input') renderTagSuggestions();
  else if (e.target.dataset.bind) bind(e.target);
});
app.addEventListener('change', e => { if (e.target.tagName === 'SELECT') bind(e.target); });
app.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'tag-input') { e.preventDefault(); addTag(e.target.value); }
});
app.addEventListener('submit', e => e.preventDefault());

sheet.addEventListener('click', e => {
  if (e.target === sheet) return sheet.close();
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'close') sheet.close();
  if (act === 'export' && backupFile) exportBackup();
  if (act === 'import') pickBackup.click();
});

pickImages.addEventListener('change', async () => {
  for (const f of pickImages.files) {
    try { draft.images.push(await resize(f)); } catch { alert(`„${f.name}“ konnte nicht geladen werden.`); }
  }
  pickImages.value = '';
  renderEditor();
});

pickBackup.addEventListener('change', async () => {
  try { await importBackup(pickBackup.files); } catch (e) { alert(`Import fehlgeschlagen: ${e.message}`); }
  pickBackup.value = '';
});

window.addEventListener('hashchange', route);

// ---------- Start ----------

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
await load();
route();
