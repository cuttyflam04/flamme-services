import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resoudreProjet, trouverTest } from '../mcp/outils.js';

const projets = [
  { slug: 'manadrive', meta: { nom: 'Manadrive', dossier: 'Arcanaut' } },
  { slug: 'glance', meta: { nom: 'Glance', dossier: '' } },
];

test('resoudreProjet : par dossier, par nom sans casse, par slug', () => {
  assert.equal(resoudreProjet('arcanaut', projets).slug, 'manadrive');
  assert.equal(resoudreProjet('MANADRIVE', projets).slug, 'manadrive');
  assert.equal(resoudreProjet('glance', projets).slug, 'glance');
});

test('resoudreProjet : dernier morceau du dossier', () => {
  const ps = [{ slug: 'air-combo-neoforge', meta: { nom: 'Air Combo NeoForge', dossier: 'Mod Porting\\Air Combo' } }];
  assert.equal(resoudreProjet('Air Combo', ps).slug, 'air-combo-neoforge');
  assert.equal(resoudreProjet('Mod Porting/Air Combo', ps).slug, 'air-combo-neoforge');
});

test('resoudreProjet : nom inconnu → erreur qui liste les projets', () => {
  assert.throws(() => resoudreProjet('Zeppelin', projets), e => /Manadrive/.test(e.message) && /Glance/.test(e.message));
});

test('trouverTest : exact, puis sans casse ni accents, puis morceau unique', () => {
  const aTester = [{ texte: 'Le sort Écho rebondit' }, { texte: 'La pioche se répare' }];
  assert.equal(trouverTest('Le sort Écho rebondit', aTester).texte, 'Le sort Écho rebondit');
  assert.equal(trouverTest('le sort echo rebondit', aTester).texte, 'Le sort Écho rebondit');
  assert.equal(trouverTest('pioche', aTester).texte, 'La pioche se répare');
  assert.throws(() => trouverTest('l', aTester), /plusieurs/);
  assert.throws(() => trouverTest('dragon', aTester), /Le sort Écho rebondit/);
});
