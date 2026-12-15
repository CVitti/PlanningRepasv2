/*
 * sync-indicator.js — Indicateur de synchronisation du header.
 *
 * « ↑ Sync... » pendant l'envoi, « ✓ Synchronisé » pendant 3 s après un
 * succès, « ⚠ Erreur sync » tant qu'une erreur n'est pas résolue (un clic
 * relance la sauvegarde).
 */

let state = 'idle';
let hideTimer = null;
let retryHandler = null;

const LABELS = { saving: '↑ Sync...', ok: '✓ Synchronisé', error: '⚠ Erreur sync', idle: '' };

function paint() {
  const el = document.getElementById('sync');
  if (!el) return;
  el.textContent = LABELS[state];
  el.className = `sync sync-${state}`;
  el.title = state === 'error' ? 'Cliquer pour réessayer' : '';
}

export function setSync(next) {
  state = next;
  clearTimeout(hideTimer);
  if (next === 'ok') hideTimer = setTimeout(() => setSync('idle'), 3000);
  paint();
}

/** Branche l'indicateur sur l'élément du header (appelé après chaque montage). */
export function mountSyncIndicator(onRetry) {
  retryHandler = onRetry;
  const el = document.getElementById('sync');
  if (el) el.addEventListener('click', () => state === 'error' && retryHandler?.());
  paint();
}
