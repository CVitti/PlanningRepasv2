/*
 * settings.js — Réglages : fenêtre du planning (avec le nombre de repas
 * calculé en direct), heures de dépassement des créneaux, nombre de semaines
 * consultables, thème, sauvegarde / import des données et déconnexion.
 *
 * À l'enregistrement, le planning revient à la semaine courante et tous les
 * écrans dépendants se mettent à jour sans rechargement (Storage notifie).
 */

import { esc, html, $ } from '../core/dom.js';
import { DOW_LONG, toKey } from '../core/dates.js';
import { confirmDialog } from '../core/modal.js';
import { toastSuccess, toastError } from '../core/toast.js';
import { Storage } from '../core/storage.js';
import * as Creds from '../core/credentials.js';
import { getThemeChoice, setThemeChoice, THEMES } from '../core/theme.js';
import { SLOT_LABELS } from '../model/defaults.js';
import { windowInfo, oldestKeptKey } from '../model/week.js';
import { importFileContent } from '../model/document.js';
import { purgeBefore } from '../model/planning.js';
import { resetPlanningWeek } from './planning.js';

// Lundi en premier dans les listes, comme dans un calendrier français.
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];

const dowSelect = (name, value) => `<select name="${name}">${DOW_ORDER.map((d) =>
  `<option value="${d}" ${d === value ? 'selected' : ''}>${DOW_LONG[d]}</option>`).join('')}</select>`;
const slotSelect = (name, value) => `<select name="${name}">${['midi', 'soir'].map((s) =>
  `<option value="${s}" ${s === value ? 'selected' : ''}>${SLOT_LABELS[s]}</option>`).join('')}</select>`;

/**
 * Bouton de choix du thème, peint aux couleurs du thème qu'il représente
 * (fond, surface, accent, texte) pour en donner un aperçu sans l'appliquer.
 * « Automatique » est coupé en deux : clair d'un côté, sombre de l'autre.
 * Les couleurs viennent de THEMES (constantes), pas d'une saisie.
 */
function themeChip(id, label, current, t) {
  const vars = t
    ? `--t-bg:${t.bg};--t-surface:${t.surface};--t-accent:${t.accent};--t-strong:${t.strong};--t-text:${t.text}`
    : '';
  const swatches = t
    ? `<span class="theme-swatches"><i style="background:${t.surface}"></i><i style="background:${t.accent}"></i><i style="background:${t.strong}"></i></span>`
    : '<span class="theme-swatches"><i class="half"></i></span>';
  return `<button class="theme-chip ${t ? '' : 'theme-auto'} ${current === id ? 'active' : ''}" style="${vars}"
      data-theme-choice="${id}" aria-pressed="${current === id}">${swatches}<span class="theme-name">${label}</span></button>`;
}

