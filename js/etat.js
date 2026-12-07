// Données en mémoire, chargement, actions (affichées tout de suite, enregistrées ensuite).
import { creerClient, ErreurCle } from './github.js';
import { appliquer, ErreurOp } from './ops.js';
import { parseProjet, parseIdee, slugify } from './format.js';
import { toast } from './ui.js';

export const DEPOT = { proprio: 'cuttyflam04', depot: 'flamme-donnees' };
const CLE = 'flamme.cle';

export function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const stock = {
  lire(k) { try { return localStorage.getItem(k); } catch { return null; } },
  ecrire(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage absent */ } },
  effacer(k) { try { localStorage.removeItem(k); } catch { /* stockage absent */ } },
};
export const brouillon = {
  lire: id => { try { return JSON.parse(stock.lire('flamme.brouillon.' + id)) || {}; } catch { return {}; } },
  ecrire: (id, v) => stock.ecrire('flamme.brouillon.' + id, JSON.stringify(v)),
  effacer: id => stock.effacer('flamme.brouillon.' + id),
};
export const cle = {
  lire: () => stock.lire(CLE),
  ecrire: v => stock.ecrire(CLE, v),
  oublier: () => stock.effacer(CLE),
};

// Client en mémoire pour vérifier le site sans clé (localhost + ?demo seulement).
export function creerClientDemo(fichiers) {
  const f = { ...fichiers };
  window.__commits = [];
  return {
    async arbre() { return Object.keys(f); },
    async lire(c) { return typeof f[c] === 'string' ? f[c] : null; },
    async lireOctets(c) { return f[c] instanceof Uint8Array ? f[c] : new TextEncoder().encode(f[c] || ''); },
    async executer(op, j) {
      const r = await appliquer(op, async c => (typeof f[c] === 'string' ? f[c] : f[c] ? '' : null), j);
      const ch = Object.entries(r.changements);
      if (!ch.length) return { commit: null, ...r };
      for (const [c, v] of ch) { if (v === null) delete f[c]; else f[c] = v; }
      window.__commits.push(r.message);
      return { commit: 'demo' + window.__commits.length, ...r };
    },
  };
}

export const etat = { client: null, fichiers: {}, chemins: [], ecouteurs: new Set(), demo: false };
const medias = new Map();

export const estDemo = () => ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('demo');

export async function connecter(valeurCle) {
  if (estDemo()) {
    const { donneesDemo } = await import('./demo.js');
    etat.client = creerClientDemo(donneesDemo);
    etat.demo = true;
  } else {
    etat.client = creerClient({ ...DEPOT, cle: valeurCle });
  }
  await charger();
}

export async function charger() {
  const chemins = await etat.client.arbre();
  etat.chemins = chemins;
  const aLire = chemins.filter(c => c === 'categories.json' || (/^(projets|idees)\/.+\.md$/.test(c)));
  const fichiers = {};
  for (let i = 0; i < aLire.length; i += 8) {
    await Promise.all(aLire.slice(i, i + 8).map(async c => { fichiers[c] = await etat.client.lire(c); }));
  }
  etat.fichiers = fichiers;
  avertir();
}

export function donnees() {
  const f = etat.fichiers;
  let categories = [];
  try { categories = JSON.parse(f['categories.json'] || '[]'); } catch { categories = []; }
  const projets = Object.keys(f).filter(c => /^projets\/[^/]+\.md$/.test(c)).map(c => {
    const slug = c.slice(8, -3);
    const tableaux = Object.keys(f).filter(t => t.startsWith(`projets/${slug}/tableaux/`) && t.endsWith('.md')).sort();
    return { ...parseProjet(f[c] || ''), slug, tableaux };
  });
  const idees = Object.keys(f).filter(c => /^idees\/[^/]+\.md$/.test(c)).map(c => ({ ...parseIdee(f[c] || ''), slug: c.slice(6, -3) }));
  idees.sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || ''));
  return { projets, idees, categories, aujourdhui: aujourdhui(), demo: etat.demo };
}

