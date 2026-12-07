import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProjet } from '../js/format.js';
import { contexteProjet, contexteTout, contexteIcone } from '../js/contexte.js';

const p = { ...parseProjet(readFileSync(new URL('./fixtures/lanterne.md', import.meta.url), 'utf8')), slug: 'lanterne' };
const cats = [{ id: 'appli', nom: 'Appli' }];
const idees = [{ slug: 'x', meta: { nom: 'Lampe qui parle', categorie: 'appli' }, corps: '' }, { slug: 'y', meta: { nom: 'Mod de dragons', categorie: 'skyrim' }, corps: '' }];

test('contexteProjet', () => {
  const t = contexteProjet(p, idees, cats);
  assert.match(t, /^Voici l'état d'un de mes projets/);
  assert.ok(t.includes('Brancher le mode nuit sur le capteur de lumière.'));
  for (const x of p.aTester) assert.ok(t.includes(x.texte));
  assert.ok(t.includes('Lampe qui parle'));
  assert.ok(!t.includes('Mod de dragons'));
  assert.ok(!t.includes('Notes libres'));
  assert.ok(t.includes('Appli'));
});

test('contexteTout couvre chaque projet', () => {
  const t = contexteTout([p, { ...p, slug: 'b', meta: { ...p.meta, nom: 'Boussole' } }], idees, cats);
  assert.ok(t.includes('Lanterne') && t.includes('Boussole'));
  assert.ok(t.includes('Mod de dragons'));
});

test('contexteIcone', () => {
  const t = contexteIcone(p, cats);
  assert.ok(t.includes('#FF4A10') && t.includes('#2536FF') && t.includes('512'));
});
