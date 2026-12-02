import {HttpErrorResponse} from '@angular/common/http';
import {FichierIdematParam} from '../../models/idemat/fichier-idemat-param.model';
import {TAILLE_MAX_FICHIER_MO, TAILLE_MAX_FICHIER_OCTETS} from '../../constantes/fichiers.constantes';

// Extensions, signatures et messages identiques à ceux du back (FichierHelper).
const MIME_PAR_EXTENSION = new Map<string, string>([
  ['pdf', 'application/pdf'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['gif', 'image/gif'],
]);
const ZONE_ENTETE_PDF = 1024;
// Au-delà, Safari iOS ne dessine plus le canvas (limite ~16,7 millions de pixels).
const PIXELS_MAX_CANVAS = 16_000_000;
const QUALITES_JPEG = [0.85, 0.7];
const FACTEUR_REDUCTION_DIMENSIONS = 0.75;
const ESSAIS_REDUCTION_MAX = 8;

/**
 * Fichier prêt à l'envoi, ou message d'erreur s'il est refusé (idbatv7#547).
 * Au-delà de la taille max, une image est recompressée en JPEG pour passer dessous ; un PDF est refusé.
 */
export async function preparerFichier(file: File): Promise<File | string> {
  const erreur = await verifierFichier(file);
  if (erreur) return erreur;
  if (file.size <= TAILLE_MAX_FICHIER_OCTETS) return file;
  if (mimeSelonExtension(file.name) === 'application/pdf') {
    return `Le fichier "${file.name}" dépasse la taille maximale autorisée (${TAILLE_MAX_FICHIER_MO} Mo).`;
  }
  return await reduireImage(file)
    ?? `Le fichier "${file.name}" n'a pas pu être réduit sous ${TAILLE_MAX_FICHIER_MO} Mo.`;
}

/** Message d'erreur si le fichier est refusé (extension ou contenu non conforme), sinon null. */
async function verifierFichier(file: File): Promise<string | null> {
  const mimeAttendu = mimeSelonExtension(file.name);
  if (!mimeAttendu) {
    return `Le fichier "${file.name}" est refusé : seuls les fichiers .pdf, .jpg, .jpeg, .png et .gif sont acceptés.`;
  }
  let mimeReel: string | null;
  try {
    mimeReel = detecterMime(new Uint8Array(await file.slice(0, ZONE_ENTETE_PDF).arrayBuffer()));
  } catch {
    return `Le fichier "${file.name}" n'a pas pu être lu.`;
  }
  return mimeReel === mimeAttendu
    ? null
    : `Le fichier "${file.name}" est refusé : son contenu ne correspond pas à son extension.`;
}

/**
 * Message du back si une pièce jointe est refusée, sinon null.
 * Le back ne renvoie pas de code d'erreur : le texte doit rester aligné sur
 * BusinessMessages.Idemat.fichierFormatRefuse et fichierContenuInvalide.
 */
export function messageFichierRefuse(err: HttpErrorResponse): string | null {
  const message: unknown = err.status === 400 ? err.error?.message : null;
  return typeof message === 'string' && message.startsWith('Le fichier "') && message.includes('" est refusé : ')
    ? message
    : null;
}

/** Le type MIME vient de l'extension : `file.type` est vide si le système ne connaît pas le format. */
export function toFichier(file: File): Promise<FichierIdematParam> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // dataUrl format: "data:<mimeType>;base64,<base64>" — on extrait uniquement la partie base64
      const base64 = (reader.result as string).split(',')[1];
      resolve({base64, mimeType: mimeSelonExtension(file.name) ?? file.type, nomFichier: file.name});
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Toujours en JPEG, même depuis un PNG ou un GIF : c'est le seul format où la compression fait vraiment
 * baisser le poids. Le fichier est renommé en .jpg, sinon le contrôle extension/contenu (front et back) le rejetterait.
 */
async function reduireImage(file: File): Promise<File | null> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, {imageOrientation: 'from-image'});
  } catch {
    return null;
  }
  try {
    let echelle = Math.min(1, Math.sqrt(PIXELS_MAX_CANVAS / (image.width * image.height)));
    for (let essai = 0; essai < ESSAIS_REDUCTION_MAX; essai++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * echelle));
      canvas.height = Math.max(1, Math.round(image.height * echelle));
      const contexte = canvas.getContext('2d');
      if (!contexte) return null;
      // Fond blanc : le JPEG n'a pas de transparence, sinon elle deviendrait noire
      contexte.fillStyle = 'white';
      contexte.fillRect(0, 0, canvas.width, canvas.height);
      contexte.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const qualite of QUALITES_JPEG) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', qualite));
        if (blob && blob.size <= TAILLE_MAX_FICHIER_OCTETS) {
          return new File([blob], nomEnJpg(file.name), {type: 'image/jpeg'});
        }
      }
      echelle *= FACTEUR_REDUCTION_DIMENSIONS;
    }
    return null;
  } finally {
    image.close();
  }
}

function nomEnJpg(nom: string): string {
  const point = nom.lastIndexOf('.');
  return `${point < 0 ? nom : nom.slice(0, point)}.jpg`;
}

function mimeSelonExtension(nom: string): string | undefined {
  const point = nom.lastIndexOf('.');
  return point < 0 ? undefined : MIME_PAR_EXTENSION.get(nom.slice(point + 1).toLowerCase());
}

function detecterMime(octets: Uint8Array): string | null {
  const entete = Array.from(octets, o => String.fromCharCode(o)).join('');
  if (entete.startsWith('\xFF\xD8\xFF')) return 'image/jpeg';
  if (entete.startsWith('\x89PNG\r\n\x1A\n')) return 'image/png';
  if (entete.startsWith('GIF87a') || entete.startsWith('GIF89a')) return 'image/gif';
  if (entete.includes('%PDF-')) return 'application/pdf';
  return null;
}
