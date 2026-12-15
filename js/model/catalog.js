/*
 * catalog.js — Accès au catalogue (ingrédients, plats, catégories, magasins,
 * unités) et règles de cohérence : doublons, suppressions bloquées,
 * renommage d'unité propagé.
 */

import { Storage } from '../core/storage.js';
import { byName, sameName } from '../core/dom.js';
import { DEFAULT_CATEGORY } from './defaults.js';

export const list = (key) => Storage.get(key);
export const sorted = (key) => [...Storage.get(key)].sort(byName);
export const mapById = (key) => new Map(Storage.get(key).map((x) => [x.id, x]));
export const findById = (key, id) => Storage.get(key).find((x) => x.id === id) || null;

/** Identifiant de la catégorie « Autres » (toujours présente, cf. document.js). */
export function defaultCategoryId() {
  return Storage.get('categories').find((c) => sameName(c.name, DEFAULT_CATEGORY))?.id;
}

export const isDefaultCategory = (cat) => sameName(cat.name, DEFAULT_CATEGORY);

/** Vrai si un autre élément de la liste porte déjà ce nom (casse ignorée). */
export function isDuplicate(key, name, exceptId = null) {
  return Storage.get(key).some((x) => x.id !== exceptId && sameName(x.name, name));
}

/** Ajoute ou remplace un élément d'une liste du catalogue. */
export function upsert(key, item) {
  const arr = Storage.get(key);
  const i = arr.findIndex((x) => x.id === item.id);
  if (i >= 0) arr[i] = item;
  else arr.push(item);
  Storage.set(key, arr);
}

export function remove(key, id) {
  Storage.set(key, Storage.get(key).filter((x) => x.id !== id));
}

/* ---------- Utilisations (suppressions bloquées) ---------- */

export const dishesUsingIngredient = (id) =>
  Storage.get('dishes').filter((d) => d.ingredients.some((x) => x.id === id)).sort(byName);

export function categoryUsage(id) {
  return Storage.get('ingredients').filter((i) => i.categoryId === id).length
    + Storage.get('shopping').filter((i) => i.categoryId === id).length
    + Storage.get('favorites').filter((i) => i.categoryId === id).length;
}

export function storeUsage(id) {
  return Storage.get('ingredients').filter((i) => i.storeId === id).length
    + Storage.get('shopping').filter((i) => i.storeId === id).length
    + Storage.get('favorites').filter((i) => i.storeId === id).length;
}

export function unitUsage(name) {
  return Storage.get('ingredients').filter((i) => i.unit === name).length
    + Storage.get('shopping').filter((i) => i.unit === name).length
    + Storage.get('favorites').filter((i) => i.unit === name).length;
}

/** Les unités sont stockées par leur nom : un renommage met à jour toutes les références. */
export function renameUnit(oldName, newName) {
  if (oldName === newName) return;
  for (const key of ['ingredients', 'shopping', 'favorites']) {
    const arr = Storage.get(key);
    let changed = false;
    for (const x of arr) {
      if (x.unit === oldName) { x.unit = newName; changed = true; }
    }
    if (changed) Storage.set(key, arr);
  }
}

/** Supprimer un plat le retire aussi du planning. */
export function deleteDish(id) {
  remove('dishes', id);
  const planning = Storage.get('planning');
  for (const [key, day] of Object.entries(planning)) {
    for (const [slot, cell] of Object.entries(day)) {
      if (cell?.dish === id) {
        // Le verrou éventuel est conservé, seul le contenu disparaît.
        if (cell.locked) day[slot] = { locked: true };
        else delete day[slot];
      }
    }
    if (!Object.keys(day).length) delete planning[key];
  }
  Storage.set('planning', planning);
}

/** Unités groupées par type pour les listes déroulantes. */
export function unitsByType() {
  const out = { poids: [], volume: [], autre: [] };
  for (const u of sorted('units')) (out[u.type] || out.autre).push(u);
  return out;
}

/** Catégories triées, « Autres » en dernier (ordre de la liste de courses). */
export function categoriesOrdered() {
  const cats = sorted('categories');
  return [...cats.filter((c) => !isDefaultCategory(c)), ...cats.filter(isDefaultCategory)];
}
