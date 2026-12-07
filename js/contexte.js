// Textes à coller dans une autre IA (ChatGPT, Gemini, générateur d'images).
const nomCat = (cats, id) => cats.find(c => c.id === id)?.nom || id;
const ETAT = { feu: 'en cours', veille: 'en pause', fini: 'terminé' };

function blocProjet(p, cats) {
  const l = [`# ${p.meta.nom}`, `Catégorie : ${nomCat(cats, p.meta.categorie)}. État : ${ETAT[p.meta.etat] || p.meta.etat}.`];
  if (p.prochaine) l.push('', '## Prochaine étape', p.prochaine);
  if (p.aTester.length) l.push('', '## À tester', ...p.aTester.map(t => `- ${t.texte}${t.ou ? ` (${t.ou})` : ''}${t.date ? `, depuis le ${t.date}` : ''}`));
  if (p.fait.length) l.push('', '## Fait récemment', ...p.fait.slice(0, 10).map(t => `- ${t.texte}${t.date ? ` (${t.date})` : ''}`));
  if (p.journal.length) l.push('', '## Journal', ...p.journal.slice(0, 3).flatMap(j => [`### ${j.date}`, j.texte]));
  return l.join('\n');
}

export function contexteProjet(p, idees, cats) {
  const liees = idees.filter(i => i.meta.categorie === p.meta.categorie).map(i => `- ${i.meta.nom}`);
  return [
    "Voici l'état d'un de mes projets, tiré de mon tableau de suivi. Aide-moi à partir de ces informations.",
    'Réponds en français.',
    '',
    blocProjet(p, cats),
    ...(liees.length ? ['', `## Mes idées dans la même catégorie`, ...liees] : []),
  ].join('\n');
}

export function contexteTout(projets, idees, cats) {
  return [
    "Voici l'état de tous mes projets, tiré de mon tableau de suivi. Aide-moi à partir de ces informations.",
    'Réponds en français.',
    '',
    ...projets.map(p => blocProjet(p, cats) + '\n'),
    ...(idees.length ? ['# Idées notées, pas encore des projets', ...idees.map(i => `- ${i.meta.nom} (${nomCat(cats, i.meta.categorie)})`)] : []),
  ].join('\n');
}

export function contexteIcone(p, cats) {
  return [
    `Dessine l'icône du projet « ${p.meta.nom} » (${nomCat(cats, p.meta.categorie)}).`,
    p.prochaine ? `Ce qu'est le projet, en ce moment : ${p.prochaine}` : '',
    "Style : un seul objet simple qui évoque le projet, dessiné au gros feutre noir, traits épais et un peu irréguliers, avec au plus deux couleurs pleines : orange #FF4A10 et bleu #2536FF. Fond uni gris acier clair #C7CDD2.",
    "Format : carré, 512 × 512 pixels, sans aucun texte, lisible même tout petit.",
  ].filter(Boolean).join('\n');
}
