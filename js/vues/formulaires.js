// Fenêtres : noter une idée, allumer un projet, ajouter une catégorie, éditer un texte.
import { esc, toast } from '../ui.js';
import { agir, brouillon, donnees } from '../etat.js';
import { estAuFrais } from '../format.js';
import { preparerFichiers, reduireImage, ErreurMedia } from '../medias.js';

const dlg = () => document.getElementById('dialogue');
const options = (cats, choisie) => cats.map(c => `<option value="${esc(c.id)}"${c.id === choisie ? ' selected' : ''}>${esc(c.nom)}</option>`).join('');

function ouvrir(html, surEnvoi, { idBrouillon } = {}) {
  const d = dlg();
  d.innerHTML = html;
  const form = d.querySelector('form');
  if (idBrouillon) {
    const b = brouillon.lire(idBrouillon);
    for (const [k, v] of Object.entries(b)) if (form.elements[k] && form.elements[k].type !== 'file') form.elements[k].value = v;
    form.oninput = () => brouillon.ecrire(idBrouillon, Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === 'string')));
  }
  form.querySelector('[data-fermer]').onclick = () => d.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const bouton = form.querySelector('[type=submit]');
    bouton.disabled = true;
    try {
      const ok = await surEnvoi(form);
      if (ok !== false) { if (idBrouillon) brouillon.effacer(idBrouillon); d.close(); }
    } finally { bouton.disabled = false; }
  };
  d.showModal();
  form.querySelector('input, textarea')?.focus();
  return form;
}

export function noterIdee(categorieParDefaut = 'autre') {
  const { categories } = donnees();
  let fichiers = [];
  const form = ouvrir(`<form>
    <h2>Noter une idée</h2>
    <label>Le nom, même provisoire<input type="text" name="nom" required></label>
    <label>L'idée<textarea name="texte" placeholder="Écris comme dans Obsidian. Le Markdown marche."></textarea></label>
    <label>Catégorie<select name="categorie">${options(categories, categorieParDefaut)}</select></label>
    <label class="depot" tabindex="0">Glisse des images ou de courts clips ici, ou clique pour choisir
      <input type="file" name="fichiers" accept="image/*,video/*" multiple hidden></label>
    <div class="apercus"></div>
    <div class="progres" hidden><i></i></div>
    <p class="aide" data-etat></p>
    <div class="ligne"><button type="button" class="btn discret" data-fermer>Annuler</button><button type="submit" class="btn chaud">Piquer l'idée</button></div>
  </form>`, async f => {
    const etatTxt = f.querySelector('[data-etat]');
    const barre = f.querySelector('.progres');
    let medias = [];
    if (fichiers.length) {
      barre.hidden = false;
      try {
        const r = await preparerFichiers(fichiers, (nom, p) => { etatTxt.textContent = `Préparation de ${nom}… ${Math.round(p * 100)} %`; barre.firstChild.style.width = `${p * 100}%`; });
        medias = r.medias;
        r.avertissements.forEach(a => toast(a));
      } catch (e) {
        etatTxt.textContent = e instanceof ErreurMedia ? e.message : 'Un fichier n’a pas pu être préparé.';
        barre.hidden = true;
        return false;
      }
      etatTxt.textContent = 'Envoi…';
    }
    const r = await agir({ type: 'idee-creer', nom: f.elements.nom.value, texte: f.elements.texte.value, categorie: f.elements.categorie.value, medias });
    if (!r) return false;
  }, { idBrouillon: 'idee' });
  const zone = form.querySelector('.depot');
  const champ = form.elements.fichiers;
  const montrer = () => {
    form.querySelector('.apercus').innerHTML = fichiers.map(f => `<figure>${f.type.startsWith('image/') ? `<img src="${URL.createObjectURL(f)}" alt="">` : '<div class="lettre" style="height:64px;border-radius:0">▶</div>'}<figcaption>${esc(f.name.slice(0, 18))}</figcaption></figure>`).join('');
  };
  champ.onchange = () => { fichiers = [...fichiers, ...champ.files]; montrer(); };
  zone.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); champ.click(); } };
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('survol'); };
  zone.ondragleave = () => zone.classList.remove('survol');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('survol'); fichiers = [...fichiers, ...e.dataTransfer.files]; montrer(); };
}

