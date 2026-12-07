#!/usr/bin/env node
// Serveur MCP « flamme » : les sessions Claude lisent et mettent à jour Flamme Services.
// Chaque outil écrit un seul commit dans le dépôt privé, comme le site.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, extname } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { creerClient } from '../js/github.js';
import { parseProjet, parseIdee, slugify, estAuFrais } from '../js/format.js';
import { contexteProjet, contexteTout } from '../js/contexte.js';
import { resoudreProjet, trouverTest, resoudreCategorie } from './outils.js';

const DEPOT = { proprio: 'cuttyflam04', depot: 'flamme-donnees' };
const SITE = 'https://cuttyflam04.github.io/flamme-services/';
const MO = 1024 * 1024;

function lireCle() {
  if (process.env.FLAMME_CLE) return process.env.FLAMME_CLE.trim();
  try { return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(); }
  catch { throw new Error("Pas de clé GitHub : définis FLAMME_CLE ou connecte-toi avec « gh auth login »."); }
}

let client;
const leClient = () => (client ??= creerClient({ ...DEPOT, cle: lireCle() }));

function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function charger() {
  const c = leClient();
  const chemins = await c.arbre();
  const aLire = chemins.filter(p => p === 'categories.json' || /^(projets|idees)\/[^/]+\.md$/.test(p));
  const f = {};
  for (let i = 0; i < aLire.length; i += 8) await Promise.all(aLire.slice(i, i + 8).map(async p => { f[p] = await c.lire(p); }));
  const categories = JSON.parse(f['categories.json'] || '[]');
  const projets = Object.keys(f).filter(p => p.startsWith('projets/')).map(p => {
    const slug = p.slice(8, -3);
    return { ...parseProjet(f[p]), slug, brut: f[p], tableaux: chemins.filter(t => t.startsWith(`projets/${slug}/tableaux/`)) };
  });
  const idees = Object.keys(f).filter(p => p.startsWith('idees/')).map(p => ({ ...parseIdee(f[p]), slug: p.slice(6, -3) }))
    .sort((a, b) => (b.meta.date || '').localeCompare(a.meta.date || ''));
  return { projets, idees, categories };
}

const texte = t => ({ content: [{ type: 'text', text: t }] });
const erreur = e => ({ content: [{ type: 'text', text: e.message || String(e) }], isError: true });
const sur = fn => async args => { try { return await fn(args); } catch (e) { return erreur(e); } };

async function ecrire(op) {
  const r = await leClient().executer(op, aujourdhui());
  return r.commit ? `${r.message} (enregistré)` : 'Rien à changer.';
}

