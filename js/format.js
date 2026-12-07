// Lecture et écriture du format Markdown de Flamme Services.
// Toutes les éditions ne touchent que leur cible et gardent les fins de ligne du fichier.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SEP = ' · ';

export function slugify(nom) {
  return String(nom).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sans-nom';
}

const cleTitre = t => slugify(t);
const eolDe = texte => (texte.includes('\r\n') ? '\r\n' : '\n');
const decouper = texte => texte.split(/\r?\n/);

function lireEntete(lignes) {
  const meta = {};
  if (lignes[0] !== '---') return { meta, fin: -1 };
  for (let i = 1; i < lignes.length; i++) {
    if (lignes[i] === '---') return { meta, fin: i };
    const m = lignes[i].match(/^([\w-]+):\s?(.*)$/);
    if (!m) continue;
    let v = m[2].replace(/\s+#.*$/, '').trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean);
    meta[m[1]] = v;
  }
  return { meta, fin: -1 };
}

// Sections « ## Titre » : [{cle, titre, debut (ligne du titre), fin (exclue)}]
function sections(lignes, depart) {
  const res = [];
  for (let i = depart; i < lignes.length; i++) {
    const m = lignes[i].match(/^##\s+(.+?)\s*$/);
    if (m && !lignes[i].startsWith('###')) {
      if (res.length) res.at(-1).fin = i;
      res.push({ cle: cleTitre(m[1]), titre: m[1], debut: i, fin: lignes.length });
    }
  }
  return res;
}

function trouverSection(lignes, titre) {
  const { fin } = lireEntete(lignes);
  return sections(lignes, fin + 1).find(s => s.cle === cleTitre(titre));
}

export function lireLigneTest(ligne) {
  const m = ligne.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
  if (!m) return null;
  const morceaux = m[2].trim().split(SEP);
  let date = '', ou = '';
  if (morceaux.length > 1 && DATE.test(morceaux.at(-1).trim())) date = morceaux.pop().trim();
  if (morceaux.length > 1 && morceaux.at(-1).trim().length < 40) ou = morceaux.pop().trim();
  return { texte: morceaux.join(SEP).trim(), ou, date, coche: m[1] !== ' ' };
}

function testsDe(lignes, sec) {
  if (!sec) return [];
  const res = [];
  for (let i = sec.debut + 1; i < sec.fin; i++) {
    const t = lireLigneTest(lignes[i]);
    if (t) res.push({ ...t, ligne: i });
  }
  return res;
}

const corpsDe = (lignes, sec) => (sec ? lignes.slice(sec.debut + 1, sec.fin).join('\n').trim() : '');

export function parseProjet(texte) {
  const lignes = decouper(texte);
  const { meta, fin } = lireEntete(lignes);
  const secs = sections(lignes, fin + 1);
  const sec = t => secs.find(s => s.cle === cleTitre(t));
  const journal = [];
  const j = sec('Journal');
  if (j) {
    let cur = null;
    for (let i = j.debut + 1; i < j.fin; i++) {
      const m = lignes[i].match(/^###\s+(\d{4}-\d{2}-\d{2})/);
      if (m) { cur = { date: m[1], lignes: [] }; journal.push(cur); } else if (cur) cur.lignes.push(lignes[i]);
    }
  }
  return {
    meta: { nom: '', categorie: 'autre', etat: 'feu', dossier: '', icone: '', ...meta },
    prochaine: corpsDe(lignes, sec('Prochaine étape')),
    aTester: testsDe(lignes, sec('À tester')),
    fait: testsDe(lignes, sec('Fait')),
    journal: journal.map(e => ({ date: e.date, texte: e.lignes.join('\n').trim() })),
  };
}

export function ligneTest({ texte, ou = '', date = '', coche = false }) {
  return `- [${coche ? 'x' : ' '}] ` + [texte, ou, date].filter(Boolean).join(SEP);
}

export function retirerLigne(texte, ligne) {
  const eol = eolDe(texte), l = decouper(texte);
  l.splice(ligne, 1);
  return l.join(eol);
}

// Insère ligneMd (peut contenir plusieurs lignes séparées par \n) dans la section.
export function ajouterDansSection(texte, titre, ligneMd, { enTete = false } = {}) {
  const eol = eolDe(texte), l = decouper(texte);
  const nouvelles = ligneMd.split(/\r?\n/);
  const sec = trouverSection(l, titre);
  if (!sec) {
    while (l.length && l.at(-1) === '') l.pop();
    l.push('', `## ${titre}`, ...nouvelles, '');
    return l.join(eol);
  }
  let pos;
  if (enTete) {
    pos = sec.debut + 1;
    while (pos < sec.fin && l[pos].trim() === '') pos++;
    if (pos === sec.fin) pos = sec.debut + 1;
    const suite = pos < sec.fin && l[pos].trim() !== '';
    l.splice(pos, 0, ...nouvelles, ...(suite && nouvelles[0].startsWith('###') ? [''] : []));
  } else {
    pos = sec.fin;
    while (pos > sec.debut + 1 && l[pos - 1].trim() === '') pos--;
    l.splice(pos, 0, ...nouvelles);
  }
  return l.join(eol);
}

export function remplacerSection(texte, titre, corps) {
  const eol = eolDe(texte), l = decouper(texte);
  const sec = trouverSection(l, titre);
  if (!sec) return ajouterDansSection(texte, titre, corps);
  let fin = sec.fin;
  const blancFinal = fin < l.length; // garder une ligne vide avant la section suivante
  l.splice(sec.debut + 1, fin - sec.debut - 1, ...corps.split(/\r?\n/), ...(blancFinal ? [''] : []));
  return l.join(eol);
}

// Un projet « au frais » est caché de l'accueil sans changer son état (feu, veille, fini).
export const estAuFrais = p => /^(oui|true|1)$/i.test(String(p?.meta?.frais ?? '').trim());

export function changerMeta(texte, cle, valeur) {
  const eol = eolDe(texte), l = decouper(texte);
  const { fin } = lireEntete(l);
  const val = Array.isArray(valeur) ? `[${valeur.join(', ')}]` : valeur;
  if (fin < 0) return ['---', `${cle}: ${val}`, '---', '', ...l].join(eol);
  const i = l.slice(1, fin).findIndex(x => x.startsWith(cle + ':'));
  if (i >= 0) {
    const com = (l[i + 1].match(/(\s+#.*)$/) || [''])[0];
    l[i + 1] = `${cle}: ${val}${com}`;
  } else l.splice(fin, 0, `${cle}: ${val}`);
  return l.join(eol);
}

export function nouveauProjet({ nom, categorie = 'autre', etat = 'feu', dossier = '', icone = '' }) {
  return `---\nnom: ${nom}\ncategorie: ${categorie}\netat: ${etat}\ndossier: ${dossier}\nicone: ${icone}\n---\n\n## Prochaine étape\n\n\n## À tester\n\n## Fait\n\n## Journal\n`;
}

export function parseIdee(texte) {
  const l = decouper(texte);
  const { meta, fin } = lireEntete(l);
  const corps = l.slice(fin + 1).join('\n');
  return {
    meta: { nom: '', categorie: 'autre', date: '', ...meta, medias: [].concat(meta.medias || []) },
    corps,
  };
}

export function ecrireIdee({ meta, corps }) {
  const { nom, categorie, date, medias = [], ...reste } = meta;
  const lignes = ['---', `nom: ${nom}`, `categorie: ${categorie}`, `date: ${date}`];
  if (medias.length) lignes.push(`medias: [${medias.join(', ')}]`);
  for (const [k, v] of Object.entries(reste)) lignes.push(`${k}: ${v}`);
  lignes.push('---');
  return lignes.join('\n') + '\n' + corps;
}
