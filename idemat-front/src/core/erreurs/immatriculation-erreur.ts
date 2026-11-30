import {HttpErrorResponse} from '@angular/common/http';

/**
 * Message du back si l'immatriculation est refusée car déjà enregistrée ou en attente, sinon null (#546).
 * Le back ne renvoie pas de code d'erreur : le texte doit rester aligné sur
 * BusinessMessages.Idemat.immatriculationDejaUtilisee.
 */
export function messageImmatriculationDejaUtilisee(err: HttpErrorResponse): string | null {
  const message: unknown = err.status === 400 ? err.error?.message : null;
  return typeof message === 'string'
    && message.startsWith("L'immatriculation ")
    && message.endsWith(' est déjà enregistrée ou en attente de validation.')
    ? message
    : null;
}
