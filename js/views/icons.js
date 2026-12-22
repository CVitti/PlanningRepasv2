/*
 * icons.js — Icônes des boutons d'action (aperçu, modification, suppression,
 * verrou, copie, courses, favori…).
 *
 * Des icônes SVG dessinées au trait plutôt que des emojis : les emojis
 * s'affichent différemment selon le système et ne prennent pas de couleur.
 * Ici, l'icône suit la couleur du texte (currentColor) et chaque type
 * d'action reçoit sa couleur d'accentuation (classes « act-* », voir
 * components.css) pour distinguer les boutons d'un coup d'œil.
 */

import { esc } from '../core/dom.js';

const PATHS = {
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/><path d="M14 6l4 4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.8"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2M15 17h2"/>',
  minus: '<path d="M5 12h14"/>',
  listPlus: '<path d="M4 6h12M4 12h12M4 18h7"/><path d="M18 14v8M14 18h8"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
};

/** Icône SVG seule (décorative : le libellé est porté par le bouton). */
export function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** Icône et couleur associées à chaque type d'action. */
const KINDS = {
  view: ['eye', 'view'],
  usage: ['list', 'view'],
  edit: ['edit', 'edit'],
  delete: ['trash', 'delete'],
  remove: ['x', 'delete'],
  lock: ['lock', 'lock'],
  unlock: ['unlock', 'lock'],
  copy: ['copy', 'copy'],
  fill: ['week', 'copy'],
  shop: ['cart', 'shop'],
  ingredients: ['listPlus', 'edit'],
  fav: ['star', 'fav'],
  close: ['x', 'neutral'],
  minus: ['minus', 'neutral'],
  plus: ['plus', 'neutral'],
};

/**
 * Bouton d'action uniforme.
 * @param {string} kind   type (clé de KINDS)
 * @param {string} title  libellé (infobulle et lecteurs d'écran)
 * @param {object} o
 * @param {string} o.act    valeur de data-act (facultatif)
 * @param {string} o.attrs  attributs supplémentaires (déjà sûrs)
 * @param {string} o.count  petit compteur affiché après l'icône
 * @param {string} o.cls    classes supplémentaires
 */
export function actBtn(kind, title, { act = '', attrs = '', count = '', cls = '' } = {}) {
  const [ico, color] = KINDS[kind];
  return `<button type="button" class="act-btn act-${color} ${cls}" ${act ? `data-act="${act}"` : ''} ${attrs}
      title="${esc(title)}" aria-label="${esc(title)}">${icon(ico)}${count !== '' ? `<small>${esc(count)}</small>` : ''}</button>`;
}
