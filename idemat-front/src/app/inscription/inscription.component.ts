import {ChangeDetectionStrategy, Component, computed, inject, OnInit, signal} from '@angular/core';
import {Router, ActivatedRoute} from '@angular/router';
import {AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {map} from 'rxjs/operators';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatSelectModule} from '@angular/material/select';
import {MatSlideToggleModule} from '@angular/material/slide-toggle';
import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {MatIconModule} from '@angular/material/icon';
import {MatDialog} from '@angular/material/dialog';
import {ErrorStateMatcher} from '@angular/material/core';

// Erreur affichée uniquement après perte de focus (touched), jamais pendant la saisie (dirty) —
// le comportement par défaut de Material déclenche sur dirty || touched, ce qui masque
// prématurément les mat-hint (ex. compteur SIRET) et applique le style d'erreur pendant la frappe.
class TouchedErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(control: AbstractControl | null): boolean {
    return !!(control && control.invalid && control.touched);
  }
}

// SIRET : comportement repris tel quel du BO (usager-form) — pas d'ErrorStateMatcher custom
// là-bas, donc Material utilise son défaut (dirty || touched) : validation en direct, dès le
// dernier caractère saisi, sans attendre la perte de focus.
class DirtyOuTouchedErrorStateMatcher implements ErrorStateMatcher {
  isErrorState(control: AbstractControl | null): boolean {
    return !!(control && control.invalid && (control.dirty || control.touched));
  }
}
import {BreakpointObserver, Breakpoints} from '@angular/cdk/layout';
import {toSignal} from '@angular/core/rxjs-interop';
import {ContratIdematServiceAgents} from '../../services/agents/idemat/contrat-idemat-service-agents';
import {ContratIdematModel} from '../../models/idemat/contrat-idemat.model';
import {InscriptionIdematServiceAgents} from '../../services/agents/idemat/inscription-idemat-service-agents';
import {VehiculeInscriptionParam} from '../../models/idemat/vehicule-inscription-param.model';
import {TypeInscription} from '../../models/idemat/inscription-idemat.model';
import {TYPE_INSCRIPTION_PATHS} from '../../constantes/inscription.constantes';
import {routesConstantes} from '../../constantes/routes.constantes';
import {InscriptionIdematFormModel} from '../../models/forms/inscription-idemat-form.model';
import {AjouterVehiculeDialogComponent} from './ajouter-vehicule-dialog/ajouter-vehicule-dialog.component';
import {AjouterVehiculeDialogResult} from '../../models/idemat/ajouter-vehicule-dialog.model';
import {EmailNonEnvoyeDialogComponent} from './email-non-envoye-dialog/email-non-envoye-dialog.component';
import {LinkifyPipe} from '../../pipes/linkify.pipe';
import {messageImmatriculationDejaUtilisee} from '../../core/erreurs/immatriculation-erreur';
import {messageFichierRefuse, preparerFichier} from '../../core/fichiers/fichier-idemat';
import {siretValidator} from '../../validateurs/siret.validator';

