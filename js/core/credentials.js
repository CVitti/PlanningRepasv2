/*
 * credentials.js — Token GitHub et identifiant du Gist.
 *
 * Ils sont stockés uniquement dans le localStorage de l'appareil : ils ne
 * transitent jamais par le Gist et ne sont pas partagés entre appareils.
 * Chaque personne utilisant le site a donc ses propres données.
 */

const K_TOKEN = 'planningRepas.token';
const K_GIST = 'planningRepas.gistId';

export const getToken = () => localStorage.getItem(K_TOKEN);
export const setToken = (t) => localStorage.setItem(K_TOKEN, t);
export const clearToken = () => localStorage.removeItem(K_TOKEN);

export const getGistId = () => localStorage.getItem(K_GIST);
export const setGistId = (id) => localStorage.setItem(K_GIST, id);
/** Supprime réellement l'identifiant (et pas seulement en mémoire). */
export const clearGistId = () => localStorage.removeItem(K_GIST);

export function clearAll() {
  clearToken();
  clearGistId();
}

/**
 * Extrait un identifiant de Gist d'une saisie : accepte l'identifiant seul
 * ou l'URL complète du Gist. Renvoie null si le format est invalide
 * (un identifiant de Gist est hexadécimal).
 */
export function normalizeGistId(input) {
  const s = String(input || '').trim().replace(/\/+$/, '');
  const last = s.split('/').pop().split('#')[0].split('?')[0];
  return /^[0-9a-f]{8,64}$/i.test(last) ? last : null;
}
