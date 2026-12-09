export interface VehiculeIdematModel {
  immatriculation: string;
  zoneJ1?: string;
  zoneF3?: number;
  enAttente: boolean;
  /** Date de fin d'affectation (carte temporaire), format ISO yyyy-MM-dd. */
  dateFin?: string;
}
