/*
 * defaults.js — Constantes métier et valeurs initiales des données.
 *
 * Format du document enregistré dans le Gist (schemaVersion 1) :
 * {
 *   schemaVersion: 1,
 *   units:       [{ id, name, type: 'poids'|'volume'|'autre' }],
 *   categories:  [{ id, name }],
 *   stores:      [{ id, name, color }],
 *   ingredients: [{ id, name, unit (nom de l'unité), categoryId, storeId|null,
 *                   gramsPerUnit|null, nutrition|null }],
 *   dishes:      [{ id, name, slots: ['pdj','midi','soir'], portions,
 *                   ingredients: [{ id, qty }], recipe }],
 *   planning:    { 'AAAA-MM-JJ': { pdj|midi|soir: { dish?, free?, note?, locked? } } },
 *   shopping:    [{ id, name, ingredientId|null, qty|null, unit, categoryId,
 *                   storeId|null, checked }],
 *   favorites:   [{ id, name, qty|null, unit, categoryId, storeId|null }],
 *   settings:    { window, cutoff, weeksBefore, weeksAfter },
 *   rev, writer: révision et auteur de la dernière sauvegarde (storage.js)
 * }
 *
 * Les quantités d'un plat sont toujours pour UNE portion. « portions » est
 * la taille minimale d'une préparation (2 = plat cuisiné pour 2 repas).
 * Les unités sont référencées par leur nom (un renommage met tout à jour).
 * Une valeur nutritionnelle null signifie « inconnue » ; 0 est une vraie valeur.
 */

import { newId } from '../core/ids.js';

export const SCHEMA_VERSION = 1;

export const SLOTS = ['pdj', 'midi', 'soir'];
export const SLOT_LABELS = { pdj: 'Petit-déjeuner', midi: 'Midi', soir: 'Soir' };
export const SLOT_SHORT = { pdj: 'Petit-déj.', midi: 'Midi', soir: 'Soir' };

export const UNIT_TYPES = [
  { key: 'poids', label: 'Poids' },
  { key: 'volume', label: 'Volume' },
  { key: 'autre', label: 'Autres' },
];

export const DEFAULT_CATEGORY = 'Autres';

/** Nutriments affichés, dans l'ordre de l'étiquetage européen. */
export const NUTRIENTS = [
  { key: 'kcal', label: 'Énergie', unit: 'kcal' },
  { key: 'fat', label: 'Graisses', unit: 'g' },
  { key: 'satFat', label: 'dont saturés', unit: 'g' },
  { key: 'carbs', label: 'Glucides', unit: 'g' },
  { key: 'sugars', label: 'dont sucres', unit: 'g' },
  { key: 'fiber', label: 'Fibres', unit: 'g' },
  { key: 'protein', label: 'Protéines', unit: 'g' },
  { key: 'salt', label: 'Sel', unit: 'g' },
];

/** Couleurs pastel proposées pour les magasins. */
export const STORE_COLORS = ['#f4a6a6', '#f7c59f', '#f3e09b', '#b8e0a8', '#a8d8d0',
  '#a9c8f0', '#c3b5ef', '#eab0d6', '#cfcfcf'];

export const DEFAULT_SETTINGS = {
  // Jours au format JS : 0 = dimanche … 5 = vendredi.
  window: { startDow: 5, startSlot: 'soir', endDow: 5, endSlot: 'midi' },
  cutoff: { pdj: 9, midi: 14, soir: 21 },
  weeksBefore: 1,
  weeksAfter: 1,
};

export function defaultUnits() {
  return [
    ['g', 'poids'], ['kg', 'poids'],
    ['ml', 'volume'], ['cl', 'volume'], ['l', 'volume'],
    ['c. à s.', 'autre'], ['c. à c.', 'autre'], ['Unité', 'autre'],
  ].map(([name, type]) => ({ id: newId(), name, type }));
}

export function emptyDocument() {
  return {
    schemaVersion: SCHEMA_VERSION,
    units: defaultUnits(),
    categories: [{ id: newId(), name: DEFAULT_CATEGORY }],
    stores: [],
    ingredients: [],
    dishes: [],
    planning: {},
    // Semaines importées dans la liste de courses : { début de semaine: date ISO }.
    imports: {},
    shopping: [],
    favorites: [],
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}
