// Point d'entrée : clé, routes par #, barre du haut.
import { connecter, cle, brouillon, donnees, ecouter, hydrater, estDemo, etat } from './etat.js';
import { ErreurCle, ErreurReseau } from './github.js';
import { svg, copier, toast } from './ui.js';
import { contexteTout } from './contexte.js';
import * as vueCle from './vues/cle.js';
import * as accueil from './vues/accueil.js';
import * as projet from './vues/projet.js';
import * as idee from './vues/idee.js';
import * as recherche from './vues/recherche.js';

const racine = document.getElementById('racine');
let derniereRoute = null;

function theme() {
  const r = document.documentElement;
  const sombre = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  return sombre ? 'dark' : 'light';
}

export function barre({ retour = false } = {}) {
  const sombre = theme() === 'dark';
  return `<nav class="barre" aria-label="Navigation">
    ${retour ? `<a class="lien-icone gauche" href="#">${svg('retour', 'Le passe')}</a>` : ''}
    <a class="lien-icone" href="#recherche">${svg('chercher', 'Chercher')}</a>
    <button class="lien-icone" data-action="theme" aria-label="${sombre ? 'Passer en mode jour' : 'Passer en mode nuit'}">${svg(sombre ? 'soleil' : 'lune', sombre ? 'Jour' : 'Nuit')}</button>
  </nav>`;
}

function pied() {
  return `<footer class="pied">
    <button class="lien-icone" data-action="contexte-tout">${svg('copier', 'Copier le contexte de tous les projets')}</button>
    ${etat.demo ? '<span>Mode démo : données inventées, rien n’est enregistré.</span>' : `<button class="lien-icone" data-action="oublier">${svg('cle', 'Oublier la clé sur cet appareil')}</button>`}
  </footer>`;
}

// Brouillons des champs de la page (note du journal, nouveau test…) : un rafraîchissement
// de la vue, un rechargement ou une clé expirée ne doivent pas effacer ce qu'on tapait.
const champs = () => [...racine.querySelectorAll('textarea, input[type=text]')].filter(el => !el.closest('dialog'));
const cleChamp = (el, i) => `champ:${location.hash}|${i}|${el.name}|${el.placeholder}`;
function restaurerChamps(actif) {
  champs().forEach((el, i) => {
    const b = brouillon.lire(cleChamp(el, i));
    if (b.v && !el.value) el.value = b.v;
    if (i === actif) { el.focus({ preventScroll: true }); try { el.setSelectionRange(el.value.length, el.value.length); } catch { /* champ sans sélection */ } }
  });
}
racine.addEventListener('input', e => {
  const i = champs().indexOf(e.target);
  if (i < 0) return;
  if (e.target.value) brouillon.ecrire(cleChamp(e.target, i), { v: e.target.value });
  else brouillon.effacer(cleChamp(e.target, i));
});
// Envoyé : le brouillon n'a plus lieu d'être (en cas d'échec, « Réessayer » rejoue l'action).
racine.addEventListener('submit', e => {
  champs().forEach((el, i) => { if (e.target.contains(el)) brouillon.effacer(cleChamp(el, i)); });
}, true);

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const d = donnees();
  const changement = h !== derniereRoute;
  derniereRoute = h;
  let vue = accueil, arg = null;
  if (h.startsWith('projet-')) { vue = projet; arg = h.slice(7); }
  else if (h.startsWith('idee-')) { vue = idee; arg = h.slice(5); }
  else if (h === 'recherche') vue = recherche;
  const defil = changement ? 0 : scrollY;
  const actif = champs().indexOf(document.activeElement);
  vue.rendre(racine, d, arg, { barre, pied });
  restaurerChamps(changement ? -1 : actif);
  hydrater(racine);
  if (changement) { scrollTo(0, 0); racine.focus({ preventScroll: true }); } else scrollTo(0, defil);
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'theme') {
    const t = theme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('flamme.theme', t); } catch { /* stockage absent */ }
    route();
  } else if (a === 'oublier') {
    cle.oublier();
    location.hash = '';
    location.reload();
  } else if (a === 'contexte-tout') {
    const d = donnees();
    copier(contexteTout(d.projets, d.idees, d.categories), 'flamme-contexte.md');
  }
});

async function demarrer(valeur, essaiAuto = false) {
  racine.innerHTML = '<p class="chargement">On allume les feux…</p>';
  try {
    await connecter(valeur);
    if (!estDemo() && !essaiAuto) cle.ecrire(valeur);
    ecouter(route);
    addEventListener('hashchange', route);
    route();
  } catch (e) {
    let msg = 'Impossible de charger les données. Réessaie.';
    if (e instanceof ErreurCle) { cle.oublier(); msg = 'Cette clé ne marche pas. Vérifie qu’elle donne accès au dépôt flamme-donnees, en lecture et écriture.'; }
    else if (e instanceof ErreurReseau) msg = e.message;
    if (e instanceof ErreurReseau && essaiAuto) { racine.innerHTML = `<p class="chargement">${msg}</p>`; toast(msg, { erreur: true, action: 'Réessayer', surAction: () => demarrer(valeur, true) }); return; }
    vueCle.rendre(racine, { erreur: msg, surCle: v => demarrer(v) });
  }
}

const existante = cle.lire();
if (estDemo()) demarrer('');
else if (existante) demarrer(existante, true);
else {
  let motif = '';
  try { motif = sessionStorage.getItem('flamme.motif') || ''; sessionStorage.removeItem('flamme.motif'); } catch { /* stockage absent */ }
  vueCle.rendre(racine, { erreur: motif || undefined, surCle: v => demarrer(v) });
}