export function allumerProjet() {
  const { categories } = donnees();
  ouvrir(`<form>
    <h2>Allumer un projet</h2>
    <label>Nom du projet<input type="text" name="nom" required></label>
    <label>Catégorie<select name="categorie">${options(categories, 'autre')}</select></label>
    <label>Dossier sur ton PC (facultatif)<input type="text" name="dossier" placeholder="Nom du dossier dans Projects"></label>
    <div class="ligne"><button type="button" class="btn discret" data-fermer>Annuler</button><button type="submit" class="btn chaud">Allumer</button></div>
  </form>`, async f => {
    const r = await agir({ type: 'projet-creer', nom: f.elements.nom.value, categorie: f.elements.categorie.value, dossier: f.elements.dossier.value.trim() });
    if (!r) return false;
    location.hash = 'projet-' + r.slug;
  }, { idBrouillon: 'projet' });
}

export function gererCategories() {
  const { categories } = donnees();
  ouvrir(`<form>
    <h2>Catégories</h2>
    ${categories.map(c => `<label>${esc(c.id)}<input type="text" name="cat-${esc(c.id)}" value="${esc(c.nom)}"></label>`).join('')}
    <label>Nouvelle catégorie (facultatif)<input type="text" name="nouvelle" placeholder="ex. Jeux de société"></label>
    <label>Son icône (facultatif)<input type="file" name="icone" accept="image/*"></label>
    <div class="ligne"><button type="button" class="btn discret" data-fermer>Fermer</button><button type="submit" class="btn chaud">Enregistrer</button></div>
  </form>`, async f => {
    for (const c of categories) {
      const v = f.elements[`cat-${c.id}`].value.trim();
      if (v && v !== c.nom && !(await agir({ type: 'categorie-renommer', id: c.id, nom: v }))) return false;
    }
    const nouvelle = f.elements.nouvelle.value.trim();
    if (nouvelle) {
      let icone;
      const fichier = f.elements.icone.files[0];
      if (fichier) {
        try { icone = await reduireImage(fichier, 256); } catch (e) { toast(e.message, { erreur: true }); return false; }
      }
      if (!(await agir({ type: 'categorie-ajout', nom: nouvelle, icone }))) return false;
    }
  });
}

export function editerTexte({ titre, valeur = '', aide = '', bouton = 'Enregistrer', champNom = false, surEnregistrer }) {
  ouvrir(`<form>
    <h2>${esc(titre)}</h2>
    ${champNom ? '<label>Nom<input type="text" name="nom" required></label>' : ''}
    <label>${esc(aide)}<textarea name="texte" style="min-height:40vh">${esc(valeur)}</textarea></label>
    <div class="ligne"><button type="button" class="btn discret" data-fermer>Annuler</button><button type="submit" class="btn chaud">${esc(bouton)}</button></div>
  </form>`, async f => ((await surEnregistrer(f.elements.texte.value, f.elements.nom?.value)) ? undefined : false));
}

// Garder une seule catégorie sur l'accueil : tous les autres projets visibles vont au frais, en un seul envoi.
export function garderCategorie() {
  const { projets, categories } = donnees();
  const visibles = projets.filter(p => !estAuFrais(p));
  const presentes = categories.filter(c => visibles.some(p => p.meta.categorie === c.id));
  ouvrir(`<form>
    <h2>Ne garder qu'une catégorie</h2>
    <p class="aide">Les autres projets vont au frais : cachés de l'accueil, rien n'est perdu. Tu les ressors d'un toucher.</p>
    <div class="choix-cat">${presentes.map((c, i) => {
      const n = visibles.filter(p => p.meta.categorie === c.id).length;
      return `<label class="ligne-radio"><input type="radio" name="cat" value="${esc(c.id)}"${i === 0 ? ' checked' : ''}> ${esc(c.nom)} <span class="aide">(${n} projet${n > 1 ? 's' : ''})</span></label>`;
    }).join('')}</div>
    <div class="ligne"><button type="button" class="btn discret" data-fermer>Annuler</button><button type="submit" class="btn chaud">Garder celle-ci</button></div>
  </form>`, async f => {
    const cat = f.elements.cat.value;
    const autres = visibles.filter(p => p.meta.categorie !== cat).map(p => p.slug);
    if (!autres.length) return;
    return (await agir({ type: 'frais', projets: autres, frais: true })) ? undefined : false;
  });
}
