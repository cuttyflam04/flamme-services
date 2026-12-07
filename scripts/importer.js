// Transforme import/*.md en fichiers du dépôt de données (donnees/), sans rien envoyer.
// node scripts/importer.js
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, basename, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify, parseProjet, changerMeta } from '../js/format.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(racine, 'import');
const dst = join(racine, 'donnees');
const manquants = [];

function sansTableaux(texte) {
  const l = texte.split(/\r?\n/);
  const i = l.findIndex(x => /^##\s+Tableaux\s*$/i.test(x));
  if (i < 0) return { texte, lignes: [] };
  let j = i + 1;
  while (j < l.length && !/^##\s/.test(l[j])) j++;
  const lignes = l.slice(i + 1, j).filter(x => x.trim().startsWith('-'));
  const reste = [...l.slice(0, i), ...l.slice(j)];
  while (reste.length && reste.at(-1).trim() === '') reste.pop();
  return { texte: reste.join('\n') + '\n', lignes };
}

// Nom lisible d'un tableau : sans date, et deux noms trop vagues précisés.
const PRECISIONS = { 'ecoles/feu': 'ecole-du-feu', 'film/plan': 'fiche-de-montage-du-film', 'plans/2026-11-16-tossit-1-4-lots': 'feuille-de-route-1-4' };
function nomTableau(c) {
  const morceaux = c.replace(/\\/g, '/').toLowerCase().replace(/\.md$/, '').split('/');
  const cle = morceaux.slice(-2).join('/');
  return PRECISIONS[cle] || slugify(morceaux.at(-1).replace(/-?\d{4}-\d{2}-\d{2}-?/g, ''));
}

// « - E:\chemin\fichier.md — description » ou « … : description »
const cheminDe = ligne => ligne.match(/[A-Za-z]:\\.*?\.(md|markdown|txt)\b/i)?.[0];

function copierIcone(chemin, slug) {
  const ext = extname(chemin).toLowerCase().slice(1);
  const dossier = join(dst, 'medias', slug);
  mkdirSync(dossier, { recursive: true });
  if (ext !== 'svg' && statSync(chemin).size > 300 * 1024) {
    const sortie = join(dossier, 'icone.webp');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', chemin, '-vf', 'scale=512:512:force_original_aspect_ratio=decrease', sortie]);
    return `medias/${slug}/icone.webp`;
  }
  copyFileSync(chemin, join(dossier, `icone.${ext}`));
  return `medias/${slug}/icone.${ext}`;
}

for (const f of readdirSync(src).filter(f => f.endsWith('.md') && f !== 'FORMAT.md').sort()) {
  const brut = readFileSync(join(src, f), 'utf8').replace(/\r\n/g, '\n');
  let { texte, lignes } = sansTableaux(brut);
  const { meta } = parseProjet(texte);
  const slug = basename(f, '.md'); // le nom du fichier d'import, plus court que le nom affiché
  mkdirSync(join(dst, 'projets'), { recursive: true });

  if (meta.icone) {
    if (existsSync(meta.icone)) texte = changerMeta(texte, 'icone', copierIcone(meta.icone, slug));
    else { manquants.push(`${f} : icône ${meta.icone}`); texte = changerMeta(texte, 'icone', ''); }
  }
  writeFileSync(join(dst, 'projets', `${slug}.md`), texte);

  let n = 0;
  for (const l of lignes) {
    const c = cheminDe(l);
    if (!c || !existsSync(c)) { manquants.push(`${f} : tableau ${c || l}`); continue; }
    const d = join(dst, 'projets', slug, 'tableaux');
    mkdirSync(d, { recursive: true });
    copyFileSync(c, join(d, `${nomTableau(c)}.md`));
    n++;
  }
  console.log(`${slug.padEnd(24)} ${n} tableau(x)${meta.icone ? ', icône' : ''}`);
}
if (manquants.length) console.log('\nIntrouvables :\n' + manquants.map(m => '  ' + m).join('\n'));
