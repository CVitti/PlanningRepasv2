/*
 * free-ingredients.js — Choix des ingrédients d'un repas libre.
 *
 * Un repas libre n'a pas de recette : on coche seulement les ingrédients à
 * prévoir, sans quantité. Le bouton panier du créneau les ajoute ensuite à
 * la liste de courses, où la quantité reste à définir.
 */

import { esc, html, $, $$ } from '../core/dom.js';
import { openModal } from '../core/modal.js';
import { shortLabel } from '../core/dates.js';
import { SLOT_LABELS } from '../model/defaults.js';
import { categoriesOrdered, defaultCategoryId, sorted } from '../model/catalog.js';
import * as P from '../model/planning.js';

/** Texte sans accents ni majuscules, pour la recherche. */
const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function openFreeIngredients(key, slot) {
  const chosen = new Set(P.getCell(key, slot)?.ingredients || []);
  const ings = sorted('ingredients');
  const catIds = new Set(categoriesOrdered().map((c) => c.id));
  const catOf = (i) => (catIds.has(i.categoryId) ? i.categoryId : defaultCategoryId());
  const groups = categoriesOrdered()
    .map((c) => ({ cat: c, items: ings.filter((i) => catOf(i) === c.id) }))
    .filter((g) => g.items.length);

  const body = html(`<div class="free-ings-form">
      <p class="muted small">Coche les ingrédients à prévoir. Le bouton panier du créneau les
        ajoute à la liste de courses, où leur quantité reste à définir.</p>
      <input type="search" class="fi-search" placeholder="Rechercher un ingrédient" aria-label="Rechercher un ingrédient">
      <p class="fi-count small" aria-live="polite"></p>
      <div class="fi-list">
        ${groups.length ? groups.map((g) => `<div class="fi-group">
            <h4>${esc(g.cat.name)}</h4>
            ${g.items.map((i) => `<label class="check fi-item" data-name="${esc(plain(i.name))}">
                <input type="checkbox" value="${esc(i.id)}" ${chosen.has(i.id) ? 'checked' : ''}> ${esc(i.name)}
              </label>`).join('')}
          </div>`).join('') : '<p class="muted">Aucun ingrédient dans le catalogue.</p>'}
      </div>
    </div>`);

  const count = () => {
    const n = $$('.fi-item input:checked', body).length;
    $('.fi-count', body).textContent = n ? `${n} ingrédient${n > 1 ? 's' : ''} sélectionné${n > 1 ? 's' : ''}` : 'Aucun ingrédient sélectionné';
  };
  count();
  body.addEventListener('change', count);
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

  openModal({
    title: `Ingrédients du repas libre – ${shortLabel(key)} ${SLOT_LABELS[slot].toLowerCase()}`,
    body,
    size: 'wide',
    actions: [
      { label: 'Annuler' },
      {
        label: 'Enregistrer',
        kind: 'primary',
        // Ordre du catalogue (catégorie puis nom), pour un affichage stable.
        onClick: () => P.setFreeIngredients(key, slot, $$('.fi-item input:checked', body).map((b) => b.value)),
      },
    ],
  });
  // Pas de clavier ouvert d'office sur téléphone : la liste suffit souvent.
  $('.fi-search', body).blur();
}
