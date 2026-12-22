/*
 * planning.js — Contenu des créneaux du planning.
 *
 * Une case = { dish: id } (plat), { free: true, note?, ingredients? } (repas
 * libre ; ingredients : [{ id, qty }], quantités pour ce repas),
 * éventuellement { locked: true } (verrou manuel). Le verrou manuel protège
 * la case : pas de dépôt et « Vider la semaine » ne la touche pas. Les
 * verrous sont rattachés à la date : ils ne concernent que leur semaine.
 *
 * Les créneaux hors fenêtre (verrou structurel) ne sont jamais stockés ni
 * comptés : seules les cases « inWindow » sont lues par les calculs.
 */

import { Storage } from '../core/storage.js';
import { weekSlots, compareSlots } from './week.js';

export function getCell(key, slot) {
  return Storage.get('planning')[key]?.[slot] || null;
}

export const hasContent = (cell) => !!(cell && (cell.dish || cell.free));

/** Écrit une case (null = vider) en nettoyant les jours devenus vides. */
function writeCell(planning, key, slot, cell) {
  if (cell && (hasContent(cell) || cell.locked)) {
    planning[key] ??= {};
    planning[key][slot] = cell;
  } else if (planning[key]) {
    delete planning[key][slot];
    if (!Object.keys(planning[key]).length) delete planning[key];
  }
}

export function setCell(key, slot, cell) {
  const p = Storage.get('planning');
  writeCell(p, key, slot, cell);
  Storage.set('planning', p);
}

/** Place un plat (remplace le contenu, garde le verrou). */
export function placeDish(key, slot, dishId) {
  setCell(key, slot, { dish: dishId });
}

export function setFree(key, slot, note = '') {
  const cell = { free: true };
  if (note.trim()) cell.note = note.trim();
  setCell(key, slot, cell);
}

/**
 * Ingrédients d'un repas libre : [{ id, qty }]. La version 1.11.0 stockait
 * seulement les identifiants (sans quantité) : ils sont relus avec qty null.
 */
export function freeItems(cell) {
  return (cell?.ingredients || []).map((x) => (typeof x === 'string' ? { id: x, qty: null } : x));
}

/** Enregistre les ingrédients d'un repas libre (liste vide = aucun), note et verrou conservés. */
export function setFreeIngredients(key, slot, items) {
  const next = { ...(getCell(key, slot) || {}), free: true };
  if (items.length) next.ingredients = items.map(({ id, qty }) => ({ id, qty }));
  else delete next.ingredients;
  setCell(key, slot, next);
}

/** Retire le contenu d'une case en conservant son verrou. */
export function clearCell(key, slot) {
  const cell = getCell(key, slot);
  setCell(key, slot, cell?.locked ? { locked: true } : null);
}

export function toggleLock(key, slot) {
  const cell = { ...(getCell(key, slot) || {}) };
  if (cell.locked) delete cell.locked;
  else cell.locked = true;
  setCell(key, slot, cell);
}

/**
 * Glisser-déposer entre deux cases : déplacement si la cible est vide ou
 * contient un repas libre, interversion si elle contient un plat.
 */
export function moveCell(from, to) {
  if (from.key === to.key && from.slot === to.slot) return;
  const p = Storage.get('planning');
  const src = p[from.key]?.[from.slot] || {};
  const dst = p[to.key]?.[to.slot] || {};
  const content = (c) => { const { locked, ...rest } = c; return rest; };
  const withLock = (c, lock) => (lock ? { ...c, locked: true } : c);
  const moved = content(src);
  if (!dst.dish) {
    writeCell(p, to.key, to.slot, withLock(moved, dst.locked));
    writeCell(p, from.key, from.slot, withLock({}, src.locked));
  } else {
    writeCell(p, to.key, to.slot, withLock(moved, dst.locked));
    writeCell(p, from.key, from.slot, withLock(content(dst), src.locked));
  }
  Storage.set('planning', p);
}

/**
 * Petits-déjeuners de la semaine qui peuvent recevoir un plat : dans la
 * fenêtre, sans verrou, et acceptés par « keep » (la vue écarte ainsi les
 * créneaux déjà passés). Renvoie [{ key, slot, cell }].
 */
