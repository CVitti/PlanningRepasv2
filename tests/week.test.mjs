/*
 * week.test.mjs — Tests du calcul des fenêtres du planning.
 * Lancer avec : node tests/week.test.mjs (aucune dépendance).
 */
import assert from 'node:assert/strict';
import {
  windowInfo, buildWeek, currentWeekStart, weekLabel, oldestKeptKey, clockKey,
} from '../js/model/week.js';
import { toGrams, compositionNutrition } from '../js/model/nutrition.js';

const cutoff = { pdj: 9, midi: 14, soir: 21 };
const s = (window) => ({ window, cutoff, weeksBefore: 1, weeksAfter: 1 });
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('✓', name); };

// Exemples imposés par le cahier des charges.
test('vendredi soir → vendredi midi : 14 repas, 8 jours dont 2 partiels', () => {
  const win = { startDow: 5, startSlot: 'soir', endDow: 5, endSlot: 'midi' };
  assert.deepEqual([windowInfo(win).meals, windowInfo(win).days], [14, 8]);
  const w = buildWeek('2026-12-18', win);
  assert.equal(w.days.length, 8);
  assert.deepEqual(w.days[0].slots, { pdj: false, midi: false, soir: true });
  assert.deepEqual(w.days[7].slots, { pdj: true, midi: true, soir: false });
  const partial = w.days.filter((d) => !d.slots.midi || !d.slots.soir).length;
  assert.equal(partial, 2);
  assert.equal(weekLabel(w), 'ven. 18/12 soir → ven. 25/12 midi');
});

test('lundi midi → dimanche soir : 14 repas, 7 jours sans verrou', () => {
  const win = { startDow: 1, startSlot: 'midi', endDow: 0, endSlot: 'soir' };
  assert.deepEqual([windowInfo(win).meals, windowInfo(win).days], [14, 7]);
  const w = buildWeek('2026-12-14', win);
  assert.ok(w.days.every((d) => d.slots.midi && d.slots.soir && d.slots.pdj));
});

test('lundi midi → vendredi soir : 10 repas, 5 jours sans verrou', () => {
  const win = { startDow: 1, startSlot: 'midi', endDow: 5, endSlot: 'soir' };
  assert.deepEqual([windowInfo(win).meals, windowInfo(win).days], [10, 5]);
});

test('bornes : 1 repas minimum, 14 maximum', () => {
  assert.equal(windowInfo({ startDow: 1, startSlot: 'midi', endDow: 1, endSlot: 'midi' }).meals, 1);
  assert.equal(windowInfo({ startDow: 1, startSlot: 'soir', endDow: 1, endSlot: 'midi' }).meals, 14);
});

test('semaine courante : change quand le dernier créneau est dépassé', () => {
  const st = s({ startDow: 5, startSlot: 'soir', endDow: 5, endSlot: 'midi' });
  // Mardi 15/12 : semaine commencée le vendredi 11/12.
  assert.equal(currentWeekStart(st, new Date(2026, 11, 15, 12)), '2026-12-11');
  // Vendredi 18/12 à 13 h : le midi de fin n'est pas dépassé.
  assert.equal(currentWeekStart(st, new Date(2026, 11, 18, 13)), '2026-12-11');
  // Vendredi 18/12 à 14 h : on bascule.
  assert.equal(currentWeekStart(st, new Date(2026, 11, 18, 14)), '2026-12-18');
  assert.equal(oldestKeptKey(st, new Date(2026, 11, 18, 14)), '2026-12-11');
});

test('fenêtre lundi → vendredi : le week-end affiche la semaine suivante', () => {
  const st = s({ startDow: 1, startSlot: 'midi', endDow: 5, endSlot: 'soir' });
  assert.equal(currentWeekStart(st, new Date(2026, 11, 18, 20)), '2026-12-14');
  assert.equal(currentWeekStart(st, new Date(2026, 11, 18, 21)), '2026-12-21');
  assert.equal(currentWeekStart(st, new Date(2026, 11, 20, 12)), '2026-12-21');
});

test('changement d’heure : les clés restent en heure locale', () => {
  const win = { startDow: 5, startSlot: 'soir', endDow: 5, endSlot: 'midi' };
  const w = buildWeek('2026-03-27', win); // passage à l'heure d'été le 29/03
  assert.deepEqual(w.days.map((d) => d.key.slice(8)), ['27', '28', '29', '30', '31', '01', '02', '03']);
});

test('nutrition : conversions et valeurs inconnues', () => {
  const ing = (unit, extra = {}) => ({ unit, nutrition: { per: 100, kcal: 200 }, ...extra });
  assert.equal(toGrams(2, ing('kg')), 2000);
  assert.equal(toGrams(3, ing('Unité', { gramsPerUnit: 60 })), 180);
  assert.equal(toGrams(5, ing('cl')), 50);
  assert.equal(toGrams(1, ing('Unité')), null);
  const map = new Map([
    ['a', { id: 'a', unit: 'g', nutrition: { per: 100, kcal: 200, fat: null } }],
    ['b', { id: 'b', unit: 'Unité', nutrition: { per: 100, kcal: 50 } }],
    ['c', { id: 'c', unit: 'g', nutrition: null }],
  ]);
  const { rows, total } = compositionNutrition([{ id: 'a', qty: 50 }, { id: 'b', qty: 1 }, { id: 'c', qty: 10 }], map);
  assert.equal(rows[0].values.kcal, 100);
  assert.equal(rows[1].values.kcal, '?');
  assert.equal(rows[2].values.kcal, null);
  assert.equal(total.kcal, 100);
  assert.equal(total.fat, null);
});

test('repère horaire : change au dépassement d’un créneau, au nouveau jour et à la nouvelle semaine', () => {
  const st = s({ startDow: 5, startSlot: 'soir', endDow: 5, endSlot: 'midi' });
  const at = (d, h, m = 0) => clockKey(st, new Date(2026, 11, d, h, m));
  assert.equal(at(16, 10), at(16, 13, 59)); // rien ne change entre 9 h et 14 h
  assert.notEqual(at(16, 13, 59), at(16, 14)); // midi dépassé
  assert.notEqual(at(16, 23), at(17, 1)); // nouveau jour
  assert.equal(at(18, 13).split('|')[0], '2026-12-11'); // vendredi avant 14 h : semaine en cours
  assert.equal(at(18, 14).split('|')[0], '2026-12-18'); // midi du vendredi passé : nouvelle semaine
});

console.log(`\n${n} tests réussis`);
