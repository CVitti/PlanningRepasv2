/*
 * free-ingredients.js — Ingrédients d'un repas libre et leurs quantités.
 *
 * Un repas libre n'a pas de recette : on choisit les ingrédients à prévoir
 * et leur quantité pour ce repas. Le bouton panier du créneau les ajoute
 * ensuite à la liste de courses, avec ces quantités (la liste n'a rien à
 * compléter).
 *
 * En haut, la sélection avec les quantités ; en dessous, tout le catalogue
 * à cocher, groupé par catégorie, avec une recherche.
 */

import { esc, html, $, $$, parseNum, fmtNum } from '../core/dom.js';
import { openModal } from '../core/modal.js';
import { toastError } from '../core/toast.js';
import { shortLabel } from '../core/dates.js';
import { SLOT_LABELS } from '../model/defaults.js';
import { categoriesOrdered, defaultCategoryId, mapById, sorted } from '../model/catalog.js';
import * as P from '../model/planning.js';
import { actBtn } from './icons.js';
import { qtyControl, stepQty } from './widgets.js';

/** Texte sans accents ni majuscules, pour la recherche. */
const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function openFreeIngredients(key, slot) {
  const ingById = mapById('ingredients');
  // Sélection : identifiant → quantité (null tant qu'elle n'est pas saisie),
  // dans l'ordre où les ingrédients ont été cochés.
  const chosen = new Map(P.freeItems(P.getCell(key, slot))
    .filter((x) => ingById.has(x.id)).map((x) => [x.id, x.qty]));
  const ings = sorted('ingredients');
  const catIds = new Set(categoriesOrdered().map((c) => c.id));
  const catOf = (i) => (catIds.has(i.categoryId) ? i.categoryId : defaultCategoryId());
  const groups = categoriesOrdered()
    .map((c) => ({ cat: c, items: ings.filter((i) => catOf(i) === c.id) }))
    .filter((g) => g.items.length);

  const body = html(`<div class="free-ings-form">
      <p class="muted small">Coche les ingrédients à prévoir et indique leur quantité pour ce repas.
        Le bouton panier du créneau les ajoute à la liste de courses.</p>
      <section class="fi-selected"></section>
      <input type="search" class="fi-search" placeholder="Rechercher un ingrédient" aria-label="Rechercher un ingrédient">
      <div class="fi-list">
        ${groups.length ? groups.map((g) => `<div class="fi-group">
            <h4>${esc(g.cat.name)}</h4>
            ${g.items.map((i) => `<label class="check fi-item" data-name="${esc(plain(i.name))}">
                <input type="checkbox" value="${esc(i.id)}" ${chosen.has(i.id) ? 'checked' : ''}> ${esc(i.name)}
              </label>`).join('')}
          </div>`).join('') : '<p class="muted">Aucun ingrédient dans le catalogue.</p>'}
      </div>
    </div>`);
  const selected = $('.fi-selected', body);

  /** Sélection avec les quantités (redessinée à chaque ajout ou retrait). */
  const paintSelected = (focusId = null) => {
    selected.innerHTML = `<h4>Sélection <small>(${chosen.size})</small></h4>
      ${chosen.size ? [...chosen].map(([id, qty]) => {
        const ing = ingById.get(id);
        return `<div class="compo-row" data-id="${esc(id)}">
            <span class="compo-name">${esc(ing.name)}</span>
            ${qtyControl(qty, `data-qty aria-label="Quantité de ${esc(ing.name)}"`)}
            <span class="compo-unit">${esc(ing.unit)}</span>
            ${actBtn('remove', 'Retirer', { attrs: 'data-remove' })}
          </div>`;
      }).join('') : '<p class="muted small">Aucun ingrédient sélectionné.</p>'}`;
    if (focusId) $(`.compo-row[data-id="${CSS.escape(focusId)}"] [data-qty]`, selected)?.focus();
  };
  paintSelected();

  const uncheck = (id) => {
    const box = $$('.fi-item input', body).find((b) => b.value === id);
    if (box) box.checked = false;
  };

  // Cocher ajoute à la sélection (curseur dans sa quantité), décocher retire.
  body.addEventListener('change', (e) => {
    if (!e.target.matches('.fi-item input')) return;
    const id = e.target.value;
    if (e.target.checked) { chosen.set(id, null); paintSelected(id); } else { chosen.delete(id); paintSelected(); }
  });
  selected.addEventListener('input', (e) => {
    if (!e.target.matches('[data-qty]')) return;
    const v = parseNum(e.target.value);
    chosen.set(e.target.closest('.compo-row').dataset.id, Number.isNaN(v) ? null : v);
    e.target.classList.toggle('invalid', !(v > 0));
  });
  selected.addEventListener('click', (e) => {
    const row = e.target.closest('.compo-row');
    if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest('[data-remove]')) {
      chosen.delete(id);
      uncheck(id);
      paintSelected();
      return;
    }
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const q = stepQty(chosen.get(id), Number(b.dataset.step));
    chosen.set(id, q);
    const input = $('[data-qty]', row);
    input.value = fmtNum(q, 3);
    input.classList.remove('invalid');
  });

  // Filtre : les groupes sans ingrédient correspondant sont masqués.
  $('.fi-search', body).addEventListener('input', (e) => {
    const q = plain(e.target.value.trim());
    for (const g of $$('.fi-group', body)) {
      let visible = 0;
      for (const row of $$('.fi-item', g)) {
        const show = !q || row.dataset.name.includes(q);
        row.hidden = !show;
        if (show) visible++;
      }
      g.hidden = !visible;
    }
  });

  const save = () => {
    const missing = [...chosen].filter(([, qty]) => !(qty > 0)).map(([id]) => id);
    if (missing.length) {
      for (const id of missing) $(`.compo-row[data-id="${CSS.escape(id)}"] [data-qty]`, selected)?.classList.add('invalid');
      toastError(`Quantité manquante : ${missing.map((id) => ingById.get(id).name).join(', ')}.`);
      return false;
    }
    P.setFreeIngredients(key, slot, [...chosen].map(([id, qty]) => ({ id, qty })));
    return true;
  };

  openModal({
    title: `Ingrédients du repas libre – ${shortLabel(key)} ${SLOT_LABELS[slot].toLowerCase()}`,
    body,
    size: 'wide',
    actions: [{ label: 'Annuler' }, { label: 'Enregistrer', kind: 'primary', onClick: save }],
  });
  // Pas de clavier ouvert d'office sur téléphone : la liste suffit souvent.
  $$('input', body).forEach((i) => i.blur());
}
