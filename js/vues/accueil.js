// Le passe : bons des tests en attente, plaque des projets, idées épinglées.
import { esc, iconeProjet, iconeCat, img, jours, depuis } from '../ui.js';
import { agir } from '../etat.js';
import { noterIdee, allumerProjet, gererCategories } from './formulaires.js';

let filtre = 'tout';
const ANGLES = [-1.2, 0.8, -0.5, 1.4, -0.9, 0.4];

const plusAncien = p => p.aTester.map(t => t.date).filter(Boolean).sort()[0] || '';
const age = n => (n >= 14 ? 3 : n >= 7 ? 2 : 1);

function bon(p, i, d) {
  const ancien = plusAncien(p);
  const n = jours(ancien, d.aujourdhui);
  const cat = iconeCat(d.categories, p.meta.categorie);
  return `<article class="ticket" data-age="${ancien ? age(n) : 1}" data-projet="${esc(p.slug)}" style="--r:${ANGLES[i % ANGLES.length]}deg">
    <div class="entete"><span class="pastille">${iconeProjet(p)}</span><h3><a href="#projet-${esc(p.slug)}">${esc(p.meta.nom)}</a></h3></div>
    <div class="meta"><span>${esc(cat.nom)}</span><span class="age">${ancien ? `attend ${depuis(n)}` : ''}</span></div>
    <ul>${p.aTester.map(t => `<li><label><input type="checkbox" data-test="${esc(t.texte)}"><span class="txt">${esc(t.texte)}${t.ou ? `<span class="ou">${esc(t.ou)}</span>` : ''}</span></label></li>`).join('')}</ul>
    <form class="ajout-test"><input type="text" name="texte" placeholder="Ajouter un test" aria-label="Ajouter un test à ${esc(p.meta.nom)}"><button aria-label="Ajouter">+</button></form>
    <div class="tampon">Servi</div>
  </article>`;
}

function brûleur(p, d) {
  const n = p.aTester.length;
  const cat = iconeCat(d.categories, p.meta.categorie);
  return `<a class="feu${p.meta.etat === 'feu' ? '' : ' eteint'}" href="#projet-${esc(p.slug)}">
    <span class="anneau" style="--n:${Math.min(n, 8)}"><span class="centre">${iconeProjet(p)}</span>${n ? `<span class="compte" aria-label="${n} tests en attente">${n}</span>` : ''}</span>
    <span class="nom">${esc(p.meta.nom)}</span>
    <span class="cat">${cat.html.replace('class="ico"', '')}${esc(cat.nom)}</span>
    <span class="suite">${p.meta.etat === 'feu' ? esc(p.prochaine.split('\n')[0].slice(0, 90)) || 'Pas de prochaine étape notée' : 'En veille'}</span>
  </a>`;
}

