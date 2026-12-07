// Opérations rejouables : chacune lit l'état courant et rend les fichiers à changer.
// Rejouer une opération sur un état plus récent est sans danger (c'est ainsi qu'on règle les conflits).
import {
  slugify, parseProjet, parseIdee, ecrireIdee, nouveauProjet,
  retirerLigne, ajouterDansSection, remplacerSection, changerMeta, ligneTest, estAuFrais,
} from './format.js';

export class ErreurOp extends Error {}

export const ETATS = ['feu', 'veille', 'fini'];
const cheminProjet = s => `projets/${s}.md`;
// Un titre #, ## ou ### dans un texte inséré casserait les sections du fichier : on le rétrograde.
const sansTitres = t => t.replace(/^#{1,3}(?=\s)/gm, '####');
// Un test tient sur une ligne.
const uneLigne = t => String(t ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();

async function lireProjet(lire, slug) {
  const texte = await lire(cheminProjet(slug));
  if (texte == null) throw new ErreurOp(`Le projet « ${slug} » n'existe pas.`);
  return { texte, projet: parseProjet(texte) };
}

async function slugLibre(lire, dossier, base) {
  for (let n = 1; ; n++) {
    const s = n === 1 ? base : `${base}-${n}`;
    if ((await lire(`${dossier}/${s}.md`)) == null) return s;
  }
}

function ajouterJournal(texte, projet, date, contenu) {
  const lignes = texte.split(/\r?\n/);
  const entree = projet.journal.find(e => e.date === date);
  if (!entree) return ajouterDansSection(texte, 'Journal', `### ${date}\n${contenu}`, { enTete: true });
  // ajoute à la fin de l'entrée du jour
  const debut = lignes.findIndex(l => l.startsWith(`### ${date}`));
  let fin = debut + 1;
  while (fin < lignes.length && !/^##/.test(lignes[fin])) fin++;
  while (fin > debut + 1 && lignes[fin - 1].trim() === '') fin--;
  const eol = texte.includes('\r\n') ? '\r\n' : '\n';
  lignes.splice(fin, 0, '', ...contenu.split(/\r?\n/));
  return lignes.join(eol);
}

const ops = {
  async 'test-ajout'({ projet: slug, texte, ou = '' }, lire, j) {
    const { texte: f, projet } = await lireProjet(lire, slug);
    texte = uneLigne(texte);
    return {
      changements: { [cheminProjet(slug)]: ajouterDansSection(f, 'À tester', ligneTest({ texte, ou: uneLigne(ou), date: j })) },
      message: `${projet.meta.nom} : test ajouté — ${texte}`,
    };
  },

  async 'test-fait'({ projet: slug, texte }, lire, j) {
    const { texte: f, projet } = await lireProjet(lire, slug);
    const t = projet.aTester.find(x => x.texte === texte);
    if (!t) return { changements: {}, message: '' };
    const sans = retirerLigne(f, t.ligne);
    return {
      changements: { [cheminProjet(slug)]: ajouterDansSection(sans, 'Fait', ligneTest({ texte, date: j, coche: true }), { enTete: true }) },
      message: `${projet.meta.nom} : test fait — ${texte}`,
    };
  },

  async prochaine({ projet: slug, texte }, lire) {
    const { texte: f, projet } = await lireProjet(lire, slug);
    return { changements: { [cheminProjet(slug)]: remplacerSection(f, 'Prochaine étape', sansTitres(texte.trim())) }, message: `${projet.meta.nom} : prochaine étape` };
  },

  async etat({ projet: slug, etat }, lire) {
    if (!ETATS.includes(etat)) throw new ErreurOp(`État inconnu : ${etat}`);
    const { texte: f, projet } = await lireProjet(lire, slug);
    return { changements: { [cheminProjet(slug)]: changerMeta(f, 'etat', etat) }, message: `${projet.meta.nom} : ${etat}` };
  },

  async journal({ projet: slug, texte }, lire, j) {
    const { texte: f, projet } = await lireProjet(lire, slug);
    return { changements: { [cheminProjet(slug)]: ajouterJournal(f, projet, j, sansTitres(texte.trim())) }, message: `${projet.meta.nom} : note au journal` };
  },

  async frais({ projets = [], frais = true }, lire) {
    const changements = {}, noms = [];
    for (const slug of projets) {
      const { texte: f, projet } = await lireProjet(lire, slug);
      if (estAuFrais(projet) === frais) continue;
      changements[cheminProjet(slug)] = changerMeta(f, 'frais', frais ? 'oui' : 'non');
      noms.push(projet.meta.nom);
    }
    return { changements, message: noms.length ? `${frais ? 'Mis au frais' : 'Sorti du frais'} — ${noms.join(', ')}` : '' };
  },

  async 'projet-creer'({ nom, categorie = 'autre', dossier = '' }, lire) {
    const slug = slugify(nom);
    if ((await lire(cheminProjet(slug))) != null) throw new ErreurOp(`Un projet « ${nom} » existe déjà.`);
    return { changements: { [cheminProjet(slug)]: nouveauProjet({ nom: nom.trim(), categorie, dossier }) }, message: `Projet allumé — ${nom.trim()}`, slug };
  },

  async 'idee-creer'({ nom, texte = '', categorie = 'autre', medias = [] }, lire, j) {
    const slug = await slugLibre(lire, 'idees', slugify(nom));
    const changements = {};
    const chemins = medias.map(m => {
      const c = `medias/${slug}/${m.nom}`;
      changements[c] = m.octets;
      return c;
    });
    changements[`idees/${slug}.md`] = ecrireIdee({ meta: { nom: nom.trim(), categorie, date: j, medias: chemins }, corps: texte.trim() + '\n' });
    return { changements, message: `Idée notée — ${nom.trim()}`, slug };
  },

  async 'idee-allumer'({ idee }, lire, j) {
    const texte = await lire(`idees/${idee}.md`);
    if (texte == null) throw new ErreurOp(`L'idée « ${idee} » n'existe plus.`);
    const { meta, corps } = parseIdee(texte);
    const slug = await slugLibre(lire, 'projets', slugify(meta.nom));
    let f = nouveauProjet({ nom: meta.nom, categorie: meta.categorie });
    const medias = meta.medias.map(m => `![](${m})`).join('\n');
    const contenu = [`Idée notée le ${meta.date || j}, allumée en projet.`, sansTitres(corps.trim()), medias].filter(Boolean).join('\n\n');
    f = ajouterDansSection(f, 'Journal', `### ${j}\n${contenu}`, { enTete: true });
    return { changements: { [cheminProjet(slug)]: f, [`idees/${idee}.md`]: null }, message: `Idée allumée en projet — ${meta.nom}`, slug };
  },

  async 'tableau-ecrire'({ projet: slug, nom, texte, original, nouveau = false }, lire) {
    const { projet } = await lireProjet(lire, slug);
    const c = `projets/${slug}/tableaux/${slugify(nom)}.md`;
    const actuel = await lire(c);
    if (nouveau && actuel != null) throw new ErreurOp(`Un tableau « ${nom} » existe déjà. Choisis un autre nom.`);
    if (original !== undefined && actuel != null && actuel !== original) throw new ErreurOp('Ce tableau a changé entre-temps (une session l’a modifié). Recharge la page, puis refais ta modification.');
    return { changements: { [c]: texte }, message: `${projet.meta.nom} : tableau « ${nom} »` };
  },

  async 'icone-projet'({ projet: slug, octets, ext }, lire) {
    const { texte: f, projet } = await lireProjet(lire, slug);
    const c = `medias/${slug}/icone.${ext}`;
    return { changements: { [c]: octets, [cheminProjet(slug)]: changerMeta(f, 'icone', c) }, message: `${projet.meta.nom} : nouvelle icône` };
  },

  async 'categorie-ajout'({ nom, icone }, lire) {
    const cats = JSON.parse((await lire('categories.json')) || '[]');
    const id = slugify(nom);
    if (cats.some(c => c.id === id || slugify(c.nom) === id)) throw new ErreurOp(`La catégorie « ${nom} » existe déjà.`);
    const changements = {};
    let chemin = 'icones/flamme.svg';
    if (icone) { chemin = `medias/categories/${id}.${icone.ext}`; changements[chemin] = icone.octets; }
    cats.push({ id, nom: nom.trim(), icone: chemin });
    changements['categories.json'] = JSON.stringify(cats, null, 2) + '\n';
    return { changements, message: `Catégorie ajoutée — ${nom.trim()}` };
  },

  async 'categorie-renommer'({ id, nom }, lire) {
    const cats = JSON.parse((await lire('categories.json')) || '[]');
    const c = cats.find(x => x.id === id);
    if (!c) throw new ErreurOp(`Catégorie inconnue : ${id}`);
    c.nom = nom.trim();
    return { changements: { 'categories.json': JSON.stringify(cats, null, 2) + '\n' }, message: `Catégorie renommée — ${c.nom}` };
  },
};

export async function appliquer(op, lire, aujourdhui) {
  const f = ops[op?.type];
  if (!f) throw new ErreurOp(`Opération inconnue : ${op?.type}`);
  return f(op, lire, aujourdhui);
}
