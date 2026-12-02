import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MAT_DIALOG_DATA, MatDialogModule, MatDialogRef} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatSelectModule} from '@angular/material/select';
import {MatDatepickerModule} from '@angular/material/datepicker';
import {MatIconModule} from '@angular/material/icon';
import {ZONES_J1} from '../../../constantes/inscription.constantes';
import {preparerFichier} from '../../../core/fichiers/fichier-idemat';
import {MajusculeOnlyDirective} from '../../../directives/majuscule-only.directive';
import {AlphaNumOnlyDirective} from '../../../directives/alpha-num-only.directive';
import {ChiffresOnlyDirective} from '../../../directives/chiffres-only.directive';
import {formatDateApi} from '../../../utils/date.utils';
import {dateNonPasseeValidator} from '../../../validateurs/date-non-passee.validator';
import {VehiculeFormModel} from '../../../models/forms/vehicule-form.model';
import {AjouterVehiculeDialogData, AjouterVehiculeDialogResult} from '../../../models/idemat/ajouter-vehicule-dialog.model';

@Component({
  selector: 'app-ajouter-vehicule-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatIconModule, MajusculeOnlyDirective, AlphaNumOnlyDirective, ChiffresOnlyDirective],
  templateUrl: './ajouter-vehicule-dialog.component.html',
  styleUrl: './ajouter-vehicule-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AjouterVehiculeDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<AjouterVehiculeDialogComponent>);
  protected readonly data = inject<AjouterVehiculeDialogData>(MAT_DIALOG_DATA);

  protected fileCarteGrise = signal<File | null>(null);
  protected erreurFichier = signal('');

  readonly zonesJ1 = ZONES_J1;
  protected readonly aujourdhui = new Date();

  protected form = new FormGroup<VehiculeFormModel>({
    immatriculation: new FormControl(this.data.immatriculation ?? '', {nonNullable: true, validators: [Validators.required]}),
    zoneJ1: new FormControl('', {
      nonNullable: true,
      validators: this.data.contrat.demandeZoneJ1F3 ? [Validators.required] : [],
    }),
    zoneF3: new FormControl('', {
      nonNullable: true,
      validators: this.data.contrat.demandeZoneJ1F3
        ? [Validators.required, Validators.pattern('^[0-9]+$')]
        : [Validators.pattern('^[0-9]+$')],
    }),
    temporaire: new FormControl(false, {nonNullable: true}),
    dateFin: new FormControl<Date | null>(null),
  });

  constructor() {
    this.form.controls.temporaire.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(temporaire => this.onTemporaireChange(temporaire));
  }

  get contrat() { return this.data.contrat; }
  get showZones() { return this.data.contrat.demandeZoneJ1F3; }

  protected async onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.fileCarteGrise.set(null);
    this.erreurFichier.set('');
    if (!file) return;

    const resultat = await preparerFichier(file);
    // Un autre fichier a été choisi pendant la lecture
    if (input.files?.[0] !== file) return;
    if (typeof resultat === 'string') {
      this.erreurFichier.set(resultat);
      input.value = '';
    } else {
      this.fileCarteGrise.set(resultat);
    }
  }

  private onTemporaireChange(temporaire: boolean): void {
    const dateFin = this.form.controls.dateFin;
    dateFin.setValidators(temporaire ? [Validators.required, dateNonPasseeValidator] : null);
    dateFin.reset();
  }

  protected onConfirmer(): void {
    if (this.form.invalid) return;
    if (!this.fileCarteGrise()) { this.erreurFichier.set('Veuillez joindre la carte grise'); return; }
    const {immatriculation, zoneJ1, zoneF3, temporaire, dateFin} = this.form.getRawValue();
    const label = this.showZones && zoneJ1 && zoneF3
      ? `${immatriculation} (${zoneJ1}-${zoneF3} kg)`
      : immatriculation;
    const result: AjouterVehiculeDialogResult = {
      label, immatriculation, zoneJ1, zoneF3,
      fileCarteGrise: this.fileCarteGrise(),
      ...(temporaire && dateFin && {dateFin: formatDateApi(dateFin)}),
    };
    this.dialogRef.close(result);
  }

  protected onAnnuler(): void {
    this.dialogRef.close(undefined);
  }
}