export function renderSettings(root) {
  const s = Storage.get('settings');
  const theme = getThemeChoice();
  const el = html(`<div class="settings">
      <form class="panel form" data-settings autocomplete="off">
        <h2>Fenêtre du planning</h2>
        <div class="form-row">
          <label>Début ${dowSelect('startDow', s.window.startDow)}</label>
          <label>&nbsp;${slotSelect('startSlot', s.window.startSlot)}</label>
        </div>
        <div class="form-row">
          <label>Fin ${dowSelect('endDow', s.window.endDow)}</label>
          <label>&nbsp;${slotSelect('endSlot', s.window.endSlot)}</label>
        </div>
        <p class="window-info" data-window-info></p>

        <h2>Créneaux dépassés</h2>
        <p class="muted small">Heure à partir de laquelle un créneau est assombri (il reste modifiable).</p>
        <div class="form-row three">
          ${['pdj', 'midi', 'soir'].map((k) => `<label>${SLOT_LABELS[k]}
            <span class="input-suffix"><input name="cut-${k}" type="number" min="0" max="23" step="1" value="${s.cutoff[k]}"><span>h</span></span></label>`).join('')}
        </div>

        <h2>Navigation</h2>
        <div class="form-row">
          <label>Semaines précédentes consultables <input name="weeksBefore" type="number" min="0" max="4" value="${s.weeksBefore}"></label>
          <label>Semaines suivantes consultables <input name="weeksAfter" type="number" min="0" max="4" value="${s.weeksAfter}"></label>
        </div>
        <p class="muted small">Les jours antérieurs à la plus ancienne semaine consultable sont supprimés au démarrage.</p>
        <button class="btn btn-primary" type="submit">Enregistrer les réglages</button>
      </form>

      <div class="panel">
        <h2>Thème <small class="muted">(propre à cet appareil)</small></h2>
        <div class="theme-picker">${themeChip('auto', 'Automatique', theme)}${THEMES.map((t) => themeChip(t.id, t.label, theme, t)).join('')}</div>
      </div>

      <div class="panel">
        <h2>Données</h2>
        <p class="muted small">L’import remplace toutes les données actuelles. Il accepte une sauvegarde
          de ce site ou le fichier de l’ancien site (converti automatiquement).</p>
        <div class="btn-row">
          <button class="btn" data-act="export">Exporter une sauvegarde</button>
          <label class="btn">Importer un fichier JSON<input type="file" accept=".json,application/json" data-import hidden></label>
        </div>
      </div>

      <div class="panel">
        <h2>Compte</h2>
        <p>Gist de données : <code class="mono">${esc(Creds.getGistId())}</code>
          <button class="btn btn-small" data-act="copy-gist">Copier</button></p>
        ${Creds.isLinkSession() ? '<p class="muted small">Connecté par lien de connexion : les identifiants seront effacés à la fermeture de cet onglet.</p>' : ''}
        <p class="muted small">Le lien de connexion contient ton token et l’identifiant du Gist : ouvert sur un autre
          appareil, il connecte sans rien saisir, pour l’onglet en cours seulement. Utile sur un appareil qui
          ne garde rien d’une session à l’autre. Garde-le aussi secret que le token.</p>
        <div class="btn-row">
          <button class="btn" data-act="copy-link">Copier le lien de connexion</button>
          <button class="btn btn-danger" data-act="logout">Se déconnecter de cet appareil</button>
        </div>
      </div>
    </div>`);

  const form = $('[data-settings]', el);
  const readWindow = () => ({
    startDow: Number(form.elements.startDow.value),
    startSlot: form.elements.startSlot.value,
    endDow: Number(form.elements.endDow.value),
    endSlot: form.elements.endSlot.value,
  });
  const showInfo = () => {
    const info = windowInfo(readWindow());
    $('[data-window-info]', el).textContent = `${info.meals} repas sur ${info.days} jour(s) affiché(s) (hors petit-déjeuner).`;
  };
  form.addEventListener('change', showInfo);
  showInfo();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const cutoff = {};
    for (const k of ['pdj', 'midi', 'soir']) {
      const v = Number(form.elements[`cut-${k}`].value);
      if (!Number.isInteger(v) || v < 0 || v > 23) { toastError('Les heures doivent être entre 0 et 23.'); return; }
      cutoff[k] = v;
    }
    const before = Number(form.elements.weeksBefore.value);
    const after = Number(form.elements.weeksAfter.value);
    if (![before, after].every((n) => Number.isInteger(n) && n >= 0 && n <= 4)) {
      toastError('Le nombre de semaines doit être entre 0 et 4.');
      return;
    }
    const next = { window: readWindow(), cutoff, weeksBefore: before, weeksAfter: after };
    Storage.set('settings', next);
    resetPlanningWeek();
    toastSuccess('Réglages enregistrés.');
  });

  el.addEventListener('click', async (e) => {
    const themeBtn = e.target.closest('[data-theme-choice]');
    if (themeBtn) { setThemeChoice(themeBtn.dataset.themeChoice); renderSettings(root); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'export') exportData();
    if (act === 'copy-gist') {
      navigator.clipboard.writeText(Creds.getGistId())
        .then(() => toastSuccess('Identifiant copié.'), () => toastError('Copie impossible.'));
    }
    if (act === 'copy-link' && await confirmDialog('Ce lien contient ton token GitHub : toute personne qui l’obtient '
      + 'peut lire et modifier tes Gists. Ne le partage pas et garde-le uniquement dans les favoris de ton appareil. '
      + 'Pour l’invalider, supprime le token sur GitHub.', { title: 'Copier le lien de connexion', okLabel: 'Copier le lien' })) {
      navigator.clipboard.writeText(Creds.connectionLink())
        .then(() => toastSuccess('Lien de connexion copié.'), () => toastError('Copie impossible.'));
    }
    if (act === 'logout' && await confirmDialog('Effacer le token et l’identifiant du Gist de cet appareil ? '
      + 'Tes données restent dans le Gist.', { okLabel: 'Se déconnecter', danger: true })) {
      if (Storage.hasPending()) await Storage.flush();
      Creds.logout();
      location.reload();
    }
  });

  $('[data-import]', el).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let doc;
    try {
      doc = importFileContent(await file.text());
    } catch (err) {
      toastError(err.message);
      return;
    }
    const summary = `${doc.ingredients.length} ingrédient(s), ${doc.dishes.length} plat(s), `
      + `${Object.keys(doc.planning).length} jour(s) de planning.`;
    if (!await confirmDialog(`Remplacer toutes les données actuelles par ce fichier ? (${summary})`,
      { okLabel: 'Importer', danger: true })) return;
    Storage.replaceAll(doc);
    purgeBefore(oldestKeptKey(doc.settings));
    resetPlanningWeek();
    toastSuccess(`Import réussi : ${summary}`);
  });

  root.replaceChildren(el);
}

function exportData() {
  const blob = new Blob([JSON.stringify(Storage.all(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `planning-repas-${toKey(new Date())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
