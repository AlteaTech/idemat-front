import {HttpErrorResponse} from '@angular/common/http';
import {FichierIdematParam} from '../../models/idemat/fichier-idemat-param.model';

// Extensions, signatures et messages identiques à ceux du back (FichierHelper).
const MIME_PAR_EXTENSION = new Map<string, string>([
  ['pdf', 'application/pdf'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['gif', 'image/gif'],
]);
const ZONE_ENTETE_PDF = 1024;

/** Message d'erreur si le fichier est refusé (extension ou contenu non conforme), sinon null (idbatv7#547). */
export async function verifierFichier(file: File): Promise<string | null> {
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
