/*
 * reload.js — Rechargement complet de l'application (équivalent de Ctrl+F5).
 *
 * Le site n'a pas de service worker : un simple rechargement réutilise les
 * fichiers gardés en cache par le navigateur (GitHub Pages autorise environ
 * 10 minutes), et une application installée sur l'écran d'accueil n'a pas de
 * bouton « actualiser ». On re-télécharge donc d'abord chaque fichier du site
 * déjà chargé (page, modules JS, CSS, icônes) en contournant le cache
 * (fetch « cache: reload », qui remplace aussi l'entrée en cache), puis on
 * recharge la page, qui trouve alors partout la dernière version.
 */

import { VERSION } from '../version.js';
import { Storage } from './storage.js';
import { confirmDialog } from './modal.js';
import { toastInfo, toastSuccess } from './toast.js';

const FLAG = 'planningRepas.reloadedFrom';

/** Fichiers du site déjà chargés par la page (même origine uniquement). */
function ownFiles() {
  const urls = new Set([location.href.split('#')[0]]);
  for (const entry of performance.getEntriesByType('resource')) {
    const url = new URL(entry.name);
    if (url.origin === location.origin) urls.add(url.href.split('#')[0]);
  }
  return [...urls];
}

export async function hardReload() {
  // Rien ne doit se perdre : on envoie d'abord les modifications en attente.
  if (Storage.hasPending()) await Storage.flush().catch(() => {});
  if (Storage.hasPending() && !(await confirmDialog(
    'Des modifications n’ont pas pu être synchronisées et seront perdues si tu recharges maintenant.',
    { title: 'Recharger quand même ?', okLabel: 'Recharger', danger: true }))) return;
  toastInfo('Téléchargement de la dernière version…');
  // Une erreur réseau sur un fichier n'empêche pas de recharger les autres.
  await Promise.allSettled(ownFiles().map((url) => fetch(url, { cache: 'reload' })));
  sessionStorage.setItem(FLAG, VERSION);
  location.reload();
}

/** Après un rechargement demandé : confirme la version désormais chargée. */
export function announceReload() {
  const from = sessionStorage.getItem(FLAG);
  if (from === null) return;
  sessionStorage.removeItem(FLAG);
  toastSuccess(from === VERSION ? `Application rechargée : déjà à jour (v${VERSION}).`
    : `Application mise à jour : v${from} → v${VERSION}.`);
}
