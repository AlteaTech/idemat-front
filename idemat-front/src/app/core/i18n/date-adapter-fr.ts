import {Injectable} from '@angular/core';
import {NativeDateAdapter} from '@angular/material/core';

// NativeDateAdapter lit la saisie avec Date.parse, qui interprète 05/12/2026 comme le 12 mai :
// on impose la lecture jj/mm/aaaa.
@Injectable()
export class DateAdapterFr extends NativeDateAdapter {
  override parse(value: unknown): Date | null {
    const saisie = String(value ?? '').trim();
    if (!saisie) return null;

    const parties = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(saisie);
    if (!parties) return this.invalid();

    const [jour, mois, annee] = parties.slice(1).map(Number);
    const date = new Date(annee, mois - 1, jour);
    const existe = date.getFullYear() === annee && date.getMonth() === mois - 1 && date.getDate() === jour;
    return existe ? date : this.invalid();
  }

  // Firefox n'expose pas toujours le premier jour de la semaine de la locale.
  override getFirstDayOfWeek(): number {
    return 1;
  }
}
