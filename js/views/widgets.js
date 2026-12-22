/*
 * widgets.js — Morceaux d'interface réutilisés par plusieurs écrans :
 * listes déroulantes (unités, catégories, magasins), tableau nutritionnel,
 * aperçu de recette, contrôle de quantité −/+.
 */

import { esc, fmtNum, fmtQty, isMobile } from '../core/dom.js';
import { NUTRIENTS, UNIT_TYPES } from '../model/defaults.js';
import { formatValue } from '../model/nutrition.js';
import { unitsByType, sorted, categoriesOrdered } from '../model/catalog.js';
import { actBtn } from './icons.js';

/** Pas des boutons −/+ : demandé à 0,5 au maximum, quelle que soit l'unité. */
export const QTY_STEP = 0.5;

const opt = (value, label, selected) =>
  `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;

/** Options des unités, groupées par type. */
export function unitOptions(selected, { allowEmpty = false } = {}) {
  const groups = unitsByType();
  let out = allowEmpty ? opt('', '—', !selected) : '';
  for (const t of UNIT_TYPES) {
    if (!groups[t.key].length) continue;
    out += `<optgroup label="${esc(t.label)}">${groups[t.key].map((u) => opt(u.name, u.name, u.name === selected)).join('')}</optgroup>`;
  }
  // Unité inconnue du catalogue (ancienne donnée) : on l'affiche quand même.
  if (selected && !Object.values(groups).flat().some((u) => u.name === selected)) out += opt(selected, selected, true);
  return out;
}

export function categoryOptions(selected) {
  return categoriesOrdered().map((c) => opt(c.id, c.name, c.id === selected)).join('');
}

export function storeOptions(selected) {
  return opt('', '— Aucun magasin —', !selected)
    + sorted('stores').map((s) => opt(s.id, s.name, s.id === selected)).join('');
}

/**
 * Tableau nutritionnel d'une composition.
 * @param {{rows, total}} nutrition  résultat de compositionNutrition()
 * @param {object} o
 * @param {Function} o.qtyExtra  texte supplémentaire sous la quantité (portions restantes)
 */
export function nutritionTable({ rows, total }, { qtyExtra } = {}) {
  if (!rows.length) return '<p class="muted">Aucun ingrédient.</p>';
  if (isMobile()) return nutritionList({ rows, total }, { qtyExtra });
  const head = NUTRIENTS.map((n) => `<th title="${esc(n.label)} (${n.unit})">${esc(n.label)}<small>${n.unit}</small></th>`).join('');
  // data-label : nom de la colonne, affiché devant chaque valeur quand le
  // tableau, trop étroit, passe en une fiche par ingrédient (voir components.css).
  const cells = (values) => NUTRIENTS.map((n) =>
    `<td data-label="${esc(`${n.label} (${n.unit})`)}">${formatValue(n.key, values[n.key])}</td>`).join('');
  const body = rows.map((r) => `<tr>
      <th scope="row">${esc(r.ing.name)}</th>
      <td class="qty">${esc(fmtQty(r.qty, r.ing.unit))}${qtyExtra ? qtyExtra(r) : ''}</td>
      ${cells(r.values)}
    </tr>`).join('');
  const foot = `<tr><th scope="row">Total par portion</th><td class="qty-empty"></td>
      ${cells(total)}</tr>`;
  return `<div class="table-scroll"><table class="nutri">
      <thead><tr><th>Ingrédient</th><th>Quantité</th>${head}</tr></thead>
      <tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>`;
}

/**
 * Version téléphone du tableau : une zone dépliable par ingrédient, repliée
 * par défaut. Seuls le nom et la quantité restent visibles ; les valeurs
 * nutritionnelles s'affichent au dépli (huit valeurs par ingrédient
 * rendaient la composition trop longue à parcourir sur un petit écran).
 * data-id sert à garder ouvertes les zones dépliées quand le formulaire de
 * plat redessine la liste à chaque modification.
 */
function nutritionList({ rows, total }, { qtyExtra } = {}) {
  const values = (v) => `<dl class="ni-values">${NUTRIENTS.map((n) =>
    `<div><dt>${esc(n.label)} <small>${n.unit}</small></dt><dd>${formatValue(n.key, v[n.key])}</dd></div>`).join('')}</dl>`;
  const items = rows.map((r) => `<details class="ni" data-id="${esc(r.ing.id)}">
      <summary><span class="ni-name">${esc(r.ing.name)}</span>
        <span class="ni-qty">${esc(fmtQty(r.qty, r.ing.unit))}${qtyExtra ? ` ${qtyExtra(r)}` : ''}</span></summary>
      ${values(r.values)}
    </details>`).join('');
  return `<div class="nutri-list">${items}
      <details class="ni ni-total" data-id="total"><summary><span class="ni-name">Total par portion</span></summary>
        ${values(total)}</details>
    </div>`;
}

/** Aperçu de la préparation : une étape par ligne, préfixe « Étape N » mis en valeur. */
export function recipePreview(text) {
  const lines = String(text || '').split('\n').filter((l) => l.trim());
  if (!lines.length) return '<p class="muted">Pas de préparation.</p>';
  return `<ol class="recipe">${lines.map((l) => {
    const m = l.match(/^\s*(Étape\s*\d*\s*[:.\-–]?)\s*(.*)$/i);
    return m
      ? `<li><span class="step-prefix">${esc(m[1].trim())}</span> ${esc(m[2])}</li>`
      : `<li>${esc(l)}</li>`;
  }).join('')}</ol>`;
}

/** Contrôle de quantité − [champ] + (le champ accepte toute valeur positive). */
export function qtyControl(value, attrs = '') {
  return `<span class="qty-ctl">
      ${actBtn('minus', 'Diminuer', { attrs: 'data-step="-1"' })}
      <input type="text" inputmode="decimal" value="${esc(value == null ? '' : fmtNum(value, 3))}" ${attrs}>
      ${actBtn('plus', 'Augmenter', { attrs: 'data-step="1"' })}
    </span>`;
}

/** Applique un pas −/+ sans jamais descendre à 0 ou en dessous. */
export function stepQty(current, dir) {
  const q = Number.isFinite(current) ? current : 0;
  const next = Math.round((q + dir * QTY_STEP) * 1000) / 1000;
  return next > 0 ? next : q;
}

/**
 * Variables CSS d'un magasin : sa couleur et une couleur de texte lisible
 * dessus (noir sur une couleur claire, blanc sur une couleur foncée, seuil
 * d'égal contraste WCAG), car la couleur est choisie librement.
 */
export function storeVars(store) {
  const hex = /^#[0-9a-f]{6}$/i.test(store?.color || '') ? store.color : '#cfcfcf';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return `--store:${hex};--store-text:${lum > 0.18 ? '#1c1c1c' : '#ffffff'}`;
}

export const SLOT_BADGES = (slots) => slots.map((s) => `<span class="badge badge-${s}">${{ pdj: 'P.-déj.', midi: 'Midi', soir: 'Soir' }[s]}</span>`).join('');
