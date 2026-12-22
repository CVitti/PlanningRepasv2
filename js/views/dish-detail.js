/*
 * dish-detail.js — Fiche d'un plat (aperçu) : créneaux, ingrédients triés
 * avec leur quantité, tableau nutritionnel et étapes de préparation.
 *
 * Ouverte depuis un créneau du planning, elle indique à côté de chaque
 * quantité le total pour les portions restantes : le créneau sélectionné et
 * les suivants de la semaine affichée (jamais les précédents), sous la
 * forme « (= 240 g pour 2 portions) ».
 */

import { esc, fmtQty, html } from '../core/dom.js';
import { openModal } from '../core/modal.js';
import { compositionNutrition } from '../model/nutrition.js';
import { mapById } from '../model/catalog.js';
import { remainingPortions } from '../model/planning.js';
import { nutritionTable, recipePreview, SLOT_BADGES } from './widgets.js';

/**
 * @param {object} dish
 * @param {object} [ctx] { week, key, slot } si ouverte depuis le planning
 */
export function openDishDetail(dish, ctx = null) {
  const ingById = mapById('ingredients');
  const nutrition = compositionNutrition(dish.ingredients, ingById);
  nutrition.rows.sort((a, b) => a.ing.name.localeCompare(b.ing.name, 'fr'));
  const remaining = ctx ? remainingPortions(ctx.week, dish.id, ctx) : 0;
  const qtyExtra = remaining > 1
    ? (r) => `<small class="remaining">(= ${esc(fmtQty(Math.round(r.qty * remaining * 1000) / 1000, r.ing.unit))} pour ${remaining} portions)</small>`
    : null;

  // La section « Préparation » n’est affichée que si la recette contient du texte.
  const body = html(`<div class="dish-detail">
      <div class="detail-meta">${SLOT_BADGES(dish.slots)}
        ${dish.portions > 1 ? `<span class="badge badge-portions">Préparé pour ${dish.portions} portions</span>` : ''}
        ${remaining > 1 ? `<span class="badge badge-remaining">${remaining} portions restantes cette semaine</span>` : ''}
      </div>
      <h3>Ingrédients (par portion)</h3>
      ${nutritionTable(nutrition, { qtyExtra })}
      ${String(dish.recipe || '').trim() ? `<h3>Préparation</h3>${recipePreview(dish.recipe)}` : ''}
    </div>`);
  openModal({ title: dish.name, body, size: 'wide' });
}
