// Client de l'API GitHub : lecture des données et écriture en un seul commit par action.
import { appliquer } from './ops.js';

export class ErreurCle extends Error {}
export class ErreurReseau extends Error {}
export class ErreurConflit extends Error {}
export class ErreurGithub extends Error {}

const enBase64 = octets => {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
};
const chemin = p => p.split('/').map(encodeURIComponent).join('/');

export function creerClient({ proprio, depot, cle, fetch = globalThis.fetch.bind(globalThis), attendre = ms => new Promise(r => setTimeout(r, ms)) }) {
  const base = `https://api.github.com/repos/${proprio}/${depot}`;

  async function appel(url, { method = 'GET', corps, brut = false } = {}) {
    let r;
    try {
      r = await fetch(base + url, {
        method,
        headers: {
          Authorization: `Bearer ${cle}`,
          Accept: brut ? 'application/vnd.github.raw' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(corps ? { 'Content-Type': 'application/json' } : {}),
        },
        body: corps ? JSON.stringify(corps) : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      throw new ErreurReseau('GitHub ne répond pas. Vérifie ta connexion.');
    }
    if (r.status === 401 || r.status === 403) throw new ErreurCle('Ta clé GitHub ne marche pas ou plus.');
    return r;
  }

  async function json(url, opts) {
    const r = await appel(url, opts);
    if (!r.ok) {
      const e = new ErreurGithub((await r.json().catch(() => ({}))).message || `Erreur GitHub ${r.status}`);
      e.status = r.status;
      throw e;
    }
    return r.json();
  }

  async function lire(p, ref = 'main') {
    const r = await appel(`/contents/${chemin(p)}?ref=${ref}`, { brut: true });
    if (r.status === 404) return null;
    if (!r.ok) throw new ErreurGithub(`Lecture impossible : ${p}`);
    return r.text();
  }

  async function lireOctets(p) {
    const r = await appel(`/contents/${chemin(p)}`, { brut: true });
    if (!r.ok) throw new ErreurGithub(`Lecture impossible : ${p}`);
    return new Uint8Array(await r.arrayBuffer());
  }

  async function arbre() {
    const t = await json('/git/trees/main?recursive=1');
    return t.tree.filter(e => e.type === 'blob').map(e => e.path);
  }

  // Juste après un commit, GitHub sert parfois encore l'ancienne position de main pendant quelques secondes.
  // On se souvient du dernier commit écrit ici : si main est lu à son parent, c'est une lecture en retard.
  let dernier = null;

  async function executer(op, aujourdhui) {
    const PAUSES = [0, 600, 1500, 3000, 5000];
    let refus = '';
    for (let essai = 0; essai < PAUSES.length; essai++) {
      if (PAUSES[essai]) await attendre(PAUSES[essai]);
      let parent = (await json('/git/ref/heads/main')).object.sha;
      if (dernier && parent === dernier.parent) parent = dernier.commit;
      const cache = {};
      const r = await appliquer(op, p => (cache[p] ??= lire(p, parent)), aujourdhui);
      const entrees = Object.entries(r.changements);
      if (!entrees.length) return { commit: null, ...r };
      const baseTree = (await json(`/git/commits/${parent}`)).tree.sha;
      const tree = [];
      for (const [p, v] of entrees) {
        if (v === null) { tree.push({ path: p, mode: '100644', type: 'blob', sha: null }); continue; }
        const octets = typeof v === 'string' ? new TextEncoder().encode(v) : v;
        const blob = await json('/git/blobs', { method: 'POST', corps: { content: enBase64(octets), encoding: 'base64' } });
        tree.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const t = await json('/git/trees', { method: 'POST', corps: { base_tree: baseTree, tree } });
      const c = await json('/git/commits', { method: 'POST', corps: { message: r.message, tree: t.sha, parents: [parent] } });
      try {
        await json('/git/refs/heads/main', { method: 'PATCH', corps: { sha: c.sha, force: false } });
        dernier = { parent, commit: c.sha };
        return { commit: c.sha, ...r };
      } catch (e) {
        if (!(e instanceof ErreurGithub && e.status === 422)) throw e;
        refus = e.message;
      }
    }
    throw new ErreurConflit(`GitHub refuse l'enregistrement pour l'instant${refus ? ` (${refus})` : ''}. Réessaie dans un instant.`);
  }

  return { arbre, lire, lireOctets, executer };
}
