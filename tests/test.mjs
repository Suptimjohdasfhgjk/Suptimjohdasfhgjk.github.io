// Ausführen: node tests/test.mjs [pfad-zu-deflate.zip]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recipeToMarkdown, markdownToRecipe } from '../markdown.js';
import { createZip, readZip } from '../zip.js';

const recipe = {
  id: 'abc-123',
  name: 'Paprika-Hähnchen (scharf)',
  tags: ['Chicken', 'Auflauf, schnell'],
  occasions: ['Abends', 'Weihnachten'],
  servings: 4,
  ingredients: [
    { amount: '400', unit: 'g', name: 'Hähnchenbrust', note: '' },
    { amount: '2', unit: 'Stk', name: 'Paprika', note: 'rot' },
    { amount: '1,5', unit: 'EL', name: 'Olivenöl', note: '' },
    { amount: '', unit: '', name: 'Salz', note: 'nach Geschmack' },
    { amount: '2', unit: '', name: 'große Zwiebeln', note: '' },
    { amount: '1', unit: 'Packung', name: 'Sahne', note: '' },
    { amount: '1', unit: 'Becher', name: 'Joghurt', note: '' },
    { amount: '2', unit: 'Flocke', name: 'Butter', note: '' },
  ],
  steps: [
    { text: 'Ofen vorheizen.', minutes: 10, devices: ['Ofen'] },
    { text: 'Gemüse schneiden.\nAlles mischen.', minutes: null, devices: [] },
    { text: 'Im Airfryer garen.', minutes: 18, devices: ['Airfryer', 'Mein Gerät'] },
  ],
  order: 3,
  created: '2026-12-01T10:00:00.000Z',
  updated: '2026-12-02T10:00:00.000Z',
};

const md = recipeToMarkdown(recipe, ['bild-1.jpg']);
const back = markdownToRecipe(md);
const { imageNames, ...rest } = back;
assert.deepEqual(rest, recipe);
assert.deepEqual(imageNames, ['bild-1.jpg']);
console.log('✓ Markdown Hin- und Rückweg');

const files = [
  { name: 'Rezepte/a/rezept.md', data: new TextEncoder().encode(md) },
  { name: 'Rezepte/a/bild-1.jpg', data: new Uint8Array([1, 2, 3, 255]) },
];
const unzipped = await readZip(createZip(files));
assert.deepEqual(unzipped.map(f => f.name), files.map(f => f.name));
assert.deepEqual(unzipped[1].data, files[1].data);
console.log('✓ ZIP Hin- und Rückweg');

if (process.argv[2]) {
  const ext = await readZip(new Blob([readFileSync(process.argv[2])]));
  assert.equal(new TextDecoder().decode(ext[0].data), 'hallo deflate '.repeat(50));
  console.log('✓ Fremde ZIP mit deflate gelesen');
}
