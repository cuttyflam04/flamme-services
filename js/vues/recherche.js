// Recherche dans les projets, tests, prochaines étapes et idées.
import { esc } from '../ui.js';

let requete = '';
const plat = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function resultats(d, q) {
  if (!q) return [];
  const r = [];
  for (const p of d.projets) {
    if (plat(p.meta.nom).includes(q) || plat(p.prochaine).includes(q)) r.push({ lien: `#projet-${p.slug}`, titre: p.meta.nom, info: p.prochaine.slice(0, 120) || 'Projet' });
    for (const t of [...p.aTester, ...p.fait]) if (plat(t.texte).includes(q)) r.push({ lien: `#projet-${p.slug}`, titre: t.texte, info: `${p.meta.nom} · ${t.coche ? 'fait' : 'à tester'}` });
  }
  for (const i of d.idees) if (plat(i.meta.nom).includes(q) || plat(i.corps).includes(q)) r.push({ lien: `#idee-${i.slug}`, titre: i.meta.nom, info: 'Idée' });
  return r.slice(0, 60);
}

export function rendre(racine, d, _arg, { barre, pied }) {
  racine.innerHTML = `${barre({ retour: true })}
  <header class="tete"><h1>Chercher</h1></header>
  <input type="search" id="q" placeholder="Un projet, un test, une idée…" aria-label="Chercher" value="${esc(requete)}" autocomplete="off">
  <div class="resultats" id="res"></div>
  ${pied()}`;
  const champ = racine.querySelector('#q');
  const maj = () => {
    requete = champ.value;
    const q = plat(requete.trim());
    const r = resultats(d, q);
    racine.querySelector('#res').innerHTML = q && !r.length ? '<p class="vide">Rien trouvé.</p>'
      : r.map(x => `<a class="resultat" href="${esc(x.lien)}"><b>${esc(x.titre)}</b><small>${esc(x.info)}</small></a>`).join('');
  };
  champ.oninput = maj;
  maj();
  champ.focus();
  racine.onclick = racine.onchange = racine.onsubmit = null;
}
