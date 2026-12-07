import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerClient, ErreurCle, ErreurConflit } from '../js/github.js';

// Faux GitHub en mémoire : commits = { sha: { fichiers, parent } }
function fauxGithub(fichiers, { conflits = 0, statut, retard = 0 } = {}) {
  let n = 0;
  const commits = { c0: { fichiers: { ...fichiers }, parent: null } };
  const blobs = {}, arbres = {};
  const s = { main: 'c0', appels: [], conflits, vieux: null, lectures: 0 };
  const rep = (code, corps, brut) => ({ ok: code < 300, status: code, json: async () => corps, text: async () => brut ?? JSON.stringify(corps), arrayBuffer: async () => new TextEncoder().encode(brut).buffer });
  s.avancer = f => { const sha = `c${++n}`; commits[sha] = { fichiers: { ...commits[s.main].fichiers, ...f }, parent: s.main }; s.main = sha; };
  s.fichiers = () => commits[s.main].fichiers;
  s.fetch = async (url, o = {}) => {
    const m = o.method || 'GET';
    const chemin = url.replace('https://api.github.com/repos/moi/donnees', '');
    s.appels.push(`${m} ${chemin.split('?')[0]}`);
    if (statut) return rep(statut, { message: 'Bad credentials' });
    const corps = o.body ? JSON.parse(o.body) : null;
    if (m === 'GET' && chemin === '/git/ref/heads/main') {
      // GitHub peut servir l'ancienne position de main quelques instants après un commit.
      if (s.vieux && s.lectures-- > 0) return rep(200, { object: { sha: s.vieux } });
      return rep(200, { object: { sha: s.main } });
    }
    if (m === 'GET' && chemin.startsWith('/git/trees/')) {
      const sha = chemin.split('/')[3].split('?')[0];
      const c = commits[sha === 'main' ? s.main : sha];
      return rep(200, { tree: Object.keys(c.fichiers).map(p => ({ path: p, type: 'blob' })) });
    }
    if (m === 'GET' && chemin.startsWith('/contents/')) {
      const [p, q] = chemin.slice(10).split('?ref=');
      const v = commits[!q || q === 'main' ? s.main : q].fichiers[decodeURIComponent(p)];
      return v == null ? rep(404, { message: 'Not Found' }) : rep(200, null, v);
    }
    if (m === 'GET' && chemin.startsWith('/git/commits/')) return rep(200, { tree: { sha: 't-' + chemin.split('/')[3] } });
    if (m === 'POST' && chemin === '/git/blobs') {
      const sha = `b${++n}`;
      blobs[sha] = Buffer.from(corps.content, 'base64').toString('utf8');
      return rep(201, { sha });
    }
    if (m === 'POST' && chemin === '/git/trees') {
      const base = commits[corps.base_tree.slice(2)].fichiers;
      const f = { ...base };
      for (const e of corps.tree) { if (e.sha === null) delete f[e.path]; else f[e.path] = blobs[e.sha]; }
      const sha = `t${++n}`; arbres[sha] = f;
      return rep(201, { sha });
    }
    if (m === 'POST' && chemin === '/git/commits') {
      const sha = `c${++n}`;
      commits[sha] = { fichiers: arbres[corps.tree], parent: corps.parents[0], message: corps.message };
      return rep(201, { sha });
    }
    if (m === 'PATCH' && chemin === '/git/refs/heads/main') {
      if (s.conflits > 0) { s.conflits--; s.avancer({ 'autre.md': 'quelqu\'un d\'autre' }); }
      if (commits[corps.sha].parent !== s.main) return rep(422, { message: 'Update is not a fast forward' });
      if (retard) { s.vieux = s.main; s.lectures = retard; }
      s.main = corps.sha; s.message = commits[corps.sha].message;
      return rep(200, { object: { sha: corps.sha } });
    }
    return rep(500, { message: 'inattendu ' + m + ' ' + chemin });
  };
  return s;
}

