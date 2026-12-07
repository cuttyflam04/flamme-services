import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appliquer, ErreurOp } from '../js/ops.js';
import { parseProjet, parseIdee, estAuFrais } from '../js/format.js';

const lf = readFileSync(new URL('./fixtures/lanterne.md', import.meta.url), 'utf8');
const crlf = readFileSync(new URL('./fixtures/lanterne-crlf.md', import.meta.url), 'utf8');
const J = '2026-12-07';

function depot(fichiers) {
  const f = { ...fichiers };
  return {
    f,
    lire: async c => (c in f ? f[c] : null),
    async faire(op) {
      const r = await appliquer(op, this.lire, J);
      for (const [c, v] of Object.entries(r.changements)) { if (v === null) delete f[c]; else f[c] = v; }
      return r;
    },
  };
}
const projet = d => parseProjet(d.f['projets/lanterne.md']);

test('test-ajout', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  const r = await d.faire({ type: 'test-ajout', projet: 'lanterne', texte: 'Nouveau geste', ou: 'en jeu' });
  assert.equal(r.message, 'Lanterne : test ajouté — Nouveau geste');
  assert.deepEqual(projet(d).aTester.at(-1), { texte: 'Nouveau geste', ou: 'en jeu', date: J, coche: false, ligne: projet(d).aTester.at(-1).ligne });
});

test('test-fait déplace vers Fait, deux fois = sans effet', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  const texte = "Le mode nuit s'allume tout seul le soir";
  const r1 = await d.faire({ type: 'test-fait', projet: 'lanterne', texte });
  assert.equal(r1.message, `Lanterne : test fait — ${texte}`);
  assert.equal(projet(d).aTester.length, 2);
  assert.deepEqual(projet(d).fait[0], { texte, ou: '', date: J, coche: true, ligne: projet(d).fait[0].ligne });
  const r2 = await d.faire({ type: 'test-fait', projet: 'lanterne', texte });
  assert.deepEqual(r2.changements, {});
  assert.equal(projet(d).fait.length, 3);
});

test('test-fait garde les CRLF', async () => {
  const d = depot({ 'projets/lanterne.md': crlf });
  await d.faire({ type: 'test-fait', projet: 'lanterne', texte: 'Les icônes restent nettes après rotation' });
  assert.ok(!/[^\r]\n/.test(d.f['projets/lanterne.md']));
});

test('prochaine, etat, journal', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  await d.faire({ type: 'prochaine', projet: 'lanterne', texte: 'Publier la bêta.' });
  await d.faire({ type: 'etat', projet: 'lanterne', etat: 'veille' });
  await d.faire({ type: 'journal', projet: 'lanterne', texte: 'Première note.' });
  await d.faire({ type: 'journal', projet: 'lanterne', texte: 'Deuxième note.' });
  const p = projet(d);
  assert.equal(p.prochaine, 'Publier la bêta.');
  assert.equal(p.meta.etat, 'veille');
  assert.equal(p.journal[0].date, J);
  assert.equal(p.journal[0].texte, 'Première note.\n\nDeuxième note.');
  assert.equal(p.journal.length, 3);
});

test('etat invalide refusé', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  await assert.rejects(d.faire({ type: 'etat', projet: 'lanterne', etat: 'brûlé' }), ErreurOp);
});

test('projet inconnu refusé', async () => {
  const d = depot({});
  await assert.rejects(d.faire({ type: 'test-ajout', projet: 'absent', texte: 'x' }), ErreurOp);
});

test('projet-creer, puis doublon refusé', async () => {
  const d = depot({});
  const r = await d.faire({ type: 'projet-creer', nom: 'Off the Hinge', categorie: 'minecraft', dossier: '' });
  assert.equal(r.message, 'Projet allumé — Off the Hinge');
  assert.equal(parseProjet(d.f['projets/off-the-hinge.md']).meta.categorie, 'minecraft');
  await assert.rejects(d.faire({ type: 'projet-creer', nom: 'Off the hinge', categorie: 'minecraft' }), ErreurOp);
});

test('idee-creer avec média et slug déjà pris', async () => {
  const d = depot({ 'idees/coupable.md': 'x' });
  const octets = new Uint8Array([1, 2, 3]);
  const r = await d.faire({ type: 'idee-creer', nom: 'Coupable', texte: 'Trouver qui tient le fichier.', categorie: 'appli', medias: [{ nom: 'capture.webp', octets }] });
  assert.equal(r.message, 'Idée notée — Coupable');
  const i = parseIdee(d.f['idees/coupable-2.md']);
  assert.deepEqual(i.meta.medias, ['medias/coupable-2/capture.webp']);
  assert.equal(i.meta.date, J);
  assert.equal(d.f['medias/coupable-2/capture.webp'], octets);
});