// ffmpeg si présent : clips de plus de 20 Mo → WebM 720p, grosses images → WebP 2000 px, vignette pour chaque clip.
function ffmpeg(args) {
  try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'ignore' }); return true; } catch { return false; }
}
function preparerMedias(chemins = []) {
  const sortie = [], notes = [];
  const tmp = mkdtempSync(join(tmpdir(), 'flamme-'));
  try {
    for (const chemin of chemins) {
      if (!existsSync(chemin)) { notes.push(`introuvable : ${chemin}`); continue; }
      const ext = extname(chemin).toLowerCase();
      const base = slugify(basename(chemin, ext)) || 'media';
      const video = ['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v'].includes(ext);
      const taille = statSync(chemin).size;
      if (video) {
        let fichier = chemin, nom = `${base}${ext}`;
        if (taille > 20 * MO) {
          const webm = join(tmp, `${base}.webm`);
          if (ffmpeg(['-i', chemin, '-vf', 'scale=-2:min(720\\,ih)', '-c:v', 'libvpx-vp9', '-b:v', '2500k', '-c:a', 'libopus', '-b:a', '96k', webm])) { fichier = webm; nom = `${base}.webm`; }
        }
        const vignette = join(tmp, `${base}-vignette.webp`);
        const aVignette = ffmpeg(['-ss', '0.5', '-i', chemin, '-frames:v', '1', '-vf', 'scale=min(1280\\,iw):-2', vignette]);
        if (statSync(fichier).size <= 45 * MO) sortie.push({ nom, octets: new Uint8Array(readFileSync(fichier)) });
        else notes.push(`${basename(chemin)} trop lourd même compressé : seule la vignette est gardée`);
        if (aVignette) sortie.push({ nom: `${base}-vignette.webp`, octets: new Uint8Array(readFileSync(vignette)) });
      } else {
        let fichier = chemin, nom = `${base}${ext}`;
        if (taille > 2 * MO) {
          const webp = join(tmp, `${base}.webp`);
          if (ffmpeg(['-i', chemin, '-vf', 'scale=min(2000\\,iw):-2', '-quality', '82', webp])) { fichier = webp; nom = `${base}.webp`; }
        }
        sortie.push({ nom, octets: new Uint8Array(readFileSync(fichier)) });
      }
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  return { medias: sortie, notes };
}

const serveur = new McpServer({ name: 'flamme', version: '1.0.0' }, {
  instructions: `Flamme Services est le tableau de suivi de tous les projets de l'utilisateur (${SITE}). `
    + "Quand une session ajoute quelque chose à tester en jeu ou dans l'appli, appelle flamme_ajouter_test. "
    + "Quand l'utilisateur confirme qu'un test marche, flamme_test_fait. En fin de session, flamme_prochaine_etape et une note avec flamme_journal. "
    + "Un projet se désigne par son nom, son slug ou le nom de son dossier.",
});

const P = z.string().describe('Nom du projet, son slug ou le nom de son dossier de travail');

serveur.registerTool('flamme_projet', {
  description: "Lire où en est un projet : prochaine étape, tests en attente, fait, journal, tableaux.",
  inputSchema: { nom: P },
}, sur(async ({ nom }) => {
  const { projets } = await charger();
  const p = resoudreProjet(nom, projets);
  const tab = p.tableaux.length ? `\n\nTableaux : ${p.tableaux.join(', ')}` : '';
  return texte(`slug : ${p.slug}\n\n${p.brut}${tab}`);
}));

serveur.registerTool('flamme_tests_en_attente', {
  description: 'Tout ce qui attend un test, tous projets confondus, du plus ancien au plus récent.',
  inputSchema: {},
}, sur(async () => {
  const { projets } = await charger();
  const frais = projets.filter(estAuFrais).map(p => p.meta.nom);
  const l = projets.filter(p => p.meta.etat !== 'fini' && !estAuFrais(p)).flatMap(p => p.aTester.map(t => ({ p, t })))
    .sort((a, b) => (a.t.date || '9').localeCompare(b.t.date || '9'))
    .map(({ p, t }) => `- [${p.meta.nom}] ${t.texte}${t.ou ? ` (${t.ou})` : ''}${t.date ? ` — depuis le ${t.date}` : ''}`);
  const note = frais.length ? `\n\n(Au frais, donc ignorés : ${frais.join(', ')}.)` : '';
  return texte((l.length ? l.join('\n') : 'Rien à tester. Le passe est vide.') + note);
}));

serveur.registerTool('flamme_ajouter_test', {
  description: "Ajouter une chose à tester par l'utilisateur (en jeu, dans l'appli…). Une phrase courte qui dit quoi vérifier.",
  inputSchema: { projet: P, texte: z.string().min(1), ou: z.string().optional().describe('Où tester : « en jeu », « sur téléphone »…') },
}, sur(async ({ projet, texte: t, ou }) => {
  const p = resoudreProjet(projet, (await charger()).projets);
  return texte(await ecrire({ type: 'test-ajout', projet: p.slug, texte: t, ou: ou || '' }));
}));

serveur.registerTool('flamme_test_fait', {
  description: "Cocher un test que l'utilisateur a confirmé. Le texte peut être un morceau unique du test.",
  inputSchema: { projet: P, texte: z.string().min(1) },
}, sur(async ({ projet, texte: t }) => {
  const p = resoudreProjet(projet, (await charger()).projets);
  const test = trouverTest(t, p.aTester);
  return texte(await ecrire({ type: 'test-fait', projet: p.slug, texte: test.texte }));
}));

serveur.registerTool('flamme_prochaine_etape', {
  description: 'Remplacer la prochaine étape du projet (une ou deux phrases).',
  inputSchema: { projet: P, texte: z.string().min(1) },
}, sur(async ({ projet, texte: t }) => {
  const p = resoudreProjet(projet, (await charger()).projets);
  return texte(await ecrire({ type: 'prochaine', projet: p.slug, texte: t }));
}));

serveur.registerTool('flamme_etat', {
  description: 'Changer l\'état du projet : feu (en cours), veille (en pause), fini.',
  inputSchema: { projet: P, etat: z.enum(['feu', 'veille', 'fini']) },
}, sur(async ({ projet, etat }) => {
  const p = resoudreProjet(projet, (await charger()).projets);
  return texte(await ecrire({ type: 'etat', projet: p.slug, etat }));
}));

serveur.registerTool('flamme_journal', {
  description: 'Ajouter une note datée au journal du projet (Markdown sans titres : listes et gras seulement). Ce qui a été fait, décidé, appris.',
  inputSchema: { projet: P, texte: z.string().min(1) },
}, sur(async ({ projet, texte: t }) => {
  const p = resoudreProjet(projet, (await charger()).projets);
  return texte(await ecrire({ type: 'journal', projet: p.slug, texte: t }));
}));

serveur.registerTool('flamme_noter_idee', {
  description: 'Noter une idée (pas encore un projet), avec images ou courts clips locaux en option.',
  inputSchema: {
    nom: z.string().min(1), texte: z.string().default(''),
    categorie: z.string().default('autre').describe('id ou nom de catégorie : minecraft, skyrim, appli, extension, site-web, motion, video, autre…'),
    chemins_medias: z.array(z.string()).optional().describe('Chemins absolus de fichiers image ou vidéo'),
  },
}, sur(async ({ nom, texte: t, categorie, chemins_medias }) => {
  const { categories } = await charger();
  const cat = resoudreCategorie(categorie, categories);
  const { medias, notes } = preparerMedias(chemins_medias);
  const r = await ecrire({ type: 'idee-creer', nom, texte: t, categorie: cat, medias });
  return texte([r, ...notes].join('\n'));
}));

serveur.registerTool('flamme_idees', {
  description: 'Lister les idées notées, éventuellement d\'une seule catégorie.',
  inputSchema: { categorie: z.string().optional() },
}, sur(async ({ categorie }) => {
  const { idees, categories } = await charger();
  const cat = categorie ? resoudreCategorie(categorie, categories) : null;
  const l = idees.filter(i => !cat || i.meta.categorie === cat)
    .map(i => `- ${i.meta.nom} [${i.meta.categorie}, ${i.meta.date}] ${i.corps.trim().split('\n')[0].slice(0, 140)}`);
  return texte(l.join('\n') || 'Aucune idée.');
}));

serveur.registerTool('flamme_creer_projet', {
  description: 'Allumer un nouveau projet.',
  inputSchema: { nom: z.string().min(1), categorie: z.string().default('autre'), dossier: z.string().optional().describe('Nom du dossier de travail, pour retrouver le projet depuis une session') },
}, sur(async ({ nom, categorie, dossier }) => {
  const { categories } = await charger();
  return texte(await ecrire({ type: 'projet-creer', nom, categorie: resoudreCategorie(categorie, categories), dossier: dossier || '' }));
}));

serveur.registerTool('flamme_contexte', {
  description: "Texte de contexte prêt à coller dans une autre IA : un projet, ou tous si aucun n'est donné.",
  inputSchema: { projet: z.string().optional() },
}, sur(async ({ projet }) => {
  const { projets, idees, categories } = await charger();
  return texte(projet ? contexteProjet(resoudreProjet(projet, projets), idees, categories) : contexteTout(projets, idees, categories));
}));

await serveur.connect(new StdioServerTransport());
