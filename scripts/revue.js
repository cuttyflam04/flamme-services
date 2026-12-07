// Construit maquette/revue.html : la page de relecture de l'import, avant tout envoi sur GitHub.
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { parseProjet, parseIdee } from '../js/format.js';

const D = 'donnees';
const MIME = { png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const uri = p => existsSync(join(D, p)) ? `data:${MIME[extname(p).slice(1).toLowerCase()]};base64,${readFileSync(join(D, p)).toString('base64')}` : '';
const cats = JSON.parse(readFileSync(join(D, 'categories.json'), 'utf8'));
const nomCat = id => cats.find(c => c.id === id)?.nom || id;
const extrait = t => t.split(/\r?\n/).filter(l => l.trim() && !/^---/.test(l)).slice(0, 4).join('\n').slice(0, 320);

const projets = readdirSync(join(D, 'projets')).filter(f => f.endsWith('.md')).map(f => {
  const slug = f.slice(0, -3);
  const p = parseProjet(readFileSync(join(D, 'projets', f), 'utf8'));
  const dt = join(D, 'projets', slug, 'tableaux');
  const tableaux = existsSync(dt) ? readdirSync(dt).map(t => ({ nom: t.slice(0, -3), extrait: extrait(readFileSync(join(dt, t), 'utf8')) })) : [];
  return {
    slug, nom: p.meta.nom, cat: nomCat(p.meta.categorie), etat: p.meta.etat, icone: p.meta.icone ? uri(p.meta.icone) : '',
    prochaine: p.prochaine, tests: p.aTester.map(t => ({ texte: t.texte, ou: t.ou, date: t.date })),
    fait: p.fait.length, journal: p.journal[0]?.texte || '', tableaux,
  };
}).sort((a, b) => b.tests.length - a.tests.length);

const idees = readdirSync(join(D, 'idees')).map(f => {
  const i = parseIdee(readFileSync(join(D, 'idees', f), 'utf8'));
  return { slug: f.slice(0, -3), nom: i.meta.nom, cat: nomCat(i.meta.categorie), corps: i.corps.trim(), medias: i.meta.medias.map(uri).filter(Boolean) };
});

const json = JSON.stringify({ projets, idees }).replace(/</g, '\\u003c');
const gabarit = readFileSync('scripts/revue-gabarit.html', 'utf8');
writeFileSync('maquette/revue.html', gabarit.replace('/*DONNEES*/null', json));
console.log(`${projets.length} projets, ${projets.reduce((n, p) => n + p.tests.length, 0)} tests, ${idees.length} idées → maquette/revue.html`);
