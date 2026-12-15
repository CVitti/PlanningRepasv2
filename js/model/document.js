/*
 * document.js — Lecture, validation et conversion du fichier de données.
 *
 * Règle importante : un fichier illisible n'est JAMAIS remplacé en silence
 * par des données vides. parseDocument() lève une DocumentError ; l'appelant
 * affiche l'erreur et l'application ne démarre pas (donc n'écrit rien).
 *
 * migrateLegacy() convertit le fichier de l'ancien site (champs « slot »,
 * « double », « __free__ »…) vers le format actuel, pour le bouton d'import.
 */

import { newId } from '../core/ids.js';
import {
  SCHEMA_VERSION, DEFAULT_CATEGORY, DEFAULT_SETTINGS, NUTRIENTS, SLOTS, defaultUnits,
} from './defaults.js';

export class DocumentError extends Error {}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');

/** Vrai si l'objet ressemble au format de l'ancien site. */
export function isLegacy(obj) {
  if (!isObject(obj) || 'schemaVersion' in obj) return false;
  return 'shoppingChecked' in obj
    || isObject(obj.settings?.planningWindow)
    || (Array.isArray(obj.dishes) && obj.dishes.some((d) => 'slot' in d || 'double' in d));
}

/**
 * Lit le contenu brut du Gist.
 * @returns {{doc: object|null, isEmpty: boolean}}
 */
export function parseDocument(raw) {
  if (raw == null || raw.trim() === '') return { doc: null, isEmpty: true };
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new DocumentError('Le fichier de données du Gist est illisible (JSON invalide). '
      + 'Rien n’a été modifié : corrige le fichier sur GitHub ou choisis un autre Gist.');
  }
  if (isObject(obj) && Object.keys(obj).length === 0) return { doc: null, isEmpty: true };
  if (isLegacy(obj)) {
    throw new DocumentError('Ce Gist contient les données de l’ancien site. Pour ne pas casser '
      + 'l’ancien site, utilise un nouveau Gist puis importe ce fichier depuis les Réglages.');
  }
  return { doc: normalize(obj), isEmpty: false };
}

/** Variante pour un contenu distant relu en cours d'utilisation (conflit, rafraîchissement). */
export function parseRemote(raw) {
  const { doc } = parseDocument(raw);
  if (!doc) throw new DocumentError('Le Gist distant est vide.');
  return doc;
}

/**
 * Vérifie la structure et complète les champs manquants. Lève une erreur si
 * le contenu n'est pas reconnu.
 */
export function normalize(obj) {
  if (!isObject(obj) || typeof obj.schemaVersion !== 'number') {
    throw new DocumentError('Format de données non reconnu.');
  }
  if (obj.schemaVersion > SCHEMA_VERSION) {
    throw new DocumentError('Ces données viennent d’une version plus récente du site. '
      + 'Recharge la page (Ctrl+F5) pour obtenir la dernière version.');
  }
  const arrays = ['units', 'categories', 'stores', 'ingredients', 'dishes', 'shopping', 'favorites'];
  for (const k of arrays) {
    if (obj[k] === undefined) obj[k] = [];
    else if (!Array.isArray(obj[k])) throw new DocumentError(`Champ « ${k} » invalide.`);
  }
  if (!isObject(obj.planning)) obj.planning = {};
  obj.settings = mergeSettings(obj.settings);
  ensureDefaultCategory(obj);
  return obj;
}

function mergeSettings(s) {
  const d = structuredClone(DEFAULT_SETTINGS);
  if (!isObject(s)) return d;
  return {
    window: { ...d.window, ...(isObject(s.window) ? s.window : {}) },
    cutoff: { ...d.cutoff, ...(isObject(s.cutoff) ? s.cutoff : {}) },
    weeksBefore: Number.isInteger(s.weeksBefore) ? s.weeksBefore : d.weeksBefore,
    weeksAfter: Number.isInteger(s.weeksAfter) ? s.weeksAfter : d.weeksAfter,
  };
}

/** La catégorie « Autres » doit toujours exister (catégorie par défaut). */
function ensureDefaultCategory(doc) {
  let cat = doc.categories.find((c) => c.name.toLowerCase() === DEFAULT_CATEGORY.toLowerCase());
  if (!cat) {
    cat = { id: newId(), name: DEFAULT_CATEGORY };
    doc.categories.push(cat);
  }
  return cat.id;
}