const projet = '---\nnom: Lanterne\n---\n\n## À tester\n- [ ] Écran nuit · 2026-12-01\n\n## Fait\n';
const client = gh => creerClient({ proprio: 'moi', depot: 'donnees', cle: 'k', fetch: gh.fetch, attendre: async () => {} });

test('arbre et lire', async () => {
  const gh = fauxGithub({ 'projets/lanterne.md': projet, 'categories.json': '[]' });
  const c = client(gh);
  assert.deepEqual((await c.arbre()).sort(), ['categories.json', 'projets/lanterne.md']);
  assert.equal(await c.lire('projets/lanterne.md'), projet);
  assert.equal(await c.lire('absent.md'), null);
});

test('executer : un commit avec accents', async () => {
  const gh = fauxGithub({ 'projets/lanterne.md': projet });
  const r = await client(gh).executer({ type: 'test-fait', projet: 'lanterne', texte: 'Écran nuit' }, '2026-12-07');
  assert.ok(r.commit);
  assert.match(gh.fichiers()['projets/lanterne.md'], /## Fait\n- \[x\] Écran nuit · 2026-12-07/);
  assert.equal(gh.message, 'Lanterne : test fait — Écran nuit');
  assert.deepEqual(gh.appels.filter(a => !a.startsWith('GET')), ['POST /git/blobs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main']);
});

test('executer : conflit une fois, opération rejouée sur le nouvel état', async () => {
  const gh = fauxGithub({ 'projets/lanterne.md': projet }, { conflits: 1 });
  await client(gh).executer({ type: 'test-ajout', projet: 'lanterne', texte: 'Deux', ou: '' }, '2026-12-07');
  assert.equal(gh.fichiers()['autre.md'], "quelqu'un d'autre");
  assert.match(gh.fichiers()['projets/lanterne.md'], /- \[ \] Deux · 2026-12-07/);
});

test('executer : cinq conflits de suite → ErreurConflit', async () => {
  const gh = fauxGithub({ 'projets/lanterne.md': projet }, { conflits: 5 });
  await assert.rejects(client(gh).executer({ type: 'test-ajout', projet: 'lanterne', texte: 'X' }, '2026-12-07'), ErreurConflit);
});

test('401 → ErreurCle', async () => {
  const gh = fauxGithub({}, { statut: 401 });
  await assert.rejects(client(gh).arbre(), ErreurCle);
});

test('opération sans effet → aucun POST', async () => {
  const gh = fauxGithub({ 'projets/lanterne.md': projet });
  const r = await client(gh).executer({ type: 'test-fait', projet: 'lanterne', texte: 'Absent' }, '2026-12-07');
  assert.equal(r.commit, null);
  assert.ok(!gh.appels.some(a => a.startsWith('POST')));
});

test('suppression de fichier', async () => {
  const gh = fauxGithub({ 'idees/x.md': '---\nnom: X\ncategorie: appli\ndate: 2026-09-01\n---\nIdée.\n' });
  await client(gh).executer({ type: 'idee-allumer', idee: 'x' }, '2026-12-07');
  assert.ok(!('idees/x.md' in gh.fichiers()));
  assert.ok('projets/x.md' in gh.fichiers());
});

test('executer : main lu en retard juste après un commit → les actions suivantes passent quand même', async () => {
  const g = fauxGithub({ 'projets/lanterne.md': projet, 'categories.json': '[]' }, { retard: 6 });
  const c = creerClient({ proprio: 'moi', depot: 'donnees', cle: 'k', fetch: g.fetch, attendre: async () => {} });
  await c.executer({ type: 'test-ajout', projet: 'lanterne', texte: 'Un', ou: '' }, '2026-12-07');
  await c.executer({ type: 'test-ajout', projet: 'lanterne', texte: 'Deux', ou: '' }, '2026-12-07');
  await c.executer({ type: 'test-ajout', projet: 'lanterne', texte: 'Trois', ou: '' }, '2026-12-07');
  const f = g.fichiers()['projets/lanterne.md'];
  assert.ok(f.includes('Un') && f.includes('Deux') && f.includes('Trois'));
});
