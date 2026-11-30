import {AbstractControl, ValidationErrors} from '@angular/forms';

/** Refuse une date antérieure à aujourd'hui ; aujourd'hui est accepté. */
export function dateNonPasseeValidator(control: AbstractControl<Date | null>): ValidationErrors | null {
  const date = control.value;
  if (!date) return null;
  const aujourdhui = new Date();
  aujourdhui.setHours(0, 0, 0, 0);
  return date < aujourdhui ? {datePassee: true} : null;
}
