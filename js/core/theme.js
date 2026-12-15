/*
 * theme.js — Thème clair / sombre.
 *
 * Le choix est propre à chaque appareil (localStorage) : on peut vouloir le
 * thème sombre sur le téléphone et le clair sur le PC. « auto » suit le
 * réglage du système. Le thème est aussi appliqué par un petit script dans
 * index.html, avant le premier affichage, pour éviter un flash blanc.
 */

const KEY = 'planningRepas.theme';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

export const getThemeChoice = () => localStorage.getItem(KEY) || 'auto';

function apply() {
  const choice = getThemeChoice();
  const dark = choice === 'dark' || (choice === 'auto' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function setThemeChoice(choice) {
  localStorage.setItem(KEY, choice);
  apply();
}

/** Bascule rapide depuis le header : clair ↔ sombre. */
export function toggleTheme() {
  setThemeChoice(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}

export function initTheme() {
  apply();
  systemDark.addEventListener('change', apply);
}
