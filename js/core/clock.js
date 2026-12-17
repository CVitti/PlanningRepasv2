/*
 * clock.js — Mise à jour de l'affichage avec l'heure.
 *
 * L'écran ne dépend pas que des données : le jour courant, les créneaux
 * dépassés, le prochain repas et la semaine courante changent avec l'heure.
 * Sans ce module, une application restée ouverte (en arrière-plan sur le
 * téléphone) garde l'affichage de la veille jusqu'à la prochaine action.
 *
 * Toutes les minutes et au retour au premier plan, on compare un repère
 * (getKey) à sa dernière valeur ; s'il a changé, onChange(avant, après) est
 * appelé. On attend que l'utilisateur ait fini (fenêtre ouverte, saisie ou
 * glisser-déposer en cours) pour ne pas lui retirer l'écran sous les doigts.
 */

const busy = () => {
  if (document.querySelector('.modal-overlay, .dragging')) return true;
  const a = document.activeElement;
  return !!(a && a.closest('#view') && a.matches('input, textarea, select'));
};

export function watchClock(getKey, onChange, intervalMs = 60_000) {
  let last = getKey();
  const check = () => {
    const key = getKey();
    if (key === last || busy()) return; // occupé : nouvel essai au prochain passage
    const before = last;
    last = key;
    onChange(before, key);
  };
  setInterval(check, intervalMs);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
