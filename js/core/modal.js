/*
 * modal.js — Fenêtres modales : formulaire, confirmation, choix.
 *
 * Une seule fonction openModal() sert à tout : le contenu est un élément
 * DOM construit par l'appelant, ce qui laisse chaque vue gérer son état.
 */

import { esc, html } from './dom.js';

/**
 * Ouvre une modale.
 * @param {object} o
 * @param {string} o.title   Titre (texte brut, échappé ici).
 * @param {Element} o.body   Contenu.
 * @param {Array} o.actions  Boutons [{label, kind, onClick}] ; onClick peut
 *                           renvoyer false pour garder la modale ouverte.
 * @param {string} o.size    '', 'wide' ou 'full'.
 * @returns {{close: Function, el: Element}}
 */
export function openModal({ title, body, actions = [], size = '', onClose } = {}) {
  const overlay = html(`
    <div class="modal-overlay" role="dialog" aria-modal="true">
      <div class="modal ${size ? `modal-${size}` : ''}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button class="act-btn act-neutral modal-x" type="button" aria-label="Fermer" title="Fermer"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-foot"></div>
      </div>
    </div>`);
  overlay.querySelector('.modal-body').append(body);
  const foot = overlay.querySelector('.modal-foot');
  if (!actions.length) foot.remove();

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e) => {
    // Échap ne ferme que la modale du dessus.
    if (e.key === 'Escape' && overlay === document.querySelector('.modal-overlay:last-of-type')) close();
  };

  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn ${a.kind ? `btn-${a.kind}` : ''}`;
    b.textContent = a.label;
    b.addEventListener('click', async () => {
      const keep = await a.onClick?.();
      if (keep !== false) close();
    });
    foot.append(b);
  }

  overlay.querySelector('.modal-x').addEventListener('click', close);
  // Un clic sur le fond ferme, sauf si le clic a commencé dans la modale
  // (sélection de texte qui déborde).
  let downOnOverlay = false;
  overlay.addEventListener('mousedown', (e) => { downOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', (e) => { if (e.target === overlay && downOnOverlay) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  const first = body.querySelector('input:not([type=hidden]), textarea, select');
  if (first) first.focus();
  return { close, el: overlay };
}

/** Confirmation oui/non. Renvoie une promesse de booléen. */
export function confirmDialog(message, { title = 'Confirmation', okLabel = 'Confirmer', danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const p = document.createElement('p');
    p.className = 'confirm-text';
    p.textContent = message;
    openModal({
      title,
      body: p,
      actions: [
        { label: 'Annuler' },
        { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => { answer = true; } },
      ],
      onClose: () => resolve(answer),
    });
  });
}

/**
 * Choix entre plusieurs boutons [{label, kind, value}]. Renvoie une promesse
 * de la valeur du bouton choisi, ou null si la fenêtre est fermée sans choix.
 */
export function choiceDialog(message, { title = 'Confirmation', choices = [] } = {}) {
  return new Promise((resolve) => {
    let answer = null;
    const p = document.createElement('p');
    p.className = 'confirm-text';
    p.textContent = message;
    openModal({
      title,
      body: p,
      actions: choices.map((c) => ({ label: c.label, kind: c.kind, onClick: () => { answer = c.value ?? null; } })),
      onClose: () => resolve(answer),
    });
  });
}

/** Message simple avec un bouton OK. */
export function alertDialog(message, title = 'Information') {
  return confirmDialog(message, { title, okLabel: 'OK' });
}
