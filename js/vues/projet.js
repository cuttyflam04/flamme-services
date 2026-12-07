// Page d'un projet : prochaine étape, bon de tests, tableaux, journal, export.
import { esc, md, iconeProjet, iconeCat, svg, copier, jours, depuis, toast } from '../ui.js';
import { agir, etat, slugify } from '../etat.js';
import { estAuFrais } from '../format.js';
import { contexteProjet, contexteIcone } from '../contexte.js';
import { editerTexte } from './formulaires.js';
import { reduireImage } from '../medias.js';

const ongletOuvert = new Map();
const titreTableau = (chemin, texte) => (texte.match(/^#\s+(.+)$/m)?.[1] || chemin.split('/').pop().replace(/\.md$/, '').replace(/-/g, ' '));

export function rendre(racine, d, slug, { barre, pied }) {
  const p = d.projets.find(x => x.slug === slug);
  if (!p) {
    racine.innerHTML = `${barre({ retour: true })}<p class="vide">Ce projet n'existe pas, ou plus.</p>`;
    return;
  }
  const cat = iconeCat(d.categories, p.meta.categorie);
  const tableaux = p.tableaux.map(c => ({ c, texte: etat.fichiers[c] || '' }));
  const actif = tableaux.find(t => t.c === ongletOuvert.get(slug)) || tableaux[0];

  racine.innerHTML = `${barre({ retour: true })}
  <article class="feuille">
    <div class="projet-tete">
      <label class="grande-pastille" title="Changer l'icône">${iconeProjet(p)}<input type="file" accept="image/*" data-ui="icone" hidden></label>
      <div>
        <h1>${esc(p.meta.nom)}</h1>
        <div class="sous">
          <span>${cat.html.replace('class="ico"', 'class="ico" style="filter:none"')} ${esc(cat.nom)}</span>
          ${p.meta.dossier ? `<span>Dossier : ${esc(p.meta.dossier)}</span>` : ''}
          <span class="etat-choix" role="group" aria-label="État du projet">
            ${[['feu', 'Sur le feu'], ['veille', 'En veille'], ['fini', 'Fini']].map(([e, l]) => `<button data-etat="${e}" aria-pressed="${p.meta.etat === e}">${l}</button>`).join('')}
          </span>
          <button class="btn discret frais-bascule" data-frais="${estAuFrais(p) ? 'non' : 'oui'}">${estAuFrais(p) ? 'Sortir du frais' : 'Mettre au frais'}</button>
        </div>
      </div>
    </div>
    <div class="prochaine">
      <p class="label">Prochaine étape</p>
      <div class="modifiable"><div class="texte">${esc(p.prochaine) || '<em>Rien de noté.</em>'}</div><button class="lien-mini" data-ui="prochaine">Modifier</button></div>
    </div>
    <div class="outils">
      <button class="btn" data-ui="contexte">${'Copier le contexte'}</button>
      <button class="btn discret" data-ui="contexte-icone">Contexte pour une icône</button>
    </div>
  </article>

  <div class="colonnes" style="margin-top:26px">
    <article class="ticket" data-projet="${esc(slug)}">
      <h3>À tester</h3>
      <div class="meta"><span>${p.aTester.length} en attente</span></div>
      ${p.aTester.length ? `<ul>${p.aTester.map(t => `<li><label><input type="checkbox" data-test="${esc(t.texte)}"><span class="txt">${esc(t.texte)}<span class="ou">${[t.ou, t.date ? `attend ${depuis(jours(t.date, d.aujourdhui))}` : ''].filter(Boolean).map(esc).join(' · ')}</span></span></label></li>`).join('')}</ul>` : '<p>Rien à tester.</p>'}
      <form class="ajout-test" data-ui="ajout"><input type="text" name="texte" placeholder="Ajouter un test" aria-label="Ajouter un test"><input type="text" name="ou" placeholder="où ?" aria-label="Où le tester" style="max-width:30%"><button aria-label="Ajouter">+</button></form>
    </article>
    <article class="feuille" style="margin:0">
      <h2>Fait</h2>
      <details><summary>${p.fait.length} étape${p.fait.length > 1 ? 's' : ''} terminée${p.fait.length > 1 ? 's' : ''}</summary>
        <ul class="liste-fait">${p.fait.map(t => `<li>${esc(t.texte)}${t.date ? ` <small>${esc(t.date)}</small>` : ''}</li>`).join('')}</ul>
      </details>
    </article>
  </div>

  <article class="feuille">
    <h2>Tableaux</h2>
    ${tableaux.length ? `<div class="onglets" role="tablist">${tableaux.map(t => `<button role="tab" aria-selected="${t === actif}" data-onglet="${esc(t.c)}">${esc(titreTableau(t.c, t.texte))}</button>`).join('')}</div>
      <div class="rendu" role="tabpanel">${md(actif.texte)}</div>` : '<p>Aucun tableau. Un tableau sert pour la progression du gameplay, un brainstorming, une feuille de route…</p>'}
    <div class="outils">
      ${actif ? '<button class="btn discret" data-ui="modifier-tableau">Modifier ce tableau</button>' : ''}
      <button class="btn discret" data-ui="nouveau-tableau">Nouveau tableau</button>
    </div>
  </article>

  <article class="feuille">
    <h2>Journal</h2>
    <form data-ui="note"><label class="aide" for="note">Ajouter une note du jour</label><textarea id="note" name="texte" style="min-height:80px"></textarea><div class="outils"><button class="btn">Noter</button></div></form>
    ${p.journal.map(j => `<div class="journal-entree"><time>${esc(j.date)}</time><div class="rendu">${md(j.texte)}</div></div>`).join('') || '<p>Le journal est vide.</p>'}
  </article>
  ${pied()}`;

  // Les images du journal pointent vers medias/ : on les charge par l'API
  for (const im of racine.querySelectorAll('.rendu img[src^="medias/"]')) { im.dataset.media = im.getAttribute('src'); im.removeAttribute('src'); }

  racine.onclick = async e => {
    const ui = e.target.closest('[data-ui]')?.dataset.ui;
    const et = e.target.closest('[data-etat]')?.dataset.etat;
    const ong = e.target.closest('[data-onglet]')?.dataset.onglet;
    if (et && et !== p.meta.etat) agir({ type: 'etat', projet: slug, etat: et });
    const fr = e.target.closest('[data-frais]')?.dataset.frais;
    if (fr) agir({ type: 'frais', projets: [slug], frais: fr === 'oui' });
    if (ong) { ongletOuvert.set(slug, ong); rendre(racine, d, slug, { barre, pied }); }
    if (ui === 'prochaine') editerTexte({ titre: 'Prochaine étape', valeur: p.prochaine, aide: 'Une ou deux phrases : la prochaine chose concrète à faire.', surEnregistrer: t => agir({ type: 'prochaine', projet: slug, texte: t }) });
    if (ui === 'contexte') copier(contexteProjet(p, d.idees, d.categories), `${slug}-contexte.md`);
    if (ui === 'contexte-icone') copier(contexteIcone(p, d.categories), `${slug}-icone.md`);
    if (ui === 'modifier-tableau') editerTexte({ titre: titreTableau(actif.c, actif.texte), valeur: actif.texte, aide: 'Markdown, tableaux compris.', surEnregistrer: t => agir({ type: 'tableau-ecrire', projet: slug, nom: actif.c.split('/').pop().replace(/\.md$/, ''), texte: t, original: actif.texte }) });
    if (ui === 'nouveau-tableau') editerTexte({ titre: 'Nouveau tableau', champNom: true, valeur: '# \n\n| Colonne | Colonne |\n|---|---|\n|  |  |\n', aide: 'Markdown, tableaux compris.', bouton: 'Créer', surEnregistrer: (t, nom) => { ongletOuvert.set(slug, `projets/${slug}/tableaux/${slugify(nom)}.md`); return agir({ type: 'tableau-ecrire', projet: slug, nom, texte: t, nouveau: true }); } });
  };
  racine.onchange = async e => {
    if (e.target.matches('[data-ui="icone"]')) {
      const f = e.target.files[0];
      if (!f) return;
      try { const r = await reduireImage(f, 512); agir({ type: 'icone-projet', projet: slug, octets: r.octets, ext: r.ext }); }
      catch (err) { toast(err.message, { erreur: true }); }
      return;
    }
    const c = e.target.closest('input[data-test]');
    if (c?.checked) { c.disabled = true; setTimeout(() => agir({ type: 'test-fait', projet: slug, texte: c.dataset.test }), 650); }
  };
  racine.onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    const texte = f.elements.texte.value.trim();
    if (!texte) return;
    if (f.dataset.ui === 'ajout') agir({ type: 'test-ajout', projet: slug, texte, ou: f.elements.ou.value.trim() });
    if (f.dataset.ui === 'note') agir({ type: 'journal', projet: slug, texte });
  };
}

export { svg };