export const ecouter = fn => { etat.ecouteurs.add(fn); return () => etat.ecouteurs.delete(fn); };
function avertir() { for (const fn of etat.ecouteurs) fn(); }

// Affiche tout de suite, enregistre ensuite, annule si GitHub refuse.
export async function agir(op, { silencieux = false } = {}) {
  const j = aujourdhui();
  const avant = { ...etat.fichiers };
  let local;
  try {
    local = await appliquer(op, async c => (c in etat.fichiers ? etat.fichiers[c] : (etat.chemins.includes(c) ? '' : null)), j);
  } catch (e) {
    toast(e instanceof ErreurOp ? e.message : 'Action impossible.', { erreur: true });
    return null;
  }
  for (const [c, v] of Object.entries(local.changements)) {
    if (v === null) { delete etat.fichiers[c]; etat.chemins = etat.chemins.filter(x => x !== c); continue; }
    if (!etat.chemins.includes(c)) etat.chemins.push(c);
    if (typeof v === 'string') etat.fichiers[c] = v;
    else medias.set(c, URL.createObjectURL(new Blob([v], { type: typeMedia(c) })));
  }
  avertir();
  try {
    const r = await etat.client.executer(op, j);
    if (!r.commit) {
      // Rien d'enregistré : le fichier a changé ailleurs (une session). On relit ce qui est en ligne.
      etat.fichiers = avant;
      try { await Promise.all(Object.keys(local.changements).filter(c => typeof local.changements[c] === 'string').map(async c => { const t = await etat.client.lire(c); if (t == null) delete etat.fichiers[c]; else etat.fichiers[c] = t; })); } catch { /* la vue garde l'état d'avant */ }
      avertir();
      if (!silencieux) toast('Déjà fait ou changé ailleurs entre-temps : la page est à jour.');
      return r;
    }
    // Ce qui a été enregistré fait foi : pas de relecture (elle pourrait échouer ou être en retard).
    for (const [c, v] of Object.entries(r.changements)) {
      if (v === null) { delete etat.fichiers[c]; etat.chemins = etat.chemins.filter(x => x !== c); }
      else { if (!etat.chemins.includes(c)) etat.chemins.push(c); if (typeof v === 'string') etat.fichiers[c] = v; }
    }
    avertir();
    if (!silencieux && r.commit) toast(r.message.replace(/^.*? — /, 'Enregistré — '));
    return r;
  } catch (e) {
    etat.fichiers = avant;
    avertir();
    if (e instanceof ErreurCle) {
      cle.oublier();
      try { sessionStorage.setItem('flamme.motif', 'Ta clé ne marche plus (expirée ou retirée). Crée-en une nouvelle et colle-la ici. Ce que tu étais en train d’écrire est gardé.'); } catch { /* stockage absent */ }
      location.hash = ''; location.reload(); return null;
    }
    toast(e.message || 'Enregistrement impossible.', { erreur: true, action: 'Réessayer', surAction: () => agir(op, { silencieux }) });
    return null;
  }
}

const TYPES = { webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' };
const typeMedia = c => TYPES[c.split('.').pop().toLowerCase()] || '';

export async function urlMedia(chemin) {
  if (medias.has(chemin)) return medias.get(chemin);
  const p = etat.client.lireOctets(chemin).then(o => URL.createObjectURL(new Blob([o], { type: typeMedia(chemin) })));
  medias.set(chemin, p);
  return p;
}

// Remplit les <img data-media> et <video data-media> présents dans un conteneur.
export function hydrater(racine) {
  for (const el of racine.querySelectorAll('[data-media]')) {
    const c = el.dataset.media;
    el.removeAttribute('data-media');
    Promise.resolve(urlMedia(c)).then(u => { el.src = u; }).catch(() => { el.alt = 'Image introuvable'; });
  }
  for (const el of racine.querySelectorAll('[data-poster]')) {
    const c = el.dataset.poster;
    el.removeAttribute('data-poster');
    Promise.resolve(urlMedia(c)).then(u => { el.poster = u; }).catch(() => {});
  }
}

export { slugify };
