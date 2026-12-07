// Images réduites et clips allégés dans le navigateur, avant l'envoi.
export class ErreurMedia extends Error {}

const MO = 1024 * 1024;
export const LIMITE_CLIP = 20 * MO;
export const LIMITE_RECOMPRESSE = 45 * MO;

const versOctets = async blob => new Uint8Array(await blob.arrayBuffer());
const enBlob = (canvas, type, q) => new Promise(r => canvas.toBlob(r, type, q));

// Attend un évènement, mais pas indéfiniment.
const delai = (p, ms, msg) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new ErreurMedia(msg)), ms))]);

export async function reduireImage(fichier, cote = 2000) {
  // Un SVG reste un SVG : net à toutes les tailles, et souvent minuscule.
  if (fichier.type === 'image/svg+xml' || /.svg$/i.test(fichier.name || '')) {
    if (fichier.size > 300 * 1024) throw new ErreurMedia('Ce SVG est trop lourd (plus de 300 Ko). Exporte-le en PNG.');
    return { octets: await versOctets(fichier), ext: 'svg' };
  }
  let bmp;
  try { bmp = await createImageBitmap(fichier); } catch {
    throw new ErreurMedia("Ce format d'image n'est pas lu par ce navigateur. Exporte-la en JPEG ou PNG.");
  }
  const k = Math.min(1, cote / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const b = await enBlob(c, 'image/webp', 0.85);
  if (!b) throw new ErreurMedia("Impossible de convertir l'image.");
  return { octets: await versOctets(b), ext: 'webp' };
}

function chargerVideo(fichier) {
  return delai(new Promise((ok, ko) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.src = URL.createObjectURL(fichier);
    v.onloadedmetadata = () => ok(v);
    v.onerror = () => ko(new ErreurMedia("Ce format de vidéo n'est pas lu par ce navigateur. Exporte-la en MP4."));
  }), 20000, "Cette vidéo ne s'ouvre pas dans ce navigateur. Exporte-la en MP4.");
}

async function image(v, t) {
  await delai(new Promise(r => { v.onseeked = r; v.currentTime = Math.min(t, Math.max(0, v.duration - 0.1)); }), 15000, "Impossible de lire une image de cette vidéo. Exporte-la en MP4.");
  const k = Math.min(1, 720 / v.videoHeight);
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return versOctets(await enBlob(c, 'image/webp', 0.8));
}

export async function preparerClip(fichier, surProgres = () => {}) {
  const v = await chargerVideo(fichier);
  const vignette = await image(v, 1);
  const ext = (fichier.name.split('.').pop() || 'mp4').toLowerCase();
  if (fichier.size <= LIMITE_CLIP) { surProgres(1); return { octets: await versOctets(fichier), ext, vignette, tropLourd: false }; }
  if (!window.MediaRecorder) return { vignette, tropLourd: true };
  const k = Math.min(1, 720 / v.videoHeight);
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * k / 2) * 2; c.height = Math.round(v.videoHeight * k / 2) * 2;
  const ctx = c.getContext('2d');
  const flux = c.captureStream(30);
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 2_500_000 });
  const morceaux = [];
  rec.ondataavailable = e => e.data.size && morceaux.push(e.data);
  const fini = new Promise(r => { rec.onstop = r; });
  v.currentTime = 0;
  await delai(new Promise(r => { v.onseeked = r; }), 15000, "Impossible de rembobiner cette vidéo. Exporte-la en MP4.");
  rec.start(1000);
  // Seule la fin réelle du clip compte : si la page passe en arrière-plan (écran verrouillé,
  // autre appli), la vidéo se met en pause et l'enregistrement serait tronqué.
  let cache = () => {};
  try {
    await v.play();
    await new Promise((ok, ko) => {
      let image = 0;
      const tour = () => {
        if (v.ended) return ok();
        ctx.drawImage(v, 0, 0, c.width, c.height);
        surProgres(v.currentTime / v.duration);
        requestAnimationFrame(tour);
      };
      v.onended = ok;
      cache = () => { if (document.hidden) ko(new ErreurMedia("L'allègement de la vidéo s'est arrêté parce que la page est passée en arrière-plan. Garde la page ouverte pendant l'envoi, puis réessaie.")); };
      document.addEventListener('visibilitychange', cache);
      // Garde-fou : une vidéo qui n'avance plus pendant 20 s.
      const garde = setInterval(() => { if (v.currentTime === image && !v.ended && !document.hidden) { clearInterval(garde); ko(new ErreurMedia("La vidéo n'avance plus pendant l'allègement. Exporte-la en MP4 plus léger.")); } image = v.currentTime; }, 20000);
      v.addEventListener('ended', () => clearInterval(garde));
      tour();
    });
  } catch (e) {
    try { rec.stop(); } catch { /* déjà arrêté */ }
    throw e instanceof ErreurMedia ? e : new ErreurMedia("Impossible d'alléger cette vidéo dans ce navigateur. Exporte-la en MP4 plus léger.");
  } finally {
    document.removeEventListener('visibilitychange', cache);
  }
  rec.stop();
  await fini;
  URL.revokeObjectURL(v.src);
  // Safari enregistre en MP4 : le type réel vient de l'enregistreur.
  const reel = (rec.mimeType || type || 'video/webm').split(';')[0];
  const blob = new Blob(morceaux, { type: reel });
  surProgres(1);
  if (blob.size > LIMITE_RECOMPRESSE) return { vignette, tropLourd: true };
  return { octets: await versOctets(blob), ext: reel.includes('mp4') ? 'mp4' : 'webm', vignette, tropLourd: false };
}

// Transforme une liste de fichiers choisis en médias prêts à envoyer.
export async function preparerFichiers(fichiers, surProgres = () => {}) {
  const res = [], avertissements = [];
  let n = 0;
  for (const f of fichiers) {
    const base = (f.name.replace(/\.[^.]+$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'media') + (n ? `-${n}` : '');
    n++;
    if (f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(f.name)) {
      const r = await preparerClip(f, p => surProgres(f.name, p));
      res.push({ nom: `${base}-vignette.webp`, octets: r.vignette });
      if (r.tropLourd) avertissements.push(`« ${f.name} » reste trop lourd même allégé : seule sa vignette est gardée.`);
      else res.push({ nom: `${base}.${r.ext}`, octets: r.octets });
    } else {
      const r = await reduireImage(f);
      res.push({ nom: `${base}.${r.ext}`, octets: r.octets });
    }
  }
  return { medias: res, avertissements };
}
