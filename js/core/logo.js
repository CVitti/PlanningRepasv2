/*
 * logo.js — Logo de l'application : assiette entre une fourchette et un
 * couteau, dessiné au trait.
 *
 * Un seul dessin sert à deux usages :
 * - le logo du header, en currentColor, qui prend donc la couleur du thème ;
 * - le favicon, regénéré à chaque changement de thème (theme.js) pour que
 *   l'onglet du navigateur suive aussi la couleur choisie.
 * icons/icon.svg et les PNG d'icônes reprennent ce dessin (couleurs du
 * thème clair) : ils doivent rester cohérents avec ce fichier.
 */

/** Tracés en coordonnées 0–24. */
const GLYPH = `
  <circle cx="12" cy="12" r="5.2"/>
  <circle cx="12" cy="12" r="2.5" stroke-width="1.4"/>
  <path d="M1.6 3v4a1.9 1.9 0 0 0 3.8 0V3M3.5 9v12"/>
  <path d="M22.2 21V3c-1.7 1-2.6 3.3-2.6 6V13h2.6"/>`;

const ATTRS = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

/** Logo du header : suit la couleur du texte (currentColor). */
export function logoSvg(cls = 'brand-logo') {
  return `<svg class="${cls}" viewBox="0 0 24 24" ${ATTRS} stroke="currentColor" stroke-width="2"
    aria-hidden="true" focusable="false">${GLYPH}</svg>`;
}

/**
 * Favicon : carré arrondi de la couleur forte du thème, dessin en blanc (ou
 * foncé si la couleur de fond est claire, comme en thème sombre).
 * Les couleurs viennent de THEMES (constantes), jamais d'une saisie.
 */
export function faviconSvg(color, ink = '#ffffff') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect width="24" height="24" rx="5.5" fill="${color}"/>
  <g transform="translate(2.6 2.6) scale(.783)" ${ATTRS} stroke="${ink}" stroke-width="2.2">${GLYPH}</g>
</svg>`;
}
