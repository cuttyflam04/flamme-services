// Petits outils purs du serveur MCP (testables sans démarrer le serveur).
export const plat = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const dossiers = d => { const c = plat(d).replace(/\\/g, '/'); return c ? [c, c.split('/').pop()] : []; };

export function resoudreProjet(nom, projets) {
  const n = plat(nom).replace(/\\/g, '/');
  const p = projets.find(x => plat(x.meta.nom) === n || x.slug === n || plat(x.slug) === n || dossiers(x.meta.dossier).includes(n))
    ?? projets.find(x => plat(x.meta.nom).replace(/[^a-z0-9]/g, '') === n.replace(/[^a-z0-9]/g, ''));
  if (p) return p;
  const liste = projets.map(x => x.meta.nom).sort().join(', ') || '(aucun)';
  throw new Error(`Projet « ${nom} » introuvable. Projets existants : ${liste}.`);
}

export function trouverTest(texte, aTester) {
  const exact = aTester.find(t => t.texte === texte);
  if (exact) return exact;
  const n = plat(texte);
  const egal = aTester.find(t => plat(t.texte) === n);
  if (egal) return egal;
  const morceaux = aTester.filter(t => plat(t.texte).includes(n));
  if (morceaux.length === 1) return morceaux[0];
  if (morceaux.length > 1) throw new Error(`« ${texte} » correspond à plusieurs tests : ${morceaux.map(t => t.texte).join(' | ')}. Sois plus précis.`);
  throw new Error(`Aucun test « ${texte} » en attente. Tests en attente : ${aTester.map(t => t.texte).join(' | ') || '(aucun)'}.`);
}

export function resoudreCategorie(nom, categories) {
  const n = plat(nom || 'autre');
  const c = categories.find(x => plat(x.id) === n || plat(x.nom) === n);
  if (c) return c.id;
  throw new Error(`Catégorie « ${nom} » inconnue. Catégories : ${categories.map(x => `${x.id} (${x.nom})`).join(', ')}.`);
}