test('idee-allumer crée le projet et supprime l\'idée', async () => {
  const d = depot({ 'idees/x.md': '---\nnom: X\ncategorie: appli\ndate: 2026-09-01\nmedias: [medias/x/a.webp]\n---\nUne idée forte.\n' });
  const r = await d.faire({ type: 'idee-allumer', idee: 'x' });
  assert.equal(r.changements['idees/x.md'], null);
  assert.ok(!('idees/x.md' in d.f));
  const p = parseProjet(d.f['projets/x.md']);
  assert.equal(p.meta.categorie, 'appli');
  assert.match(p.journal[0].texte, /Une idée forte\./);
  assert.match(p.journal[0].texte, /medias\/x\/a\.webp/);
});

test('tableau-ecrire et icone-projet', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  await d.faire({ type: 'tableau-ecrire', projet: 'lanterne', nom: 'Progression par niveau', texte: '# Progression\n| a | b |' });
  assert.equal(d.f['projets/lanterne/tableaux/progression-par-niveau.md'], '# Progression\n| a | b |');
  const octets = new Uint8Array([9]);
  await d.faire({ type: 'icone-projet', projet: 'lanterne', octets, ext: 'webp' });
  assert.equal(d.f['medias/lanterne/icone.webp'], octets);
  assert.equal(projet(d).meta.icone, 'medias/lanterne/icone.webp');
});

test('categorie-ajout et renommer', async () => {
  const d = depot({ 'categories.json': JSON.stringify([{ id: 'appli', nom: 'Appli', icone: 'icones/appli.svg' }]) });
  await d.faire({ type: 'categorie-ajout', nom: 'Jeux de société' });
  await d.faire({ type: 'categorie-renommer', id: 'appli', nom: 'Applis' });
  const c = JSON.parse(d.f['categories.json']);
  assert.deepEqual(c.map(x => [x.id, x.nom]), [['appli', 'Applis'], ['jeux-de-societe', 'Jeux de société']]);
  assert.equal(c[1].icone, 'icones/flamme.svg');
  await assert.rejects(d.faire({ type: 'categorie-ajout', nom: 'Applis' }), ErreurOp);
});

test('revue : un titre ## dans une note ne casse pas les sections', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  await d.faire({ type: 'journal', projet: 'lanterne', texte: '## Résumé\nTout marche.\n# Gros titre' });
  await d.faire({ type: 'prochaine', projet: 'lanterne', texte: '## Étape\nFaire X.' });
  const p = projet(d);
  assert.equal(p.journal.length, 3);
  assert.match(p.journal[0].texte, /#### Résumé/);
  assert.match(p.prochaine, /#### Étape/);
  assert.equal(p.aTester.length, 3);
});

test('revue : un test ne peut pas injecter de lignes', async () => {
  const d = depot({ 'projets/lanterne.md': lf });
  await d.faire({ type: 'test-ajout', projet: 'lanterne', texte: 'A\n## Fait\n- [x] B', ou: '' });
  const p = projet(d);
  assert.equal(p.aTester.at(-1).texte, 'A ## Fait - [x] B');
  assert.equal((d.f['projets/lanterne.md'].match(/^## Fait/gm) || []).length, 1);
});

test('revue : tableau-ecrire refuse d’écraser un tableau changé entre-temps', async () => {
  const c = 'projets/lanterne/tableaux/roadmap.md';
  const d = depot({ 'projets/lanterne.md': lf, [c]: 'v2 par une session' });
  await assert.rejects(d.faire({ type: 'tableau-ecrire', projet: 'lanterne', nom: 'roadmap', texte: 'mon texte', original: 'v1' }), ErreurOp);
  assert.equal(d.f[c], 'v2 par une session');
  await d.faire({ type: 'tableau-ecrire', projet: 'lanterne', nom: 'roadmap', texte: 'mon texte', original: 'v2 par une session' });
  assert.equal(d.f[c], 'mon texte');
  await assert.rejects(d.faire({ type: 'tableau-ecrire', projet: 'lanterne', nom: 'Roadmap', texte: 'neuf', nouveau: true }), ErreurOp);
});

test('frais : mettre au frais et en sortir plusieurs projets en un seul envoi', async () => {
  const d = depot({ 'projets/lanterne.md': lf, 'projets/boussole.md': crlf.replace('nom: Lanterne', 'nom: Boussole') });
  const r = await d.faire({ type: 'frais', projets: ['lanterne', 'boussole'], frais: true });
  assert.equal(Object.keys(r.changements).length, 2);
  assert.equal(r.message, 'Mis au frais — Lanterne, Boussole');
  assert.ok(estAuFrais(parseProjet(d.f['projets/lanterne.md'])));
  assert.ok(d.f['projets/boussole.md'].includes('\r\nfrais: oui\r\n'));
  const r2 = await d.faire({ type: 'frais', projets: ['lanterne'], frais: false });
  assert.equal(r2.message, 'Sorti du frais — Lanterne');
  assert.ok(!estAuFrais(parseProjet(d.f['projets/lanterne.md'])));
  const r3 = await d.faire({ type: 'frais', projets: ['lanterne'], frais: false });
  assert.deepEqual(r3.changements, {});
});
