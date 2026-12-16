/*
 * dom.js — Petits utilitaires d'affichage partagés par toutes les vues.
 *
 * Point de vigilance : tout texte saisi par l'utilisateur passe par esc()
 * avant d'être inséré dans du HTML, pour éviter toute injection.
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Échappe une valeur pour l'insérer sans risque dans du HTML (texte ou attribut). */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Construit un élément à partir d'un fragment HTML (dont le contenu a déjà été échappé). */
export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}

/** Comparateur alphabétique français (accents et casse ignorés pour le tri). */
export const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
export const byName = (a, b) => collator.compare(a.name, b.name);

/**
 * Compare deux noms pour détecter un doublon : la casse est ignorée mais pas
 * les accents (« Pates » et « Pâtes » restent deux noms différents).
 */
export function sameName(a, b) {
  return String(a).trim().toLocaleLowerCase('fr') === String(b).trim().toLocaleLowerCase('fr');
}

/** Arrondi à 3 décimales : évite les « 0.30000000000000004 » dans les cumuls. */
export const round3 = (n) => Math.round(n * 1000) / 1000;

/** Formate un nombre à la française (virgule décimale). */
export function fmtNum(n, maxDigits = 2) {
  return Number(n).toLocaleString('fr-FR', { maximumFractionDigits: maxDigits });
}

/**
 * Lit un nombre saisi (accepte la virgule). Renvoie null si le champ est vide
 * (valeur « inconnue ») et NaN si la saisie est invalide.
 */
export function parseNum(str) {
  if (str == null) return null;
  const s = String(str).trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Formate une quantité avec son unité : « 1,5 Unité », « 200 g ». */
export function fmtQty(qty, unit) {
  if (qty == null || qty === '') return unit || '';
  return unit ? `${fmtNum(qty)} ${unit}` : fmtNum(qty);
}

/** Vrai quand l'affichage est en mode mobile (consultation seule). */
/*
 * Mode téléphone : écran étroit, ou écran tactile de faible hauteur (un
 * téléphone tenu à l'horizontale dépasse 760 px de large). La même requête
 * est reprise dans mobile.css : les garder identiques.
 */
export const mobileQuery = window.matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse) and (max-height: 500px)');
export const isMobile = () => mobileQuery.matches;
