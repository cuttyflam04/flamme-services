// Images réduites et clips allégés dans le navigateur, avant l'envoi.
export class ErreurMedia extends Error {}

const MO = 1024 * 1024;
export const LIMITE_CLIP = 20 * MO;
export const LIMITE_RECOMPRESSE = 45 * MO;

const versOctets = async blob => new Uint8Array(await blob.arrayBuffer());
const enBlob = (canvas, type, q) => new Promise(r => canvas.toBlob(r, type, q));

export async function reduireImage(fichier, cote = 2000) {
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
  return new Promise((ok, ko) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.src = URL.createObjectURL(fichier);
    v.onloadedmetadata = () => ok(v);
    v.onerror = () => ko(new ErreurMedia("Ce format de vidéo n'est pas lu par ce navigateur. Exporte-la en MP4."));
  });
}

async function image(v, t) {
  await new Promise(r => { v.onseeked = r; v.currentTime = Math.min(t, Math.max(0, v.duration - 0.1)); });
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
  await new Promise(r => { v.onseeked = r; });
  rec.start(1000);
  await v.play();
  await new Promise(r => {
    const tour = () => {
      if (v.ended || v.paused) return r();
      ctx.drawImage(v, 0, 0, c.width, c.height);
      surProgres(v.currentTime / v.duration);
      requestAnimationFrame(tour);
    };
    tour();
    v.onended = r;
  });
  rec.stop();
  await fini;
  URL.revokeObjectURL(v.src);
  const blob = new Blob(morceaux, { type: 'video/webm' });
  surProgres(1);
  if (blob.size > LIMITE_RECOMPRESSE) return { vignette, tropLourd: true };
  return { octets: await versOctets(blob), ext: 'webm', vignette, tropLourd: false };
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