export function breakfastTargets(week, keep = () => true) {
  return weekSlots(week)
    .filter((s) => s.slot === 'pdj' && s.inWindow && !getCell(s.key, s.slot)?.locked && keep(s))
    .map((s) => ({ key: s.key, slot: s.slot, cell: getCell(s.key, s.slot) }));
}

/** Place un plat sur plusieurs créneaux en une seule écriture (une seule sauvegarde). */
export function placeDishOn(targets, dishId) {
  const p = Storage.get('planning');
  for (const t of targets) writeCell(p, t.key, t.slot, { dish: dishId });
  Storage.set('planning', p);
}

/** Vide les créneaux non verrouillés de la semaine. */
export function clearWeek(week) {
  const p = Storage.get('planning');
  for (const s of weekSlots(week)) {
    const cell = p[s.key]?.[s.slot];
    if (s.inWindow && cell && !cell.locked) writeCell(p, s.key, s.slot, null);
  }
  Storage.set('planning', p);
}

/** Retire tous les verrous manuels de la semaine. */
export function unlockWeek(week) {
  const p = Storage.get('planning');
  for (const s of weekSlots(week)) {
    const cell = p[s.key]?.[s.slot];
    if (s.inWindow && cell?.locked) {
      const { locked, ...rest } = cell;
      writeCell(p, s.key, s.slot, rest);
    }
  }
  Storage.set('planning', p);
}

export function weekHasLocks(week) {
  return weekSlots(week).some((s) => s.inWindow && getCell(s.key, s.slot)?.locked);
}

/**
 * Repas libres de la semaine ayant des ingrédients avec quantité (créneaux de
 * la fenêtre uniquement) : { key, slot, items: [{ id, qty }] }. Ils
 * comptent dans l'import de la semaine, au même titre que les plats.
 */
export function weekFreeMeals(week) {
  const out = [];
  for (const s of weekSlots(week)) {
    const cell = s.inWindow ? getCell(s.key, s.slot) : null;
    if (!cell?.free) continue;
    const items = freeItems(cell).filter((x) => x.qty > 0);
    if (items.length) out.push({ key: s.key, slot: s.slot, items });
  }
  return out;
}

/** Plats placés dans la semaine (créneaux de la fenêtre uniquement), dans l'ordre. */
export function weekPlacements(week) {
  const out = [];
  for (const s of weekSlots(week)) {
    const cell = s.inWindow ? getCell(s.key, s.slot) : null;
    if (cell?.dish) out.push({ key: s.key, slot: s.slot, dishId: cell.dish });
  }
  return out;
}

const PALETTE_SIZE = 10;

/**
 * Statistiques de la semaine pour l'affichage :
 *  - counts : nombre de placements par plat ;
 *  - colors : indice de couleur partagé par les plats placés au moins 2 fois
 *    hors petit-déjeuner (un petit-déj répété reste affiché comme un plat
 *    simple : seuls les repas du midi et du soir sont identifiés) ;
 *  - warnings : plats à portions multiples dont le nombre de placements
 *    n'est pas un multiple de la taille de préparation (ex. plat double placé 1 fois).
 */
export function weekStats(week, dishById) {
  const counts = new Map();
  const mealCounts = new Map(); // placements hors petit-déjeuner
  for (const p of weekPlacements(week)) {
    counts.set(p.dishId, (counts.get(p.dishId) || 0) + 1);
    if (p.slot !== 'pdj') mealCounts.set(p.dishId, (mealCounts.get(p.dishId) || 0) + 1);
  }
  const colors = new Map();
  const warnings = new Set();
  for (const [id, count] of counts) {
    const portions = dishById.get(id)?.portions || 1;
    if (portions > 1 && count % portions !== 0) warnings.add(id);
    else if ((mealCounts.get(id) || 0) >= 2) colors.set(id, colors.size % PALETTE_SIZE);
  }
  return { counts, colors, warnings };
}

/** Portions restantes d'un plat : créneau sélectionné et suivants de la semaine affichée. */
export function remainingPortions(week, dishId, from) {
  return weekPlacements(week)
    .filter((p) => p.dishId === dishId && compareSlots(p, from) >= 0).length;
}

/** Purge des données antérieures à la semaine la plus ancienne consultable. */
export function purgeBefore(minKey) {
  const p = Storage.get('planning');
  const old = Object.keys(p).filter((k) => k < minKey);
  if (!old.length) return 0;
  for (const k of old) delete p[k];
  Storage.set('planning', p);
  return old.length;
}
