/*
 * ids.js — Génération d'identifiants courts et uniques (même forme que
 * l'ancien site : horodatage en base 36 + aléa), pour les ingrédients,
 * plats, catégories, articles de courses…
 */
export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
