import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  slugify, parseProjet, parseIdee, ecrireIdee, nouveauProjet,
  retirerLigne, ajouterDansSection, remplacerSection, changerMeta, ligneTest,
} from '../js/format.js';

const lf = readFileSync(new URL('./fixtures/lanterne.md', import.meta.url), 'utf8');
const crlf = readFileSync(new URL('./fixtures/lanterne-crlf.md', import.meta.url), 'utf8');

test('slugify', () => {
  assert.equal(slugify('Dire Hound Domination'), 'dire-hound-domination');
  assert.equal(slugify("Élan d'eau"), 'elan-d-eau');
});

test('parseProjet lit méta, tests, faits, journal', () => {
  const p = parseProjet(lf);
  assert.equal(p.meta.nom, 'Lanterne');
  assert.equal(p.meta.etat, 'feu');
  assert.equal(p.meta.dossier, 'Lanterne-App');
  assert.equal(p.prochaine, 'Brancher le mode nuit sur le capteur de lumière.');
  assert.equal(p.aTester.length, 3);
  assert.equal(p.fait.length, 2);
  assert.deepEqual(p.aTester[0], { texte: "Le mode nuit s'allume tout seul le soir", ou: 'sur téléphone', date: '2026-11-20', coche: false, ligne: p.aTester[0].ligne });
  assert.equal(p.aTester[1].texte, 'Glisser vers le haut · puis vers le bas ferme la fiche');
  assert.equal(p.aTester[1].ou, 'en jeu');
  assert.equal(p.aTester[2].date, '');
  assert.equal(p.aTester[2].ou, '');
  assert.equal(p.aTester[2].texte, 'Les icônes restent nettes après rotation');
  assert.deepEqual(p.journal.map(j => j.date), ['2026-12-01', '2026-11-20']);
  assert.equal(p.journal[0].texte, 'Le geste de fermeture est codé, reste à le sentir en main.');
});

test('parseProjet identique en CRLF', () => {
  const a = parseProjet(lf), b = parseProjet(crlf);
  assert.deepEqual(b.aTester.map(t => t.texte), a.aTester.map(t => t.texte));
  assert.equal(b.prochaine, a.prochaine);
});

test('fichier sans section À tester', () => {
  const p = parseProjet('---\nnom: X\n---\n\n## Journal\n');
  assert.deepEqual(p.aTester, []);
  assert.equal(p.prochaine, '');
});

const lignes = s => s.split('\r\n');

test('éditions en CRLF : CRLF gardés, autres lignes intactes', () => {
  const p = parseProjet(crlf);
  const sans = retirerLigne(crlf, p.aTester[0].ligne);
  const res = ajouterDansSection(sans, 'Fait', '- [x] Truc · 2026-12-07', { enTete: true });
  assert.ok(!/[^\r]\n/.test(res), 'aucun LF seul');
  const avant = lignes(crlf), apres = lignes(res);
  assert.equal(apres.length, avant.length);
  assert.ok(!apres.includes(avant[p.aTester[0].ligne]));
  assert.ok(apres.includes('- [x] Truc · 2026-12-07'));
  for (const l of avant) if (l !== avant[p.aTester[0].ligne]) assert.ok(apres.includes(l), l);
});

test('Notes libres intactes après chaque édition', () => {
  const note = '## Notes libres\nNe pas oublier : la lampe du salon répond en retard.';
  for (const r of [
    retirerLigne(lf, parseProjet(lf).aTester[1].ligne),
    ajouterDansSection(lf, 'À tester', '- [ ] Nouveau'),
    ajouterDansSection(lf, 'Journal', '### 2026-12-07\nUne note.', { enTete: true }),
    remplacerSection(lf, 'Prochaine étape', 'Autre chose.'),
    changerMeta(lf, 'etat', 'veille'),
  ]) assert.ok(r.includes(note));
});

test('ajouterDansSection crée la section si absente', () => {
  const r = ajouterDansSection('---\nnom: X\n---\n', 'À tester', '- [ ] A');
  assert.deepEqual(parseProjet(r).aTester.map(t => t.texte), ['A']);
});

test('ajouterDansSection en fin de section va avant la section suivante', () => {
  const r = ajouterDansSection(lf, 'À tester', '- [ ] Quatrième');
  const p = parseProjet(r);
  assert.equal(p.aTester.at(-1).texte, 'Quatrième');
  assert.equal(p.fait.length, 2);
});

test('remplacerSection et changerMeta', () => {
  assert.equal(parseProjet(remplacerSection(lf, 'prochaine etape', 'Autre chose.')).prochaine, 'Autre chose.');
  const m = changerMeta(lf, 'etat', 'veille');
  assert.equal(parseProjet(m).meta.etat, 'veille');
  assert.equal(parseProjet(changerMeta(lf, 'icone', 'medias/lanterne/icone.webp')).meta.icone, 'medias/lanterne/icone.webp');
});

test('ligneTest', () => {
  assert.equal(ligneTest({ texte: 'A', ou: 'en jeu', date: '2026-12-07', coche: false }), '- [ ] A · en jeu · 2026-12-07');
  assert.equal(ligneTest({ texte: 'A', ou: '', date: '2026-12-07', coche: true }), '- [x] A · 2026-12-07');
});

test('idée aller-retour', () => {
  const x = '---\nnom: Coupable invisible\ncategorie: appli\ndate: 2026-09-19\nmedias: [medias/coupable-invisible/a.webp, medias/coupable-invisible/b.webm]\n---\nLe fichier refuse d\'être supprimé.\n';
  const i = parseIdee(x);
  assert.equal(i.meta.nom, 'Coupable invisible');
  assert.deepEqual(i.meta.medias, ['medias/coupable-invisible/a.webp', 'medias/coupable-invisible/b.webm']);
  assert.equal(i.corps, "Le fichier refuse d'être supprimé.\n");
  assert.equal(ecrireIdee(i), x);
});

test('nouveauProjet', () => {
  const p = parseProjet(nouveauProjet({ nom: 'Neuf', categorie: 'skyrim', etat: 'feu', dossier: '', icone: '' }));
  assert.equal(p.meta.nom, 'Neuf');
  assert.equal(p.meta.categorie, 'skyrim');
  assert.deepEqual(p.aTester, []);
});
