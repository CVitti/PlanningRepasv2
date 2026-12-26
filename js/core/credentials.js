/*
 * credentials.js — Token GitHub et identifiant du Gist.
 *
 * Ils sont stockés uniquement sur l'appareil : ils ne transitent jamais par
 * le Gist et ne sont pas partagés entre appareils. Chaque personne utilisant
 * le site a donc ses propres données.
 *
 * Deux façons de se connecter :
 *  - l'écran de configuration : identifiants gardés dans le localStorage
 *    (connexion durable) ;
 *  - le lien de connexion (#token=…&gist=…, voir readLinkCredentials) :
 *    identifiants gardés dans le sessionStorage de l'onglet seulement. Ce
 *    lien sert aux appareils qui ne conservent rien d'une session à l'autre ;
 *    rien n'y reste une fois l'onglet fermé.
 * Si le navigateur refuse tout stockage, les identifiants restent en mémoire
 * jusqu'au rechargement de la page.
 */

const K_TOKEN = 'planningRepas.token';
const K_GIST = 'planningRepas.gistId';

const memory = new Map();

/** Accès protégé à un stockage : certains navigateurs le refusent (exception). */
function safe(fn, fallback = null) {
  try { return fn(); } catch { return fallback; }
}
const read = (k) => safe(() => sessionStorage.getItem(k)) ?? safe(() => localStorage.getItem(k)) ?? memory.get(k) ?? null;
/** Écrit dans le stockage voulu ; en mémoire s'il est refusé. */
function write(k, v, session = false) {
  const ok = safe(() => { (session ? sessionStorage : localStorage).setItem(k, v); return true; }, false);
  if (!ok) memory.set(k, v);
}
/**
 * Efface une valeur là où elle est lue : celle du lien (onglet) si elle
 * existe, sans toucher à la connexion durable de l'appareil ; « all »
 * efface partout (déconnexion volontaire).
 */
function remove(k, all = false) {
  const inSession = safe(() => sessionStorage.getItem(k) !== null, false);
  safe(() => sessionStorage.removeItem(k));
  if (all || !inSession) safe(() => localStorage.removeItem(k));
  memory.delete(k);
}

export const getToken = () => read(K_TOKEN);
export const setToken = (t) => write(K_TOKEN, t);
export const clearToken = () => remove(K_TOKEN);

export const getGistId = () => read(K_GIST);
export const setGistId = (id) => write(K_GIST, id);
/** Supprime réellement l'identifiant (et pas seulement en mémoire). */
export const clearGistId = () => remove(K_GIST);

/** Efface les identifiants (identifiants invalides). */
export function clearAll() {
  clearToken();
  clearGistId();
}

/** Déconnexion volontaire : efface tout, lien et connexion durable. */
export function logout() {
  remove(K_TOKEN, true);
  remove(K_GIST, true);
}

/** Vrai si la connexion vient du lien (identifiants limités à l'onglet). */
export const isLinkSession = () => safe(() => sessionStorage.getItem(K_TOKEN) !== null, false);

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

/** Format d'un token GitHub : lettres, chiffres et « _ » (ghp_…, github_pat_…). */
const TOKEN_RE = /^[A-Za-z0-9_]{20,255}$/;

/**
 * Lien de connexion : …/#token=<token>&gist=<identifiant ou URL du Gist>.
 *
 * Les identifiants sont dans l'ancre (après « # ») et non dans la requête
 * (« ? ») : le navigateur n'envoie jamais l'ancre au serveur, ils ne
 * passent donc ni par GitHub Pages ni par l'en-tête Referer. Ils sont retirés
 * de la barre d'adresse dès la lecture (history.replaceState), avant tout
 * affichage, puis gardés pour l'onglet seulement (sessionStorage).
 *
 * @returns {null|{ok: true}|{ok: false, message: string}} null : pas de lien
 */
export function readLinkCredentials() {
  const hash = location.hash.replace(/^#\/?/, '');
  if (!/(^|&)token=/.test(hash)) return null;
  const params = new URLSearchParams(hash);
  // Adresse nettoyée tout de suite, même si le lien est invalide.
  history.replaceState(null, '', `${location.pathname}${location.search}#/planning`);
  const token = (params.get('token') || '').trim();
  const gist = normalizeGistId(params.get('gist'));
  if (!TOKEN_RE.test(token)) return { ok: false, message: 'Lien de connexion invalide : token mal formé.' };
  if (!gist) return { ok: false, message: 'Lien de connexion invalide : identifiant du Gist absent ou mal formé.' };
  // Pour cet onglet seulement : une connexion durable de l'appareil reste
  // intacte (le sessionStorage est lu en premier).
  write(K_TOKEN, token, true);
  write(K_GIST, gist, true);
  return { ok: true };
}

/** Lien de connexion de cet appareil (à garder en favori sur l'autre appareil). */
export function connectionLink() {
  const base = `${location.origin}${location.pathname}`;
  return `${base}#token=${encodeURIComponent(getToken())}&gist=${encodeURIComponent(getGistId())}`;
}