/** Fichier choisi par l'utilisateur (ancien ou nouveau format) → document. */
export function importFileContent(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new DocumentError('Ce fichier n’est pas un JSON valide.');
  }
  if (isLegacy(obj)) return migrateLegacy(obj);
  return normalize(obj);
}

/* ---------- Conversion depuis l'ancien site ---------- */

function convertNutrition(n) {
  if (!isObject(n)) return null;
  const out = { per: num(n.per) ?? 100 };
  for (const { key } of NUTRIENTS) out[key] = num(n[key]);
  return out;
}

const LEGACY_SLOTS = { both: ['midi', 'soir'], midi: ['midi'], soir: ['soir'], pdj: ['pdj'] };

export function migrateLegacy(old) {
  const doc = {
    schemaVersion: SCHEMA_VERSION,
    units: [], categories: [], stores: [], ingredients: [], dishes: [],
    planning: {}, shopping: [], favorites: [], settings: structuredClone(DEFAULT_SETTINGS),
  };

  // Unités : l'ancien type « cuisine » (c. à s., pincée…) rejoint « autre ».
  doc.units = Array.isArray(old.units) && old.units.length
    ? old.units.map((u) => ({
      id: u.id || newId(),
      name: str(u.name),
      type: ['poids', 'volume'].includes(u.type) ? u.type : 'autre',
    }))
    : defaultUnits();

  doc.categories = (old.categories || []).map((c) => ({ id: c.id, name: str(c.name) }));
  const autresId = ensureDefaultCategory(doc);
  const catIds = new Set(doc.categories.map((c) => c.id));

  for (const i of old.ingredients || []) {
    const unit = str(i.unit) || 'Unité';
    // Garantit que chaque unité utilisée existe bien dans le catalogue.
    if (!doc.units.some((u) => u.name === unit)) doc.units.push({ id: newId(), name: unit, type: 'autre' });
    doc.ingredients.push({
      id: i.id,
      name: str(i.name),
      unit,
      categoryId: catIds.has(i.categoryId) ? i.categoryId : autresId,
      storeId: null,
      gramsPerUnit: num(i.gramsPerUnit),
      nutrition: convertNutrition(i.nutrition),
    });
  }
  const ingIds = new Set(doc.ingredients.map((i) => i.id));

  for (const d of old.dishes || []) {
    doc.dishes.push({
      id: d.id,
      name: str(d.name),
      slots: LEGACY_SLOTS[d.slot] ? [...LEGACY_SLOTS[d.slot]] : ['midi', 'soir'],
      portions: d.double ? 2 : 1,
      ingredients: (d.ingredients || [])
        .filter((x) => ingIds.has(x.id) && num(x.qty) !== null)
        .map((x) => ({ id: x.id, qty: x.qty })),
      recipe: str(d.recipe),
    });
  }
  const dishIds = new Set(doc.dishes.map((d) => d.id));

  // Planning : « __free__ » devient un repas libre, la note « soir_note » suit.
  for (const [key, day] of Object.entries(old.planning || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !isObject(day)) continue;
    const out = {};
    for (const slot of SLOTS) {
      const v = day[slot];
      if (v === '__free__') {
        out[slot] = { free: true };
        if (str(day[`${slot}_note`]).trim()) out[slot].note = day[`${slot}_note`].trim();
      } else if (dishIds.has(v)) {
        out[slot] = { dish: v };
      }
    }
    if (Object.keys(out).length) doc.planning[key] = out;
  }

  for (const it of old.shoppingList || []) {
    if (!isObject(it) || !str(it.name)) continue;
    doc.shopping.push({
      id: it.id || newId(),
      name: it.name,
      ingredientId: ingIds.has(it.ingredientId) ? it.ingredientId : null,
      qty: num(it.qty),
      unit: str(it.unit),
      categoryId: catIds.has(it.categoryId) ? it.categoryId : autresId,
      storeId: null,
      checked: !!it.checked,
    });
  }

  const w = old.settings?.planningWindow;
  if (isObject(w)) doc.settings.window = { ...doc.settings.window, ...w };
  const c = old.settings?.cutoffHours;
  if (isObject(c)) doc.settings.cutoff = { ...doc.settings.cutoff, ...c };
  return doc;
}
