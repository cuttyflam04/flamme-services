// Le passe : bons des tests en attente, plaque des projets, chambre froide, idées épinglées.
// Ce qui ressemble à une commande en est une : la manette allume ou éteint un feu,
// la pince décroche un bon du rail, une étiquette ressort un projet du frais.
import { esc, iconeProjet, iconeCat, img, jours, depuis, toast } from '../ui.js';
import { agir } from '../etat.js';
import { estAuFrais } from '../format.js';
import { noterIdee, allumerProjet, gererCategories, garderCategorie } from './formulaires.js';

let filtre = 'tout';
const ANGLES = [-1.2, 0.8, -0.5, 1.4, -0.9, 0.4];
const SEUIL = 90; // px tirés vers le bas avant que le bon tombe

const plusAncien = p => p.aTester.map(t => t.date).filter(Boolean).sort()[0] || '';
const age = n => (n >= 14 ? 3 : n >= 7 ? 2 : 1);

function bon(p, i, d) {
  const ancien = plusAncien(p);
  const n = jours(ancien, d.aujourdhui);
  const cat = iconeCat(d.categories, p.meta.categorie);
  return `<article class="ticket" data-age="${ancien ? age(n) : 1}" data-projet="${esc(p.slug)}" data-nom="${esc(p.meta.nom)}" style="--r:${ANGLES[i % ANGLES.length]}deg">
    <button class="pince" data-decrocher aria-label="Décrocher ${esc(p.meta.nom)} du rail et le mettre au frais" title="Tire vers le bas pour décrocher"></button>
    <div class="entete"><span class="pastille">${iconeProjet(p)}</span><h3><a href="#projet-${esc(p.slug)}">${esc(p.meta.nom)}</a></h3></div>
    <div class="meta"><span>${esc(cat.nom)}</span><span class="age">${ancien ? `attend ${depuis(n)}` : ''}</span></div>
    <ul>${p.aTester.map(t => `<li><label><input type="checkbox" data-test="${esc(t.texte)}"><span class="txt">${esc(t.texte)}${t.ou ? `<span class="ou">${esc(t.ou)}</span>` : ''}</span></label></li>`).join('')}</ul>
    <form class="ajout-test"><input type="text" name="texte" placeholder="Ajouter un test" aria-label="Ajouter un test à ${esc(p.meta.nom)}"><button aria-label="Ajouter">+</button></form>
    <div class="tampon">Servi</div>
  </article>`;
}

