// Données inventées pour le mode démo (localhost + ?demo). Rien de réel ici.
const lanterne = `---
nom: Lanterne
categorie: appli
etat: feu
dossier: Lanterne-App
icone:
---

## Prochaine étape
Brancher le mode nuit sur le capteur de lumière.

## À tester
- [ ] Le mode nuit s'allume tout seul le soir · sur téléphone · 2026-11-20
- [ ] Glisser vers le haut · puis vers le bas ferme la fiche · en jeu · 2026-12-01
- [ ] Les icônes restent nettes après rotation

## Fait
- [x] Écran d'accueil avec la liste des lampes · 2026-11-18
- [x] Réglage de l'intensité · 2026-11-15

## Journal
### 2026-12-01
Le geste de fermeture est codé, reste à le sentir en main.

### 2026-11-20
Mode nuit esquissé.
`.replace(/\n/g, '\r\n');

const boussole = `---
nom: Boussole de forge
categorie: minecraft
etat: feu
dossier:
icone:
---

## Prochaine étape
Faire pointer l'aiguille vers la forge la plus proche, même sous terre.

## À tester
- [ ] L'aiguille tremble près d'une enclume · en jeu · 2026-12-06
- [ ] Recette visible dans le livre de recettes · en jeu · 2026-12-06

## Fait
- [x] Modèle 3D de la boussole · 2026-12-02

## Journal
### 2026-12-06
Premier essai en jeu, l'aiguille tourne dans le bon sens.
`;

const brumes = `---
nom: Brumes du Nord
categorie: skyrim
etat: veille
dossier:
icone:
---

## Prochaine étape
Reprendre quand le menu principal sera fini.

## À tester

## Fait

## Journal
`;

export const donneesDemo = {
  'categories.json': JSON.stringify([
    { id: 'minecraft', nom: 'Minecraft', icone: 'icones/minecraft.svg' },
    { id: 'skyrim', nom: 'Skyrim', icone: 'icones/skyrim.svg' },
    { id: 'appli', nom: 'Appli', icone: 'icones/appli.svg' },
    { id: 'extension', nom: 'Extension', icone: 'icones/extension.svg' },
    { id: 'site-web', nom: 'Site web', icone: 'icones/site-web.svg' },
    { id: 'motion', nom: 'Motion', icone: 'icones/motion.svg' },
    { id: 'video', nom: 'Vidéo', icone: 'icones/video.svg' },
    { id: 'autre', nom: 'Autre', icone: 'icones/autre.svg' },
  ]),
  'projets/lanterne.md': lanterne,
  'projets/boussole-de-forge.md': boussole,
  'projets/brumes-du-nord.md': brumes,
  'projets/boussole-de-forge/tableaux/progression.md': '# Progression\n\n| Niveau | Effet |\n|---|---|\n| 1 | L\'aiguille pointe la forge |\n| 2 | Elle vibre près des minerais |\n',
  'idees/plante-qui-chante.md': '---\nnom: Plante qui chante\ncategorie: minecraft\ndate: 2026-12-05\n---\nUne fleur qui joue une note quand on passe à côté. Accordées ensemble, elles forment une mélodie.\n',
  'idees/onglet-souvenir.md': "---\nnom: Onglet souvenir\ncategorie: extension\ndate: 2026-11-28\n---\nUne extension qui rouvre l'onglet qu'on a fermé il y a un an, jour pour jour.\n",
};
