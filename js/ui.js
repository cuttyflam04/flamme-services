// Petits outils d'affichage partagés par les vues.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function md(texte) {
  if (!window.marked || !window.DOMPurify) return `<p>${esc(texte).replace(/\n/g, '<br>')}</p>`;
  return window.DOMPurify.sanitize(window.marked.parse(String(texte || ''), { breaks: true }));
}

const SVG = {
  retour: '<path d="M15 5 8 12l7 7"/>',
  chercher: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  lune: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  copier: '<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>',
  cle: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
};
export const svg = (nom, titre = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[nom]}</svg>${titre ? `<span>${esc(titre)}</span>` : ''}`;

// Une image qui vient du dépôt privé : chargée ensuite par hydrater()
export function img(chemin, alt = '', classe = '') {
  if (!chemin) return '';
  if (chemin.startsWith('medias/')) return `<img data-media="${esc(chemin)}" alt="${esc(alt)}" class="${classe}" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">`;
  return `<img src="${esc(chemin)}" alt="${esc(alt)}" class="${classe}">`;
}

export const lettre = nom => `<span class="lettre" aria-hidden="true">${esc((nom || '?').trim().charAt(0).toUpperCase())}</span>`;
export const iconeProjet = p => (p.meta.icone ? img(p.meta.icone, '') : lettre(p.meta.nom));

export function iconeCat(cats, id) {
  const c = cats.find(x => x.id === id) || cats.find(x => x.id === 'autre') || { icone: 'icones/autre.svg', nom: id };
  return { html: img(c.icone || 'icones/flamme.svg', '', 'ico'), nom: c.nom || id };
}

export function toast(message, { erreur = false, action, surAction, duree = 5000 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (erreur ? ' erreur' : '');
  t.textContent = message;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = () => { t.remove(); surAction(); };
    t.append(b);
  }
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), action ? duree * 2 : duree);
}

export function jours(date, aujourdhui) {
  if (!date) return 0;
  return Math.max(0, Math.round((new Date(aujourdhui + 'T12:00') - new Date(date + 'T12:00')) / 864e5));
}
export const depuis = n => (n === 0 ? "depuis aujourd'hui" : n === 1 ? 'depuis hier' : `depuis ${n} j`);

export async function copier(texte, nomFichier) {
  try {
    await navigator.clipboard.writeText(texte);
    toast('Copié. Colle-le dans l’IA de ton choix.');
  } catch {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texte], { type: 'text/markdown' }));
    a.download = nomFichier;
    a.click();
    toast('Le presse-papiers est bloqué : le texte a été enregistré en fichier.');
  }
}
