import {TypeInscription} from './inscription-idemat.model';

export interface ContratIdematModel {
  idEnseigne: string;
  urlEnseigne: string;
  nomEnseigne: string;
  logoUrl: string;
  allowAchatPassages: boolean;
  allowCarteDematerialisee: boolean;
  allowCartePhysique: boolean;
  allowImmatriculationsParticuliers: boolean;
  allowImmatriculationsProfessionnels: boolean;
  demandeZoneJ1F3: boolean;
  communes: { id: number; nom: string; codePostal: string }[];
  mentionsLegales?: string;
  hasGuideTri: boolean;
  hasDecompteUnites: boolean;
  /** Seul type de compte ouvert à l'inscription ; null si l'usager doit choisir. */
  typeInscriptionUnique: TypeInscription | null;
}
