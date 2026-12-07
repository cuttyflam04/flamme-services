// Page d'une idée : grand média, texte, et « Allumer ce projet ».
import { esc, md, iconeCat, img } from '../ui.js';
import { agir } from '../etat.js';

export function rendre(racine, d, slug, { barre, pied }) {
  const i = d.idees.find(x => x.slug === slug);
  if (!i) { racine.innerHTML = `${barre({ retour: true })}<p class="vide">Cette idée n'existe plus. Elle a peut-être été allumée en projet.</p>`; return; }
  const cat = iconeCat(d.categories, i.meta.categorie);
  const clips = i.meta.medias.filter(m => /\.(webm|mp4|mov)$/i.test(m));
  const vignettes = new Set(clips.map(c => c.replace(/\.[^.]+$/, '-vignette.webp')));
  const images = i.meta.medias.filter(m => /\.(webp|png|jpe?g|gif)$/i.test(m) && !(clips.length && vignettes.has(m)));
  racine.innerHTML = `${barre({ retour: true })}
  <article class="feuille">
    <div class="sous">${cat.html.replace('class="ico"', 'class="ico" style="filter:none"')} ${esc(cat.nom)}${i.meta.date ? ` · notée le ${esc(i.meta.date)}` : ''}</div>
    <h1 style="font-family:var(--marker);font-weight:400;font-size:clamp(40px,6vw,76px);line-height:.95;margin:8px 0 0">${esc(i.meta.nom)}</h1>
    ${clips.length + images.length ? `<div class="galerie">
      ${clips.map(c => `<video controls preload="metadata" data-media="${esc(c)}" data-poster="${esc(c.replace(/\.[^.]+$/, '-vignette.webp'))}"></video>`).join('')}
      ${images.map(m => img(m, '')).join('')}
    </div>` : ''}
    <div class="rendu">${md(i.corps)}</div>
    <div class="outils"><button class="btn chaud" data-ui="allumer">Allumer ce projet</button></div>
  </article>
  ${pied()}`;
  racine.onclick = async e => {
    if (e.target.closest('[data-ui="allumer"]')) {
      const r = await agir({ type: 'idee-allumer', idee: slug });
      if (r?.slug) location.hash = 'projet-' + r.slug;
    }
  };
  racine.onchange = racine.onsubmit = null;
}
