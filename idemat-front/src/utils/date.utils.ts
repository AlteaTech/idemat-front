/** Date locale au format yyyy-MM-dd (toISOString() convertirait en UTC et pourrait renvoyer la veille). */
export function formatDateApi(date: Date): string {
  const annee = String(date.getFullYear()).padStart(4, '0');
  const mois = String(date.getMonth() + 1).padStart(2, '0');
  const jour = String(date.getDate()).padStart(2, '0');
  return `${annee}-${mois}-${jour}`;
}
