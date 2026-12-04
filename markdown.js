// Rezept <-> Markdown. Das Format ist bewusst gut lesbar und lässt sich verlustfrei zurücklesen.

export const UNITS = ['g', 'kg', 'ml', 'l', 'cl', 'EL', 'TL', 'Msp', 'Prise', 'Stk', 'Zehe', 'Scheibe', 'Flocke', 'Bund', 'Dose', 'Becher', 'Packung', 'Tasse'];

const AMOUNT = /^([\d½¼¾⅓⅔]+(?:[.,/–-]\d+)?)\s+/;

export function recipeToMarkdown(r, imageNames) {
  const devices = devicesOf(r);
  const fm = [
    ['id', r.id],
    ['name', r.name],
    ['tags', r.tags],
    ['anlass', r.occasions],
    ['portionen', r.servings ?? null],
    ['geraete', devices],
    ['bilder', imageNames],
    ['reihenfolge', r.order ?? null],
    ['erstellt', r.created],
    ['geaendert', r.updated],
  ].map(([k, v]) => `${k}: ${JSON.stringify(v)}`);

  const ingredients = r.ingredients.map(i => {
    const head = [i.amount, i.unit, i.name].filter(Boolean).join(' ');
    return `- ${head}${i.note ? ` (${i.note})` : ''}`;
  });

  const steps = r.steps.map((s, n) => {
    const meta = [s.minutes ? `${s.minutes} min` : '', ...s.devices].filter(Boolean).join(' · ');
    const text = s.text.trim().split('\n').join('\n   ');
    return `${n + 1}. ${text}${meta ? ` _(${meta})_` : ''}`;
  });

  return [
    '---', ...fm, '---', '',
    `# ${r.name}`, '',
    '## Zutaten', '', ...ingredients, '',
    '## Zubereitung', '', ...steps, '',
  ].join('\n');
}

export function markdownToRecipe(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const fm = {};
  let i = 0;
  if (lines[0] === '---') {
    for (i = 1; i < lines.length && lines[i] !== '---'; i++) {
      const m = lines[i].match(/^(\w+):\s*(.*)$/);
      if (!m) continue;
      try { fm[m[1]] = JSON.parse(m[2]); } catch { fm[m[1]] = m[2]; }
    }
    i++;
  }

  const ingredients = [];
  const steps = [];
  let section = '';
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('## ')) { section = line.slice(3).trim().toLowerCase(); continue; }
    if (section === 'zutaten' && line.startsWith('- ')) ingredients.push(parseIngredient(line.slice(2)));
    if (section === 'zubereitung') {
      const m = line.match(/^\d+\.\s+(.*)$/);
      if (m) steps.push([m[1]]);
      else if (line.startsWith('   ') && steps.length) steps[steps.length - 1].push(line.slice(3));
    }
  }

  const now = new Date().toISOString();
  return {
    id: fm.id || crypto.randomUUID(),
    name: fm.name || (md.match(/^# (.+)$/m) || [])[1] || 'Ohne Namen',
    tags: Array.isArray(fm.tags) ? fm.tags : [],
    occasions: Array.isArray(fm.anlass) ? fm.anlass : [],
    servings: typeof fm.portionen === 'number' ? fm.portionen : null,
    ingredients,
    steps: steps.map(parts => parseStep(parts.join('\n'))),
    imageNames: Array.isArray(fm.bilder) ? fm.bilder : [],
    order: typeof fm.reihenfolge === 'number' ? fm.reihenfolge : null,
    created: fm.erstellt || now,
    updated: fm.geaendert || now,
  };
}

function parseIngredient(s) {
  const ing = { amount: '', unit: '', name: '', note: '' };
  const note = s.match(/\s*\(([^()]*)\)\s*$/);
  if (note) { ing.note = note[1]; s = s.slice(0, note.index); }
  const amount = s.match(AMOUNT);
  if (amount) { ing.amount = amount[1]; s = s.slice(amount[0].length); }
  const word = s.split(' ')[0];
  if (UNITS.includes(word) && s.includes(' ')) { ing.unit = word; s = s.slice(word.length + 1); }
  ing.name = s.trim();
  return ing;
}

function parseStep(text) {
  const step = { text, minutes: null, devices: [] };
  const meta = text.match(/\s*_\(([^)]*)\)_\s*$/);
  if (!meta) return step;
  step.text = text.slice(0, meta.index);
  for (const part of meta[1].split(' · ')) {
    const min = part.match(/^(\d+)\s*min$/);
    if (min) step.minutes = Number(min[1]);
    else if (part.trim()) step.devices.push(part.trim());
  }
  return step;
}

export function devicesOf(r) {
  return [...new Set(r.steps.flatMap(s => s.devices))];
}

export function totalMinutes(r) {
  return r.steps.reduce((sum, s) => sum + (s.minutes || 0), 0);
}

export function slug(s) {
  return s.toLowerCase()
    .replace(/[äöüß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c]))
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'rezept';
}