function noteIdee(i, d) {
  const cat = iconeCat(d.categories, i.meta.categorie);
  const vignette = i.meta.medias.find(m => /\.(webp|png|jpe?g|gif)$/i.test(m));
  const clip = i.meta.medias.some(m => /\.(webm|mp4|mov)$/i.test(m));
  return `<a class="idee" href="#idee-${esc(i.slug)}" data-cat="${esc(i.meta.categorie)}">
    ${vignette ? img(vignette, '', 'vignette') : ''}${clip ? '<span class="lecture">▶ clip</span>' : ''}
    <h4>${esc(i.meta.nom)}</h4>
    <p>${esc(i.corps.replace(/[#*_>`!\[\]()]/g, '').trim().slice(0, 240))}</p>
    <span class="cat">${cat.html.replace('class="ico"', '')}${esc(cat.nom)}</span>
  </a>`;
}

export function rendre(racine, d, _arg, { barre, pied }) {
  const enAttente = d.projets.filter(p => p.aTester.length && p.meta.etat !== 'fini')
    .sort((a, b) => (plusAncien(a) || '9999').localeCompare(plusAncien(b) || '9999'));
  const total = enAttente.reduce((s, p) => s + p.aTester.length, 0);
  const derniere = p => p.journal[0]?.date || '';
  const feux = d.projets.filter(p => p.meta.etat === 'feu').sort((a, b) => b.aTester.length - a.aTester.length || derniere(b).localeCompare(derniere(a)));
  const veille = d.projets.filter(p => p.meta.etat === 'veille').sort((a, b) => a.meta.nom.localeCompare(b.meta.nom));
  const catsUtilisees = d.categories.filter(c => d.idees.some(i => i.meta.categorie === c.id));
  if (filtre !== 'tout' && !catsUtilisees.some(c => c.id === filtre)) filtre = 'tout';
  const idees = d.idees.filter(i => filtre === 'tout' || i.meta.categorie === filtre);

  racine.innerHTML = `${barre()}
  <header class="tete">
    <h1>${total ? `<b>${total} test${total > 1 ? 's' : ''}</b> attend${total > 1 ? 'ent' : ''} sur le passe` : 'Rien n’attend. Le passe est propre.'}</h1>
    <div class="actions">
      <button class="btn chaud" data-ui="idee">Noter une idée</button>
      <button class="btn" data-ui="projet">Allumer un projet</button>
    </div>
  </header>
  ${enAttente.length ? `<div class="rail-zone" aria-label="Tests en attente, les plus anciens à gauche">
    <div class="rail"></div>
    <div class="tickets">${enAttente.map((p, i) => bon(p, i, d)).join('')}</div>
  </div>` : ''}

  <section aria-labelledby="t-feu">
    <div class="titre"><h2 id="t-feu">Sur le feu</h2><p>La flamme grossit avec ce qui attend. Clique un feu pour ouvrir le projet.</p></div>
    ${feux.length + veille.length ? `<div class="plaque">${[...feux, ...veille].map(p => brûleur(p, d)).join('')}</div>`
      : '<p class="vide">Aucun projet pour l’instant. Allume le premier.</p>'}
  </section>

  <section aria-labelledby="t-idees">
    <div class="titre"><h2 id="t-idees">Idées piquées</h2><p>Pas encore des projets. Juste notées.</p></div>
    <div class="filtres" role="group" aria-label="Filtrer par catégorie">
      <button aria-pressed="${filtre === 'tout'}" data-filtre="tout">Tout</button>
      ${catsUtilisees.map(c => { const ic = iconeCat(d.categories, c.id); return `<button aria-pressed="${filtre === c.id}" data-filtre="${esc(c.id)}">${ic.html}${esc(c.nom)}</button>`; }).join('')}
      <button class="lien-mini" data-ui="categories">Gérer les catégories</button>
    </div>
    ${idees.length ? `<div class="idees">${idees.map(i => noteIdee(i, d)).join('')}</div>` : '<p class="vide">Aucune idée ici. Note la prochaine qui te passe par la tête.</p>'}
  </section>
  ${pied()}`;

  racine.onclick = e => {
    const ui = e.target.closest('[data-ui]')?.dataset.ui;
    if (ui === 'idee') noterIdee(filtre === 'tout' ? 'autre' : filtre);
    else if (ui === 'projet') allumerProjet();
    else if (ui === 'categories') gererCategories();
    const f = e.target.closest('[data-filtre]');
    if (f) { filtre = f.dataset.filtre; rendre(racine, d, null, { barre, pied }); }
  };
  racine.onchange = e => {
    const c = e.target.closest('input[data-test]');
    if (!c || !c.checked) return;
    const t = c.closest('.ticket');
    c.disabled = true;
    const dernier = [...t.querySelectorAll('input[data-test]')].every(x => x.checked);
    if (dernier) t.classList.add('servi');
    setTimeout(() => {
      if (dernier) t.classList.add('parti');
      setTimeout(() => agir({ type: 'test-fait', projet: t.dataset.projet, texte: c.dataset.test }), dernier ? 450 : 0);
    }, dernier ? 1100 : 650);
  };
  racine.onsubmit = e => {
    const f = e.target.closest('.ajout-test');
    if (!f) return;
    e.preventDefault();
    const texte = f.elements.texte.value.trim();
    if (texte) agir({ type: 'test-ajout', projet: f.closest('.ticket').dataset.projet, texte, ou: '' });
  };
}
