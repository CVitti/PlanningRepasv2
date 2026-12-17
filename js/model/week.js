/*
 * week.js — Calcul des semaines du planning (fonctions pures, testables
 * sans navigateur : voir tests/week.test.mjs).
 *
 * La fenêtre est définie par un jour + créneau de début et un jour + créneau
 * de fin. On avance créneau par créneau (midi, soir, midi, soir…) depuis le
 * début jusqu'à la fin : la fenêtre couvre de 1 à 14 repas, le petit-déjeuner
 * n'étant pas compté.
 *
 * Index des créneaux depuis le jour de début : jour i → midi = 2i, soir = 2i+1.
 * Un créneau d'un jour affiché mais hors de [début, fin] est verrouillé.
 *
 * Choix retenu pour le petit-déjeuner : il appartient à la semaine qui
 * contient le midi du même jour. Ainsi, quand deux semaines partagent un jour
 * (vendredi soir → vendredi midi), chaque petit-déjeuner n'est compté qu'une fois.
 */

import { addDays, dateLabel, dowOf, shortLabel, toKey } from '../core/dates.js';

const SLOT_INDEX = { pdj: 0, midi: 1, soir: 2 };

/** Nombre de repas et de jours couverts par une fenêtre. */
export function windowInfo(win) {
  const startIdx = win.startSlot === 'soir' ? 1 : 0;
  let endIdx = ((win.endDow - win.startDow + 7) % 7) * 2 + (win.endSlot === 'soir' ? 1 : 0);
  if (endIdx < startIdx) endIdx += 14; // la fin tombe la semaine suivante
  return { startIdx, endIdx, meals: endIdx - startIdx + 1, days: Math.floor(endIdx / 2) + 1 };
}

/**
 * Construit une semaine à partir de sa date de début.
 * @returns {{startKey, days: [{key, slots: {pdj, midi, soir}}], first, last, meals}}
 *          slots[x] vaut true si le créneau est dans la fenêtre.
 */
export function buildWeek(startKey, win) {
  const { startIdx, endIdx, meals, days: nbDays } = windowInfo(win);
  const days = [];
  for (let i = 0; i < nbDays; i++) {
    const midi = 2 * i >= startIdx && 2 * i <= endIdx;
    const soir = 2 * i + 1 >= startIdx && 2 * i + 1 <= endIdx;
    days.push({ key: addDays(startKey, i), slots: { pdj: midi, midi, soir } });
  }
  return {
    startKey,
    days,
    meals,
    first: { key: startKey, slot: win.startSlot },
    last: { key: addDays(startKey, Math.floor(endIdx / 2)), slot: endIdx % 2 ? 'soir' : 'midi' },
  };
}

/** Créneaux de la semaine dans l'ordre chronologique, avec leur statut. */
export function weekSlots(week) {
  const out = [];
  for (const day of week.days) {
    for (const slot of ['pdj', 'midi', 'soir']) out.push({ key: day.key, slot, inWindow: day.slots[slot] });
  }
  return out;
}

/** Heure à laquelle un créneau est considéré comme dépassé. */
export function deadline(key, slot, cutoff) {
  const [y, m, d] = key.split('-').map(Number);
  const h = Number(cutoff[slot] ?? 0);
  return new Date(y, m - 1, d, Math.floor(h), Math.round((h % 1) * 60));
}

export function isPassed(key, slot, cutoff, now = new Date()) {
  return now >= deadline(key, slot, cutoff);
}

/** Date du jour « dow » le plus récent, aujourd'hui compris. */
export function weekStartOnOrBefore(key, dow) {
  return addDays(key, -((dowOf(key) - dow + 7) % 7));
}

/**
 * Début de la semaine courante : la première semaine dont le dernier créneau
 * n'est pas encore dépassé. La semaine courante commence donc dès que le
 * dernier créneau de la précédente est passé (y compris pendant un « trou »
 * entre deux fenêtres, par exemple le week-end pour lundi → vendredi).
 */
export function currentWeekStart(settings, now = new Date()) {
  // Deux semaines en arrière suffisent : une fenêtre dure au plus 8 jours.
  let start = addDays(weekStartOnOrBefore(toKey(now), settings.window.startDow), -14);
  for (let i = 0; i < 6; i++) {
    const w = buildWeek(start, settings.window);
    if (!isPassed(w.last.key, w.last.slot, settings.cutoff, now)) return start;
    start = addDays(start, 7);
  }
  return start;
}

/**
 * Repère de l'état « horaire » de l'affichage. Il change quand un créneau du
 * jour est dépassé, quand la date change ou quand la semaine courante change :
 * l'écran doit alors être redessiné (jour courant, grisé, prochain repas).
 */
export function clockKey(settings, now = new Date()) {
  const today = toKey(now);
  const passed = ['pdj', 'midi', 'soir'].filter((s) => isPassed(today, s, settings.cutoff, now)).length;
  return `${currentWeekStart(settings, now)}|${today}|${passed}`;
}

/** Semaines consultables : de -weeksBefore à +weeksAfter autour de la courante. */
export function availableWeeks(settings, now = new Date()) {
  const cur = currentWeekStart(settings, now);
  const out = [];
  for (let o = -settings.weeksBefore; o <= settings.weeksAfter; o++) {
    out.push({ offset: o, week: buildWeek(addDays(cur, 7 * o), settings.window) });
  }
  return out;
}

/** Première date conservée : tout ce qui précède est purgé au démarrage. */
export function oldestKeptKey(settings, now = new Date()) {
  return addDays(currentWeekStart(settings, now), -7 * settings.weeksBefore);
}

const SLOT_WORD = { midi: 'midi', soir: 'soir' };

/** Libellé complet d'une semaine : « ven. 18/12 soir → ven. 25/12 midi ». */
export function weekLabel(week) {
  return `${shortLabel(week.first.key)} ${SLOT_WORD[week.first.slot]} → ${shortLabel(week.last.key)} ${SLOT_WORD[week.last.slot]}`;
}

/** Titre court d'une semaine, dates seules : « 18/12 → 25/12 ». */
export function weekDates(week) {
  return `${dateLabel(week.first.key)} → ${dateLabel(week.last.key)}`;
}

/** Compare deux créneaux (clé de date puis ordre petit-déj < midi < soir). */
export function compareSlots(a, b) {
  if (a.key !== b.key) return a.key < b.key ? -1 : 1;
  return SLOT_INDEX[a.slot] - SLOT_INDEX[b.slot];
}
