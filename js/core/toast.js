/*
 * toast.js — Retours d'action non bloquants (succès, erreur, info).
 * Les erreurs restent affichées plus longtemps pour laisser le temps de lire.
 */

const ICONS = { success: '✓', error: '⚠', info: 'ℹ' };

export function toast(message, type = 'info') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.textContent = ICONS[type] || '';
  const text = document.createElement('span');
  text.textContent = message; // textContent : aucun risque d'injection
  el.append(icon, text);
  el.addEventListener('click', () => el.remove());
  box.append(el);
  setTimeout(() => el.classList.add('toast-out'), type === 'error' ? 6000 : 3500);
  setTimeout(() => el.remove(), type === 'error' ? 6400 : 3900);
}

export const toastSuccess = (m) => toast(m, 'success');
export const toastError = (m) => toast(m, 'error');
export const toastInfo = (m) => toast(m, 'info');