@Component({
  selector: 'app-inscription',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule,
            MatSelectModule, MatSlideToggleModule, MatProgressSpinnerModule, MatIconModule, LinkifyPipe],
  templateUrl: './inscription.component.html',
  styleUrl: './inscription.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{provide: ErrorStateMatcher, useClass: TouchedErrorStateMatcher}],
})
export class InscriptionComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly contratService = inject(ContratIdematServiceAgents);
  private readonly inscriptionService = inject(InscriptionIdematServiceAgents);
  private readonly dialog = inject(MatDialog);
  private readonly breakpointObserver = inject(BreakpointObserver);

  protected readonly isDesktop = toSignal(
    this.breakpointObserver.observe([Breakpoints.Medium, Breakpoints.Large, Breakpoints.XLarge])
      .pipe(map(r => r.matches)),
    {initialValue: true}
  );

  protected readonly siretErrorMatcher = new DirtyOuTouchedErrorStateMatcher();

  protected contrat = signal<ContratIdematModel | null>(null);
  protected contratUrl = signal('');
  protected type = signal<TypeInscription>('Part');
  protected enCours = signal(false);
  protected erreurEmail = signal('');
  protected erreurVehicules = signal('');
  protected currentStep = signal(0);

  protected fileCarteIdentite = signal<File | null>(null);
  protected fileJustificatif = signal<File | null>(null);
  protected fileKbis = signal<File | null>(null);
  protected erreurCarteIdentite = signal('');
  protected erreurJustificatif = signal('');
  protected erreurKbis = signal('');

  protected vehicules = signal<AjouterVehiculeDialogResult[]>([]);

  protected form = new FormGroup<InscriptionIdematFormModel>({
    societe: new FormControl('', {nonNullable: true}),
    siret: new FormControl('', {nonNullable: true}),
    nom: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    prenom: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    deuxiemeNom: new FormControl('', {nonNullable: true}),
    deuxiemePrenom: new FormControl('', {nonNullable: true}),
    adresse: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    complementAdresse: new FormControl('', {nonNullable: true}),
    communeContratId: new FormControl<number | null>(null, {validators: [Validators.required]}),
    email: new FormControl('', {nonNullable: true, validators: [Validators.required, Validators.email]}),
    telephone: new FormControl('', {nonNullable: true}),
    cartePhysique: new FormControl(false, {nonNullable: true}),
    mentionsLegales: new FormControl(false, {nonNullable: true, validators: [Validators.requiredTrue]}),
  });

  protected readonly logoUrl = computed(() => this.contrat()?.logoUrl || null);

  protected readonly steps = computed((): string[] => {
    const c = this.contrat();
    if (!c) return [];
    const s: string[] = ['infos'];
    if (c.allowCartePhysique || c.allowCarteDematerialisee) s.push('carte');
    const isPro = this.type() === 'Pro';
    if (isPro ? c.allowImmatriculationsProfessionnels : c.allowImmatriculationsParticuliers) s.push('vehicules');
    s.push('documents');
    s.push('cg');
    return s;
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const contratUrl = params.get('contrat') ?? '';
      const typePath = params.get('type');
      this.contratUrl.set(contratUrl);
      this.type.set(typePath === TYPE_INSCRIPTION_PATHS.Pro ? 'Pro' : 'Part');
      this.updateValidators();
      if (!contratUrl) {
        this.router.navigate(['/' + routesConstantes.lienInvalide], {replaceUrl: true});
        return;
      }
      this.contratService.getContratByUrl(contratUrl).subscribe({
        next: c => {
          const typeUnique = c.typeInscriptionUnique;
          if (typeUnique && typeUnique !== this.type()) {
            this.router.navigate(
              [`/${routesConstantes.creationCompte}/${contratUrl}/${TYPE_INSCRIPTION_PATHS[typeUnique]}`],
              {replaceUrl: true},
            );
            return;
          }
          this.contrat.set(c);
        },
        error: () => this.router.navigate(['/' + routesConstantes.lienInvalide], {replaceUrl: true}),
      });
    });
  }

  private updateValidators(): void {
    const isPro = this.type() === 'Pro';
    const siretCtrl = this.form.controls.siret;
    const societeCtrl = this.form.controls.societe;
    if (isPro) {
      siretCtrl.addValidators([Validators.required, siretValidator]);
      societeCtrl.addValidators(Validators.required);
    } else {
      siretCtrl.clearValidators();
      societeCtrl.clearValidators();
    }
    [siretCtrl, societeCtrl].forEach(c => c.updateValueAndValidity());
  }

  protected retour(): void {
    // Type imposé par le contrat : l'écran de choix renverrait aussitôt sur ce formulaire.
    if (this.contrat()?.typeInscriptionUnique) {
      this.router.navigate(['/' + this.contratUrl()]);
      return;
    }
    this.router.navigate([`/${routesConstantes.creationCompte}/${this.contratUrl()}`]);
  }

  protected onSiretInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chiffresSeuls = input.value.replace(/\D/g, '').slice(0, 14);
    if (chiffresSeuls !== input.value) {
      this.form.controls.siret.setValue(chiffresSeuls);
    }
  }

  protected async onFileChange(event: Event, type: 'ci' | 'jd' | 'kbis'): Promise<void> {
    const {fichier, erreur} = {
      ci: {fichier: this.fileCarteIdentite, erreur: this.erreurCarteIdentite},
      jd: {fichier: this.fileJustificatif, erreur: this.erreurJustificatif},
      kbis: {fichier: this.fileKbis, erreur: this.erreurKbis},
    }[type];
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    fichier.set(null);
    erreur.set('');
    if (!file) return;

    const resultat = await preparerFichier(file);
    // Un autre fichier a été choisi pendant la lecture
    if (input.files?.[0] !== file) return;
    if (typeof resultat === 'string') {
      erreur.set(resultat);
      input.value = '';
    } else {
      fichier.set(resultat);
    }
  }

  protected onAjouterVehicule(): void {
    const dialogRef = this.dialog.open(AjouterVehiculeDialogComponent, {
      data: {contrat: this.contrat()!, isPro: this.type() === 'Pro'},
      width: '95vw',
      maxWidth: '480px',
    });
    dialogRef.afterClosed().subscribe((result: AjouterVehiculeDialogResult | undefined) => {
      if (!result) return;
      this.erreurVehicules.set('');
      this.vehicules.update(list => [...list, result]);
    });
  }

  protected onSupprimerVehicule(vehicule: AjouterVehiculeDialogResult): void {
    this.erreurVehicules.set('');
    this.vehicules.update(list => list.filter(v => v !== vehicule));
  }

  protected suivant(): void {
    const step = this.steps()[this.currentStep()];
    if (step === 'infos') {
      const c = this.form.controls;
      const toCheck = [c.nom, c.prenom, c.adresse, c.communeContratId, c.email];
      if (this.type() === 'Pro') toCheck.push(c.societe, c.siret);
      toCheck.forEach(ctrl => ctrl.markAsTouched());
      if (toCheck.some(ctrl => ctrl.invalid)) return;
    }
    if (step === 'documents') {
      const isPart = this.type() === 'Part';
      const isPro = this.type() === 'Pro';
      let hasError = false;
      if (isPart && !this.fileCarteIdentite()) { this.erreurCarteIdentite.set("Vous devez joindre votre carte d'identité"); hasError = true; }
      if (isPart && !this.fileJustificatif()) { this.erreurJustificatif.set("Vous devez joindre votre justificatif de domicile"); hasError = true; }
      if (isPro && !this.fileKbis()) { this.erreurKbis.set("Vous devez joindre votre Kbis"); hasError = true; }
      if (hasError) return;
    }
    this.currentStep.update(s => s + 1);
  }

  protected precedent(): void {
    if (this.currentStep() === 0) {
      this.retour();
    } else {
      this.currentStep.update(s => s - 1);
    }
  }

  private afficherErreurVehicules(message: string): void {
    this.erreurVehicules.set(message);
    const etape = this.steps().indexOf('vehicules');
    if (!this.isDesktop() && etape >= 0) this.currentStep.set(etape);
    // Laisse Angular afficher le message avant de faire défiler la page jusqu'à lui
    setTimeout(() => document.getElementById('erreurVehicules')?.scrollIntoView({behavior: 'smooth', block: 'center'}));
  }

  protected onSubmit(): void {
    const isPart = this.type() === 'Part';
    const isPro = this.type() === 'Pro';
    this.erreurCarteIdentite.set('');
    this.erreurJustificatif.set('');
    this.erreurKbis.set('');
    this.erreurEmail.set('');
    this.erreurVehicules.set('');

    if (this.form.invalid) return;

    let hasError = false;
    if (isPart && !this.fileCarteIdentite()) { this.erreurCarteIdentite.set("Vous devez joindre votre carte d'identité"); hasError = true; }
    if (isPart && !this.fileJustificatif()) { this.erreurJustificatif.set("Vous devez joindre votre justificatif de domicile"); hasError = true; }
    if (isPro && !this.fileKbis()) { this.erreurKbis.set("Vous devez joindre votre Kbis"); hasError = true; }
    if (hasError) return;

    this.enCours.set(true);
    const raw = this.form.getRawValue();
    this.inscriptionService.inscrire({
      type: this.type(),
      contratUrl: this.contratUrl(),
      nom: raw.nom,
      prenom: raw.prenom,
      adresse: raw.adresse,
      communeContratId: raw.communeContratId!,
      email: raw.email,
      telephone: raw.telephone,
      cartePhysique: raw.cartePhysique,
      mentionsLegales: raw.mentionsLegales,
      deuxiemeNom: raw.deuxiemeNom || undefined,
      deuxiemePrenom: raw.deuxiemePrenom || undefined,
      complementAdresse: raw.complementAdresse || undefined,
      societe: raw.societe || undefined,
      siret: raw.siret || undefined,
      vehicules: this.vehicules().length ? this.vehicules().map((v): VehiculeInscriptionParam => ({
        immatriculation: v.immatriculation,
        zoneJ1: v.zoneJ1 || undefined,
        zoneF3: v.zoneF3 || undefined,
        fileCarteGrise: v.fileCarteGrise ?? undefined,
        dateFin: v.dateFin,
      })) : undefined,
      carteIdentite: isPart ? (this.fileCarteIdentite() ?? undefined) : undefined,
      justificatifDomicile: isPart ? (this.fileJustificatif() ?? undefined) : undefined,
      kbis: isPro ? (this.fileKbis() ?? undefined) : undefined,
    }).subscribe({
      next: (result) => {
        if (!result.emailUsagerEnvoye) {
          this.dialog.open(EmailNonEnvoyeDialogComponent).afterClosed().subscribe(() =>
            this.router.navigate(['/' + routesConstantes.demandeOk], { state: { contratUrl: this.contratUrl() } })
          );
          return;
        }
        this.router.navigate(['/' + routesConstantes.demandeOk], { state: { contratUrl: this.contratUrl() } });
      },
      error: (err) => {
        this.enCours.set(false);
        const erreurImmatriculation = messageImmatriculationDejaUtilisee(err);
        if (erreurImmatriculation) {
          this.afficherErreurVehicules(erreurImmatriculation);
          return;
        }
        const erreurFichier = messageFichierRefuse(err);
        if (erreurFichier) {
          this.erreurEmail.set(erreurFichier);
          return;
        }
        let isEmailError = false;
        if (err.status === 409) {
          this.erreurEmail.set('Un compte existe déjà avec cette adresse e-mail');
          isEmailError = true;
        } else if (err.status === 400 && err.error?.message) {
          this.erreurEmail.set(err.error.message);
          isEmailError = true;
        } else {
          this.erreurEmail.set('Une erreur est survenue, veuillez réessayer');
        }
        if (isEmailError && !this.isDesktop()) {
          this.currentStep.set(this.steps().indexOf('infos'));
        }
      },
    });
  }
}
