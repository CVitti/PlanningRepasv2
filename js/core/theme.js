/*
 * theme.js — Thèmes de couleurs (clair, variantes claires, sombre).
 *
 * Le choix est propre à chaque appareil (localStorage) : on peut vouloir le
 * thème sombre sur le téléphone et la Sauge sur le PC. « auto » suit le
 * réglage du système. Sans choix enregistré (ou si le navigateur refuse le
 * stockage), le thème sombre s'applique. Le thème est aussi appliqué par un petit script dans
 * index.html, avant le premier affichage, pour éviter un flash : ce script
 * reprend la même logique et doit rester cohérent avec ce fichier.
 */

import { faviconSvg } from './logo.js';

const KEY = 'planningRepas.theme';
// Dernier thème clair choisi : c'est lui qu'utilise « auto » quand le
// système est en clair, pour ne pas perdre la variante.
const LIGHT_KEY = 'planningRepas.lightTheme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

/**
 * Thèmes proposés dans les réglages. Les couleurs servent uniquement à
 * peindre le bouton de chaque thème pour donner un aperçu ; elles reprennent
 * --bg / --surface / --accent / --accent-strong / --text de theme.css.
 */
export const THEMES = [
  { id: 'light', label: 'Clair', bg: '#f7f6f3', surface: '#ffffff', accent: '#a9c8f0', strong: '#3f6fa6', text: '#2c2b29' },
  { id: 'sauge', label: 'Sauge', bg: '#eef3ec', surface: '#fbfdfa', accent: '#9fceb0', strong: '#2e7650', text: '#243028' },
  { id: 'menthe', label: 'Menthe', bg: '#edf5f3', surface: '#fafdfc', accent: '#96d1c4', strong: '#1f7566', text: '#20302d' },
  { id: 'brume', label: 'Brume', bg: '#eef2f5', surface: '#fbfcfd', accent: '#a9c3d6', strong: '#3a6683', text: '#24303a' },
  { id: 'lavande', label: 'Lavande', bg: '#f2f0f7', surface: '#fcfbfe', accent: '#c3b4e6', strong: '#5d47a0', text: '#2b2638' },
  { id: 'peche', label: 'Pêche', bg: '#f8f1ec', surface: '#fffcfa', accent: '#f1bfa0', strong: '#a8532a', text: '#3a2b24' },
  { id: 'rose', label: 'Rose poudré', bg: '#f7f0f1', surface: '#fefbfb', accent: '#e3b3bd', strong: '#9a4558', text: '#36282b' },
  { id: 'dark', label: 'Sombre', bg: '#1b1d22', surface: '#25282f', accent: '#7fb3ff', strong: '#8cc0ff', text: '#f0eee9' },
];
const LIGHT_IDS = THEMES.filter((t) => t.id !== 'dark').map((t) => t.id);
const byId = (id) => THEMES.find((t) => t.id === id);

export const DEFAULT_THEME = 'dark';

/** Lecture protégée : certains navigateurs refusent le stockage (exception). */
const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* choix gardé pour la page */ } };
let unsaved = null; // choix fait sur un appareil qui refuse le stockage

/** Choix enregistré ; aucun choix ou une valeur inconnue vaut le thème sombre. */
export function getThemeChoice() {
  const c = unsaved ?? load(KEY);
  return c === 'auto' || byId(c) ? c : DEFAULT_THEME;
}

const lightTheme = () => {
  const l = load(LIGHT_KEY);
  return LIGHT_IDS.includes(l) ? l : 'light';
};

function apply() {
  const choice = getThemeChoice();
  const theme = choice === 'auto' ? (systemDark.matches ? 'dark' : lightTheme()) : choice;
  document.documentElement.dataset.theme = theme;
  // Barre d'adresse mobile aux couleurs du thème.
  const t = byId(theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.accent);
  // Favicon de l'onglet à la couleur du thème ; dessin foncé sur le fond
  // clair du thème sombre, blanc ailleurs.
  const svg = faviconSvg(t.strong, theme === 'dark' ? t.bg : '#ffffff');
  document.querySelector('link[rel="icon"]')?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(svg)}`);
}

export function setThemeChoice(choice) {
  if (choice !== 'auto' && !byId(choice)) return;
  unsaved = choice;
  save(KEY, choice);
  if (LIGHT_IDS.includes(choice)) save(LIGHT_KEY, choice);
  apply();
}

export function initTheme() {
  apply();
  systemDark.addEventListener('change', apply);
}
