/*
 * simple-form.js — Petit formulaire générique en modale, utilisé pour les
 * catégories, magasins, unités et favoris : le même formulaire sert à
 * l'ajout et à la modification.
 */

import { esc, html, $ } from '../core/dom.js';
import { openModal } from '../core/modal.js';
import { toastError } from '../core/toast.js';
import { STORE_COLORS } from '../model/defaults.js';

/**
 * @param {object} o
 * @param {string} o.title
 * @param {Array} o.fields  [{name, label, type: 'text'|'select'|'color'|'number', value, options(html), required}]
 * @param {Function} o.onSubmit  (values) => message d'erreur ou rien
 */
export function openSimpleForm({ title, fields, onSubmit }) {
  const body = html(`<form class="form" autocomplete="off">
      ${fields.map((f) => {
        if (f.type === 'select') {
          return `<label>${esc(f.label)}<select name="${f.name}">${f.options}</select></label>`;
        }
        if (f.type === 'color') {
          return `<label>${esc(f.label)}
            <span class="color-row">
              <input type="color" name="${f.name}" value="${esc(f.value || STORE_COLORS[0])}">
              ${STORE_COLORS.map((c) => `<button type="button" class="swatch" style="background:${c}" data-color="${c}" aria-label="Couleur ${c}"></button>`).join('')}
            </span></label>`;
        }
        return `<label>${esc(f.label)}<input name="${f.name}" ${f.type === 'number' ? 'inputmode="decimal"' : ''}
          value="${esc(f.value ?? '')}" ${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}></label>`;
      }).join('')}
    </form>`);

  body.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-color]');
    if (sw) sw.closest('.color-row').querySelector('input[type=color]').value = sw.dataset.color;
  });

  const submit = () => {
    const values = {};
    for (const f of fields) values[f.name] = $(`[name="${f.name}"]`, body).value;
    const err = onSubmit(values);
    if (err) { toastError(err); return false; }
    return true;
  };
  const modal = openModal({
    title,
    body,
    actions: [{ label: 'Annuler' }, { label: 'Enregistrer', kind: 'primary', onClick: submit }],
  });
  body.addEventListener('submit', (e) => {
    e.preventDefault();
    if (submit()) modal.close();
  });
  return modal;
}