// Un brûleur à gaz vu d'en haut : grille en fonte, couronne, chapeau d'acier,
// et des langues de flamme qui grandissent avec ce qui attend.
function dessinBrûleur(n) {
  const L = 5 + Math.min(n, 8) * 1.7;
  const grille = [45, 135, 225, 315].map(a => `<g transform="rotate(${a})"><line x1="0" y1="-31" x2="0" y2="-47" stroke="#0B0C0E" stroke-width="7" stroke-linecap="round"/><line x1="-1.6" y1="-32" x2="-1.6" y2="-46" stroke="#4A5057" stroke-width="1.4" stroke-linecap="round"/></g>`).join('');
  // Jets de gaz vus d'en haut : gouttes arrondies, bleues, adoucies par un flou.
  const goutte = (w, l, fill) => `<path d="M${-w} -19 C${-w} ${-(19 + l * 0.55)} ${-w * 0.35} ${-(19 + l)} 0 ${-(19 + l)} C${w * 0.35} ${-(19 + l)} ${w} ${-(19 + l * 0.55)} ${w} -19 Z" fill="${fill}"/>`;
  const jets = Array.from({ length: 18 }, (_, i) => `<g transform="rotate(${i * 20 + (i % 2) * 3})">${goutte(3.1, L * (i % 3 ? 1 : 0.8), '#3D6BFF')}${goutte(1.5, L * 0.55, '#B8CCFF')}</g>`).join('');
  const chaleur = Math.min(0.15 + n * 0.08, 0.6);
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true">
    <defs><filter id="doux" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.9"/></filter>
    <radialGradient id="lueur${n}"><stop offset="0.35" stop-color="#FF6A2A" stop-opacity="${chaleur}"/><stop offset="1" stop-color="#FF6A2A" stop-opacity="0"/></radialGradient></defs>
    ${grille}
    <circle r="24" fill="#16181B" stroke="#3B4046" stroke-width="2.5"/>
    <g class="flammes"><circle r="${30 + L}" fill="url(#lueur${n})"/><g filter="url(#doux)">${jets}</g></g>
    <circle r="15.5" fill="#8E979E" stroke="#16191C" stroke-width="2"/><circle r="9" fill="#6F787F"/><circle cx="-4" cy="-5" r="3" fill="#B9C1C7"/>
  </svg>`;
}

function brûleur(p, d) {
  const n = p.aTester.length;
  const on = p.meta.etat === 'feu';
  const cat = iconeCat(d.categories, p.meta.categorie);
  return `<div class="feu${on ? '' : ' eteint'}" data-projet="${esc(p.slug)}">
    <button class="anneau" data-bascule role="switch" aria-checked="${on}" aria-label="${esc(p.meta.nom)} : ${on ? 'sur le feu. Appuie pour mettre en veille' : 'en veille. Appuie pour rallumer'}">${dessinBrûleur(n)}</button>
    <div class="commande">
      <button class="manette" data-bascule tabindex="-1" aria-hidden="true" title="${on ? 'Éteindre' : 'Allumer'}"><span></span></button>
      <div>
        <a class="nom" href="#projet-${esc(p.slug)}">${p.meta.icone ? `<span class="mini">${iconeProjet(p)}</span>` : ''}${esc(p.meta.nom)}</a>
        <span class="cat">${cat.html.replace('class="ico"', '')}${esc(cat.nom)}${n && on ? `<i class="sep"> · </i><b>${n} à tester</b>` : ''}</span>
      </div>
    </div>
    <span class="suite">${on ? esc(p.prochaine.split('\n')[0]) || 'Pas de prochaine étape notée' : 'En veille'}</span>
  </div>`;
}

function etiquette(p, d) {
  const cat = iconeCat(d.categories, p.meta.categorie);
  return `<button class="etiquette" data-sortir="${esc(p.slug)}" aria-label="Sortir ${esc(p.meta.nom)} du frais">
    <span class="pastille">${iconeProjet(p)}</span>
    <span><b>${esc(p.meta.nom)}</b><small>${esc(cat.nom)}${p.aTester.length ? ` · ${p.aTester.length} test${p.aTester.length > 1 ? 's' : ''}` : ''}</small></span>
  </button>`;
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

// Met au frais avec un « Annuler » à portée de main.
async function auFrais(slug, nom) {
  const r = await agir({ type: 'frais', projets: [slug], frais: true }, { silencieux: true });
  if (r) toast(`${nom} est au frais.`, { action: 'Annuler', surAction: () => agir({ type: 'frais', projets: [slug], frais: false }) });
}

// La pince : un toucher ou un glissé vers le bas décroche le bon.
function brancherPinces(racine) {
  for (const pince of racine.querySelectorAll('[data-decrocher]')) {
    const t = pince.closest('.ticket');
    let y0 = null, dy = 0;
    pince.onpointerdown = e => { y0 = e.clientY; dy = 0; pince.setPointerCapture(e.pointerId); t.classList.add('tire'); };
    pince.onpointermove = e => {
      if (y0 === null) return;
      dy = Math.max(0, e.clientY - y0);
      t.style.transform = `translateY(${dy}px) rotate(calc(var(--r) + ${Math.min(dy / 6, 18)}deg))`;
    };
    const lacher = () => {
      if (y0 === null) return;
      y0 = null;
      t.classList.remove('tire');
      if (dy >= SEUIL || dy < 6) { // assez tiré, ou simple toucher
        t.style.transform = '';
        t.classList.add('tombe');
        setTimeout(() => auFrais(t.dataset.projet, t.dataset.nom), 420);
      } else t.style.transform = '';
    };
    pince.onpointerup = lacher;
    pince.onpointercancel = () => { y0 = null; t.classList.remove('tire'); t.style.transform = ''; };
    pince.onclick = e => { if (e.detail === 0) { t.classList.add('tombe'); setTimeout(() => auFrais(t.dataset.projet, t.dataset.nom), 420); } }; // clavier
  }
}

export function rendre(racine, d, _arg, { barre, pied }) {
  const visibles = d.projets.filter(p => !estAuFrais(p));
  const frais = d.projets.filter(estAuFrais).sort((a, b) => a.meta.nom.localeCompare(b.meta.nom));
  const enAttente = visibles.filter(p => p.aTester.length && p.meta.etat !== 'fini')
    .sort((a, b) => (plusAncien(a) || '9999').localeCompare(plusAncien(b) || '9999'));
  const total = enAttente.reduce((s, p) => s + p.aTester.length, 0);
  const derniere = p => p.journal[0]?.date || '';
  const feux = visibles.filter(p => p.meta.etat === 'feu').sort((a, b) => b.aTester.length - a.aTester.length || derniere(b).localeCompare(derniere(a)));
  const veille = visibles.filter(p => p.meta.etat === 'veille').sort((a, b) => a.meta.nom.localeCompare(b.meta.nom));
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
    <div class="titre"><h2 id="t-feu">Sur le feu</h2><p>Tourne la manette pour allumer ou éteindre un feu. Le nom ouvre le projet.</p></div>
    ${feux.length + veille.length ? `<div class="plaque">${[...feux, ...veille].map(p => brûleur(p, d)).join('')}</div>`
      : '<p class="vide">Aucun projet sur la plaque. Allume-en un, ou ressors-en un du frais.</p>'}
  </section>

  <section class="frigo" aria-labelledby="t-frais">
    <div class="titre"><h2 id="t-frais">Au frais</h2><p>${frais.length ? 'Cachés pour l’instant, rien n’est perdu. Touche une étiquette pour la ressortir.' : 'Rien au frais. Décroche un bon du rail avec sa pince pour le ranger ici.'}</p></div>
    <div class="chambre">
      ${frais.map(p => etiquette(p, d)).join('')}
      <button class="btn discret" data-ui="focus">Ne garder qu’une catégorie…</button>
    </div>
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

  brancherPinces(racine);

  racine.onclick = e => {
    const ui = e.target.closest('[data-ui]')?.dataset.ui;
    if (ui === 'idee') noterIdee(filtre === 'tout' ? 'autre' : filtre);
    else if (ui === 'projet') allumerProjet();
    else if (ui === 'categories') gererCategories();
    else if (ui === 'focus') garderCategorie();
    const f = e.target.closest('[data-filtre]');
    if (f) { filtre = f.dataset.filtre; rendre(racine, d, null, { barre, pied }); }
    const b = e.target.closest('[data-bascule]');
    if (b) {
      const feu = b.closest('.feu');
      const allumer = feu.classList.contains('eteint');
      feu.classList.toggle('eteint', !allumer); // la flamme et la manette bougent tout de suite
      b.disabled = true;
      setTimeout(() => agir({ type: 'etat', projet: feu.dataset.projet, etat: allumer ? 'feu' : 'veille' }), 450);
    }
    const s = e.target.closest('[data-sortir]');
    if (s) { s.classList.add('sort'); setTimeout(() => agir({ type: 'frais', projets: [s.dataset.sortir], frais: false }), 300); }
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
