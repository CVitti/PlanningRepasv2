/*
 * sample-data.js — Données d'exemple insérées quand le Gist est vide.
 *
 * Point de vigilance : les unités utilisées ici doivent correspondre
 * EXACTEMENT aux noms du catalogue d'unités par défaut (defaults.js).
 */

import { newId } from '../core/ids.js';
import { emptyDocument, STORE_COLORS } from './defaults.js';

export function sampleDocument() {
  const doc = emptyDocument();
  const unitNames = new Set(doc.units.map((u) => u.name));

  const cat = {};
  for (const name of ['Fruits et légumes', 'Boucherie', 'Épicerie', 'Produits laitiers / Œufs']) {
    cat[name] = newId();
    doc.categories.push({ id: cat[name], name });
  }
  const store = { id: newId(), name: 'Supermarché', color: STORE_COLORS[5] };
  doc.stores.push(store);

  const nut = (kcal, fat, satFat, carbs, sugars, fiber, protein, salt) =>
    ({ per: 100, kcal, fat, satFat, carbs, sugars, fiber, protein, salt });
  const ing = {};
  const addIng = (name, unit, category, extra = {}) => {
    if (!unitNames.has(unit)) throw new Error(`Unité inconnue dans les exemples : ${unit}`);
    ing[name] = newId();
    doc.ingredients.push({
      id: ing[name], name, unit, categoryId: cat[category], storeId: store.id,
      gramsPerUnit: null, nutrition: null, ...extra,
    });
  };
  addIng('Riz', 'g', 'Épicerie', { nutrition: nut(352, 1.1, 0.3, 76.8, 0.8, 1.7, 7.4, 0) });
  addIng('Pâtes', 'g', 'Épicerie', { nutrition: nut(348, 2.8, 0.5, 65, 3.5, 5.5, 13, 0) });
  addIng('Poulet', 'g', 'Boucherie', { nutrition: nut(107, 2.1, 0.6, 0, 0, 0, 22, 0.14) });
  addIng('Poivron', 'Unité', 'Fruits et légumes', { gramsPerUnit: 150, nutrition: nut(27, 0.2, 0, 4.6, 4.2, 1.9, 1, 0) });
  addIng('Oignon', 'Unité', 'Fruits et légumes');
  addIng('Crème fraîche', 'c. à s.', 'Produits laitiers / Œufs', { gramsPerUnit: 15, nutrition: nut(292, 30, 20, 3, 3, 0, 2.3, 0.1) });
  addIng('Œuf', 'Unité', 'Produits laitiers / Œufs', { gramsPerUnit: 60, nutrition: nut(140, 9.8, 2.6, 0.5, 0.5, 0, 13, 0.3) });
  addIng('Lait', 'cl', 'Produits laitiers / Œufs', { nutrition: nut(47, 1.6, 1, 4.8, 4.8, 0, 3.3, 0.1) });
  addIng('Flocons d’avoine', 'g', 'Épicerie', { nutrition: nut(362, 7.1, 1.3, 58, 1.7, 11, 11, 0) });
  addIng('Haricots rouges', 'Unité', 'Épicerie', { gramsPerUnit: 250 });

  const addDish = (name, slots, portions, items, recipe = '') => doc.dishes.push({
    id: newId(), name, slots, portions,
    ingredients: items.map(([n, qty]) => ({ id: ing[n], qty })),
    recipe,
  });
  addDish('Poulet poivrons / Riz', ['midi', 'soir'], 1,
    [['Riz', 80], ['Poulet', 120], ['Poivron', 0.5], ['Oignon', 0.25], ['Crème fraîche', 1]],
    'Étape 1 Faire cuire le riz.\nÉtape 2 Faire revenir le poulet, l’oignon et le poivron.\nÉtape 3 Ajouter la crème et servir.');
  addDish('Pâtes au poulet', ['midi', 'soir'], 1, [['Pâtes', 100], ['Poulet', 100], ['Crème fraîche', 1]]);
  addDish('Omelette', ['soir'], 1, [['Œuf', 3], ['Lait', 2], ['Oignon', 0.25]]);
  addDish('Porridge', ['pdj'], 1, [['Flocons d’avoine', 50], ['Lait', 15]]);
  addDish('Chili maison', ['midi', 'soir'], 2,
    [['Riz', 70], ['Haricots rouges', 0.5], ['Oignon', 0.25], ['Poivron', 0.5]],
    'Étape 1 Préparer le chili pour deux repas (une boîte de haricots).');
  return doc;
}
