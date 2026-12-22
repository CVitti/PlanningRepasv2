/*
 * sync-indicator.js — Indicateur de synchronisation du header.
 *
 * « ↑ Sync... » pendant l'envoi, « ✓ Synchronisé » pendant 3 s après un
 * succès, « ⚠ Erreur sync » tant qu'une erreur n'est pas résolue (un clic
 * relance la sauvegarde).
 *
 * Le symbole et le texte sont dans deux éléments : sur téléphone, le texte
 * est masqué (mobile.css), sinon il élargissait l'en-tête au-delà de
 * l'écran ; le libellé complet reste dans l'infobulle.
 */

let state = 'idle';
let hideTimer = null;
let retryHandler = null;

const LABELS = { saving: ['↑', 'Sync...'], ok: ['✓', 'Synchronisé'], error: ['⚠', 'Erreur sync'], idle: ['', ''] };

function paint() {
  const el = document.getElementById('sync');
  if (!el) return;
  const [sym, text] = LABELS[state];
  el.replaceChildren();
  if (sym) {
    const s = document.createElement('span');
    s.textContent = sym;
    const t = document.createElement('span');
    t.className = 'sync-text';
    t.textContent = ` ${text}`;
    el.append(s, t);
  }
  el.className = `sync sync-${state}`;
  el.title = state === 'error' ? `${sym} ${text} : cliquer pour réessayer` : sym ? `${sym} ${text}` : '';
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
