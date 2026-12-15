/*
 * nutrition.js — Calcul nutritionnel (fonctions pures).
 *
 * Les valeurs d'un ingrédient sont données pour une quantité de référence
 * en grammes (« per », 100 g par défaut). Pour convertir une quantité en
 * grammes : g et kg en natif, sinon l'équivalent en grammes de l'ingrédient,
 * sinon ml = 1 g, cl = 10 g, l = 1000 g.
 *
 * Trois états possibles pour une valeur :
 *  - un nombre ;
 *  - null  → donnée inconnue, affichée « — » ;
 *  - '?'   → donnée connue mais conversion en grammes impossible.
 * Le total additionne les nombres et reste null si aucun n'est connu.
 */

import { NUTRIENTS } from './defaults.js';

const NATIVE = { g: 1, kg: 1000 };
const VOLUME_FALLBACK = { ml: 1, cl: 10, l: 1000 };

/** Quantité → grammes, ou null si la conversion est impossible. */
export function toGrams(qty, ing) {
  if (qty == null || !ing) return null;
  if (NATIVE[ing.unit]) return qty * NATIVE[ing.unit];
  if (ing.gramsPerUnit > 0) return qty * ing.gramsPerUnit;
  if (VOLUME_FALLBACK[ing.unit]) return qty * VOLUME_FALLBACK[ing.unit];
  return null;
}

/** Valeurs nutritionnelles d'une quantité d'ingrédient. */
export function ingredientValues(ing, qty) {
  const out = {};
  const n = ing?.nutrition;
  const grams = toGrams(qty, ing);
  const per = n?.per > 0 ? n.per : 100;
  for (const { key } of NUTRIENTS) {
    const v = n?.[key];
    if (v == null) out[key] = null;
    else if (grams == null) out[key] = '?';
    else out[key] = (v * grams) / per;
  }
  return out;
}

/** kcal pour 100 g d'un ingrédient (cartes du catalogue). */
export function kcalPer100(ing) {
  const n = ing?.nutrition;
  if (n?.kcal == null) return null;
  return (n.kcal * 100) / (n.per > 0 ? n.per : 100);
}

/**
 * Tableau nutritionnel d'une composition (une portion).
 * @param {Array<{id, qty}>} composition
 * @param {Map} ingById
 * @returns {{rows: [{ing, qty, values}], total}}
 */
export function compositionNutrition(composition, ingById) {
  const rows = [];
  for (const item of composition) {
    const ing = ingById.get(item.id);
    if (!ing) continue;
    rows.push({ ing, qty: item.qty, values: ingredientValues(ing, item.qty) });
  }
  const total = {};
  for (const { key } of NUTRIENTS) {
    const nums = rows.map((r) => r.values[key]).filter((v) => typeof v === 'number');
    total[key] = nums.length ? nums.reduce((a, b) => a + b, 0) : null;
  }
  return { rows, total };
}

/** kcal d'une portion d'un plat (null si inconnu). */
export function dishKcal(dish, ingById) {
  return compositionNutrition(dish.ingredients, ingById).total.kcal;
}

/** Mise en forme d'une valeur : « — », « ? » ou nombre arrondi. */
export function formatValue(key, v) {
  if (v == null) return '—';
  if (v === '?') return '?';
  const digits = key === 'kcal' ? 0 : 1;
  return v.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
