/*
 * dates.js — Manipulation des dates du planning.
 *
 * Les clés de date (« AAAA-MM-JJ ») sont toujours calculées en heure locale :
 * toISOString() travaille en UTC et décalerait les repas d'un jour autour
 * de minuit, d'où ces fonctions dédiées.
 */

export const DOW_LONG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export const DOW_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

const pad = (n) => String(n).padStart(2, '0');

/** Date JS → clé locale « AAAA-MM-JJ ». */
export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Clé « AAAA-MM-JJ » → Date locale à minuit. */
export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Ajoute n jours à une clé (passe par setDate pour gérer les changements d'heure). */
export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export const dowOf = (key) => fromKey(key).getDay();

/** « ven. 18/12 » */
export function shortLabel(key) {
  const d = fromKey(key);
  return `${DOW_SHORT[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** « 18/12 » : la date seule. */
export function dateLabel(key) {
  const d = fromKey(key);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

/** « Vendredi 18 décembre » */
export function longLabel(key) {
  const d = fromKey(key);
  return `${DOW_LONG[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Date et heure d'un horodatage ISO : « mar. 15/12 à 18 h 20 ». */
export function whenLabel(iso) {
  const d = new Date(iso);
  return `${shortLabel(toKey(d))} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
}
