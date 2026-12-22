/*
 * shopping.js — Liste de courses et favoris.
 *
 * Règle de sécurité : deux quantités ne sont additionnées que si l'unité est
 * exactement la même. Sinon, un nouvel article est créé.
 */

import { Storage } from '../core/storage.js';
import { newId } from '../core/ids.js';
import { collator, round3, sameName } from '../core/dom.js';
import { shortLabel } from '../core/dates.js';
import { SLOT_LABELS } from './defaults.js';
import { weekPlacements, weekFreeMeals } from './planning.js';
import { categoriesOrdered, defaultCategoryId, mapById, sorted } from './catalog.js';

/**
 * Besoins d'une semaine : quantité totale par ingrédient (une portion par
 * plat placé, plus les ingrédients des repas libres avec leurs quantités).
 * « keep » écarte des créneaux (la vue ignore ainsi les repas déjà passés de
 * la semaine courante).
 */
export function weekNeeds(week, dishById, keep = () => true) {
  const needs = new Map();
  const add = (id, qty) => needs.set(id, (needs.get(id) || 0) + qty);
  for (const p of weekPlacements(week)) {
    if (!keep(p)) continue;
    const dish = dishById.get(p.dishId);
    if (!dish) continue;
    for (const { id, qty } of dish.ingredients) add(id, qty);
  }
  for (const f of weekFreeMeals(week)) {
    if (keep(f)) for (const { id, qty } of f.items) add(id, qty);
  }
  return needs;
}

/**
 * Importe les ingrédients d'une semaine. Chaque quantité s'ajoute à l'article
 * non coché du même ingrédient et de la même unité, sinon un article est créé.
 * Les repas libres avec des ingrédients sont importés avec leurs quantités ;
 * sans ingrédient, ils ne le sont pas (rien à acheter). La date de
 * l'import est retenue (importedAt) pour prévenir avant un second import, qui
 * ajouterait les quantités une deuxième fois.
 * @param {Function} keep  placements à importer (par défaut : tous)
 * @returns {{added: number, merged: number, skipped: number}} skipped : repas écartés par « keep »
 */
export function importWeek(week, keep = () => true) {
  const dishById = mapById('dishes');
  const ingById = mapById('ingredients');
  const items = Storage.get('shopping');
  const skipped = [...weekPlacements(week), ...weekFreeMeals(week)].filter((p) => !keep(p)).length;
  let added = 0;
  let merged = 0;
  for (const [id, qty] of weekNeeds(week, dishById, keep)) {
    const ing = ingById.get(id);
    if (!ing) continue;
    const existing = items.find((it) => !it.checked && it.ingredientId === id && it.unit === ing.unit);
    if (existing) {
      existing.qty = round3((existing.qty || 0) + qty);
      merged++;
    } else {
      items.push({
        id: newId(),
        name: ing.name,
        ingredientId: id,
        qty: round3(qty),
        unit: ing.unit,
        categoryId: ing.categoryId || defaultCategoryId(),
        storeId: ing.storeId || null,
        checked: false,
      });
      added++;
    }
  }
  Storage.set('shopping', items);
  if (added + merged) Storage.set('imports', { ...(Storage.get('imports') || {}), [week.startKey]: new Date().toISOString() });
  return { added, merged, skipped };
}

/**
 * Vrai si la liste contient (coché ou non) un ingrédient dont la semaine a
 * besoin : un nouvel import pourrait alors l'acheter deux fois. Sans
 * ingrédient commun (liste vide ou sans rapport), il n'y a rien à doubler.
 */
export function sharesIngredients(week, keep = () => true) {
  const ids = new Set(Storage.get('shopping').map((it) => it.ingredientId).filter(Boolean));
  if (!ids.size) return false;
  for (const [id] of weekNeeds(week, mapById('dishes'), keep)) if (ids.has(id)) return true;
  return false;
}

/** Date (ISO) du dernier import de la semaine, ou null. */
export function importedAt(week) {
  return Storage.get('imports')?.[week.startKey] || null;
}

/** Oublie les imports des semaines antérieures à minKey (purgées du planning). */
export function purgeImports(minKey) {
  const imports = Storage.get('imports') || {};
  const old = Object.keys(imports).filter((k) => k < minKey);
  if (!old.length) return;
  for (const k of old) delete imports[k];
  Storage.set('imports', imports);
}

/**
 * Ajout manuel (ou depuis un favori). Fusionne avec un article non coché de
 * même nom et de même unité, pour ne pas créer de doublon.
 */
export function addItem({ name, qty = null, unit = '', categoryId, storeId = null, ingredientId = null }) {
  const items = Storage.get('shopping');
  const existing = items.find((it) => !it.checked && sameName(it.name, name) && it.unit === unit);
  if (existing && qty != null) {
    existing.qty = round3((existing.qty || 0) + qty);
  } else if (!existing) {
    items.push({
      id: newId(),
      name: name.trim(),
      ingredientId,
      qty,
      unit,
      categoryId: categoryId || defaultCategoryId(),
      storeId,
      checked: false,
    });
  }
  Storage.set('shopping', items);
  return !existing;
}

/**
 * Ajout d'un repas libre à la liste de courses :
 *  - avec des ingrédients : seulement ses ingrédients, avec les quantités
 *    choisies sur le repas (ajoutées à l'article non coché du même nom et de
 *    la même unité, comme pour un import) ;
 *  - sans ingrédient : une ligne avec sa note, pour penser à trouver un repas.
 * @param {Array} items [{ id, qty }]
 * @returns {{added: number, merged: number}} ingrédients ajoutés / complétés (0, 0 : ligne du repas)
 */
export function addFreeMeal(key, slot, note, items = []) {
  const ingById = mapById('ingredients');
  const known = items.filter((x) => ingById.has(x.id)); // ingrédients encore au catalogue
  if (!known.length) {
    const label = `Repas libre – ${shortLabel(key)} ${SLOT_LABELS[slot].toLowerCase()}`;
    addItem({ name: note ? `${label} : ${note}` : label });
    return { added: 0, merged: 0 };
  }
  let added = 0;
  let merged = 0;
  for (const { id, qty } of known) {
    const ing = ingById.get(id);
    const isNew = addItem({
      name: ing.name, qty: qty ?? null, unit: ing.unit, ingredientId: id,
      categoryId: ing.categoryId, storeId: ing.storeId || null,
    });
    if (isNew) added++; else merged++;
  }
  return { added, merged };
}

export function updateItem(id, patch) {
  const items = Storage.get('shopping');
  const it = items.find((x) => x.id === id);
  if (!it) return;
  Object.assign(it, patch);
  Storage.set('shopping', items);
}

export function setChecked(ids, checked) {
  const set = new Set(ids);
  const items = Storage.get('shopping');
  for (const it of items) if (set.has(it.id)) it.checked = checked;
  Storage.set('shopping', items);
}

export function removeItems(ids) {
  const set = new Set(ids);
  Storage.set('shopping', Storage.get('shopping').filter((it) => !set.has(it.id)));
}

/**
 * Regroupement pour l'affichage : par magasin (ordre alphabétique, articles
 * sans magasin à la fin), puis par catégorie (« Autres » en dernier).
 * Dans une catégorie, les articles cochés passent en bas.
 */
export function groupItems(items) {
  const stores = [...sorted('stores'), null];
  const cats = categoriesOrdered();
  const catIds = new Set(cats.map((c) => c.id));
  const fallbackCat = defaultCategoryId();
  const storeIds = new Set(stores.filter(Boolean).map((s) => s.id));
  const groups = [];
  for (const store of stores) {
    const inStore = items.filter((it) => (store ? it.storeId === store.id : !storeIds.has(it.storeId)));
    if (!inStore.length) continue;
    const categories = [];
    for (const cat of cats) {
      const catItems = inStore
        .filter((it) => (catIds.has(it.categoryId) ? it.categoryId : fallbackCat) === cat.id)
        .sort((a, b) => (a.checked - b.checked) || collator.compare(a.name, b.name));
      if (catItems.length) categories.push({ category: cat, items: catItems });
    }
    groups.push({ store, categories });
  }
  return groups;
}

/* ---------- Favoris ---------- */

export function addFromFavorite(fav) {
  addItem({ name: fav.name, qty: fav.qty, unit: fav.unit, categoryId: fav.categoryId, storeId: fav.storeId });
}
