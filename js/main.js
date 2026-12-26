/*
 * main.js — Point d'entrée : démarrage, gestion des erreurs de chargement,
 * structure de la page (header, navigation) et routage entre les écrans.
 *
 * Navigation par ancre (#/planning, #/courses, #/catalogue/…, #/reglages) :
 * GitHub Pages ne sert qu'un fichier statique, l'ancre évite toute page 404.
 */

import { VERSION } from './version.js';
import { esc, html, $, mobileQuery } from './core/dom.js';
import * as Creds from './core/credentials.js';
import * as Gist from './core/gist.js';
import { Storage } from './core/storage.js';
import { mountSyncIndicator } from './core/sync-indicator.js';
import { initTheme } from './core/theme.js';
import { logoSvg } from './core/logo.js';
import { hardReload, announceReload } from './core/reload.js';
import { icon } from './views/icons.js';
import { openModal } from './core/modal.js';
import { toastInfo, toastError } from './core/toast.js';
import { parseDocument } from './model/document.js';
import { sampleDocument } from './model/sample-data.js';
import { clockKey, oldestKeptKey } from './model/week.js';
import { purgeBefore } from './model/planning.js';
import { purgeImports } from './model/shopping.js';
import { watchClock } from './core/clock.js';
import { showSetup } from './views/setup.js';
import { renderPlanning, resetPlanningWeek, resetTodayScroll } from './views/planning.js';
import { renderShopping } from './views/shopping.js';
import { renderCatalogue } from './views/catalogue.js';
import { renderSettings } from './views/settings.js';

// Toutes les pages sont accessibles sur tous les écrans ; le téléphone a
// sa propre présentation du planning et de la liste de courses.
const ROUTES = {
  planning: { label: 'Planning', render: renderPlanning },
  courses: { label: 'Courses', render: renderShopping },
  catalogue: { label: 'Catalogue', render: renderCatalogue },
  // Pas d'onglet : on y accède par la roue dentée du header.
  reglages: { label: 'Réglages', render: renderSettings, tab: false },
};

let listening = false;
let renderQueued = false;

/* ---------- Démarrage ---------- */

async function boot() {
  // Lien de connexion (#token=…&gist=…) : lu et retiré de l'adresse avant
  // tout le reste, pour que les identifiants ne restent pas affichés.
  const link = Creds.readLinkCredentials();
  initTheme();
  document.getElementById('version').textContent = VERSION;
  announceReload();
  if (link && !link.ok) return showSetup(1, { message: link.message, onDone: startApp });
  if (!Creds.getToken()) return showSetup(1, { onDone: startApp });
  if (!Creds.getGistId()) return showSetup(2, { onDone: startApp });
  return startApp();
}

function showLoading(text) {
  document.getElementById('app').innerHTML = `<div class="setup"><p class="muted">${esc(text)}</p></div>`;
}

/** Écran d'erreur bloquant : l'application ne démarre pas, donc n'écrit rien. */
function showFatal(message, { retry = true } = {}) {
  const app = document.getElementById('app');
  app.innerHTML = '';
  const el = html(`<div class="setup"><div class="setup-card">
      <h1 class="brand-title">${logoSvg()} Planning repas</h1>
      <p class="setup-msg">${esc(message)}</p>
      <div class="btn-row">
        ${retry ? '<button class="btn btn-primary" data-retry>Réessayer</button>' : ''}
        <button class="btn" data-gist>Changer de Gist</button>
      </div></div></div>`);
  el.querySelector('[data-retry]')?.addEventListener('click', startApp);
  el.querySelector('[data-gist]').addEventListener('click', () => {
    Creds.clearGistId();
    showSetup(2, { onDone: startApp });
  });
  app.append(el);
}

async function startApp() {
  showLoading('Chargement des données…');
  const gistId = Creds.getGistId();
  let remote;
  try {
    remote = await Gist.loadGist(gistId);
  } catch (err) {
    // 401/403 : identifiants effacés et retour à la configuration.
    // 404 : seul l'identifiant du Gist est effacé (le token reste valable).
    // Erreur réseau : on garde tout, l'utilisateur peut réessayer.
    if (err.kind === 'auth') {
      Creds.clearAll();
      return showSetup(1, { message: 'Token invalide ou expiré : saisis un nouveau token.', onDone: startApp });
    }
    if (err.kind === 'forbidden') {
      Creds.clearAll();
      return showSetup(1, { message: 'Accès refusé par GitHub (scope « gist » manquant ?).', onDone: startApp });
    }
    if (err.kind === 'notfound') {
      Creds.clearGistId();
      return showSetup(2, { message: 'Gist introuvable : vérifie l’identifiant.', onDone: startApp });
    }
    return showFatal('Connexion à GitHub impossible. Tes identifiants sont conservés : réessaie quand le réseau est revenu.');
  }

  let parsed;
  try {
    parsed = parseDocument(remote.raw);
  } catch (err) {
    return showFatal(err.message, { retry: true });
  }

  const doc = parsed.isEmpty ? sampleDocument() : parsed.doc;
  Storage.init({
    doc,
    id: gistId,
    // Gist encore vide : null (révision 0) ; fichier illisible : erreur.
    parse: (raw) => parseDocument(raw).doc,
    conflict: showConflict,
    refreshed: () => toastInfo('Données mises à jour depuis un autre appareil.'),
    // Erreur GitHub (réseau, token…) : on peut réessayer. Fichier distant
    // illisible : la sauvegarde est bloquée pour ne pas l'écraser.
    error: (err) => toastError(err.kind
      ? `Sauvegarde impossible (${err.message}) Clique sur « ⚠ Erreur sync » pour réessayer.`
      : `Sauvegarde bloquée : ${err.message}`),
  });
  if (parsed.isEmpty) {
    Storage.touch();
    toastInfo('Gist vide : des données d’exemple ont été ajoutées. Tu peux importer tes données depuis les Réglages.');
  }
  purgeOld();
  mountShell();
}

/** Supprime les jours (et les imports) antérieurs à la plus ancienne semaine consultable. */
function purgeOld() {
  const minKey = oldestKeptKey(Storage.get('settings'));
  const purged = purgeBefore(minKey);
  if (purged) console.info(`${purged} jour(s) ancien(s) purgé(s) du planning.`);
  purgeImports(minKey);
}

/**
 * L'heure fait changer l'écran (créneau dépassé, nouveau jour, nouvelle
 * semaine) : on le redessine. Nouvelle semaine : retour sur la semaine
 * courante et purge des jours devenus trop anciens.
 */
function onClockChange(before, after) {
  const [weekBefore, dayBefore] = before.split('|');
  const [weekAfter, dayAfter] = after.split('|');
  if (weekAfter !== weekBefore) {
    resetPlanningWeek();
    purgeOld();
  }
  if (dayAfter !== dayBefore) resetTodayScroll();
  // Seuls le planning et la liste de courses (semaines à importer) dépendent
  // de l'heure ; les autres écrans (formulaires des réglages…) sont laissés
  // tels quels et seront à jour au prochain affichage.
  if (['planning', 'courses'].includes(currentRoute().name)) scheduleRender();
}

/** Un autre appareil a modifié le Gist : on demande au lieu d'écraser. */
function showConflict(remote) {
  const p = document.createElement('div');
  p.innerHTML = `<p>Les données ont été modifiées depuis un autre appareil depuis leur chargement ici.</p>
    <p><strong>Recharger</strong> récupère la version distante (les dernières modifications faites ici sont perdues).
    <strong>Écraser</strong> enregistre la version de cet appareil à la place.</p>`;
  let choice = null;
  openModal({
    title: 'Conflit de synchronisation',
    body: p,
    actions: [
      { label: 'Écraser avec mes données', kind: 'danger', onClick: () => { choice = 'overwrite'; } },
      { label: 'Recharger', kind: 'primary', onClick: () => { choice = 'reload'; } },
    ],
    onClose: () => {
      if (!choice) return showConflict(remote); // le choix est obligatoire
      try {
        Storage.resolveConflict(choice, remote);
      } catch (err) {
        toastError(err.message);
      }
      return undefined;
    },
  });
}

/* ---------- Structure et routage ---------- */

function mountShell() {
  const app = document.getElementById('app');
  app.innerHTML = '';
  app.append(html(`<div class="shell">
    <header class="app-header">
      <div class="brand">
        <button class="brand-reload" type="button" title="Recharger l’application (dernière version)"
          aria-label="Recharger l’application">${logoSvg()}</button>
        <a class="brand-name" href="#/planning">Planning repas</a>
      </div>
      <nav class="main-nav">
        ${Object.entries(ROUTES).filter(([, r]) => r.tab !== false).map(([k, r]) =>
          `<a href="#/${k}" data-route="${k}">${r.label}</a>`).join('')}
      </nav>
      <div class="header-right">
        <span id="sync" class="sync" aria-live="polite"></span>
        <a class="icon-btn settings-btn" href="#/reglages" data-route="reglages"
          title="Réglages" aria-label="Réglages">${icon('gear')}</a>
      </div>
    </header>
    <main id="view"></main>
  </div>`));
  mountSyncIndicator(() => Storage.flush());
  // Bol du logo : rechargement complet, utile surtout dans l'application
  // installée sur téléphone (pas de bouton « actualiser »).
  $('.brand-reload').addEventListener('click', (e) => {
    e.currentTarget.classList.add('busy');
    hardReload().finally(() => $('.brand-reload')?.classList.remove('busy'));
  });
  if (!listening) {
    Storage.onChange(scheduleRender);
    watchClock(() => clockKey(Storage.get('settings')), onClockChange);
    listening = true;
  }
  renderRoute();
}

function currentRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  return { name: ROUTES[parts[0]] ? parts[0] : 'planning', sub: parts[1] || '' };
}

function renderRoute() {
  const view = document.getElementById('view');
  if (!view) return;
  const { name, sub } = currentRoute();
  for (const a of document.querySelectorAll('.app-header [data-route]')) {
    a.classList.toggle('active', a.dataset.route === name);
  }
  const route = ROUTES[name];
  route.render(view, sub);
}

/** Regroupe les rendus déclenchés par plusieurs écritures successives. */
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderRoute();
  });
}

window.addEventListener('hashchange', async () => {
  // Lien de connexion ouvert dans un onglet déjà sur le site : seule l'ancre
  // change, la page ne se recharge pas d'elle-même. Les identifiants sont
  // lus (et l'adresse nettoyée), puis l'application redémarre avec eux.
  if (/(^|[#/&])token=/.test(location.hash)) {
    if (Storage.hasPending()) await Storage.flush();
    Creds.readLinkCredentials();
    location.reload();
    return;
  }
  if (document.getElementById('view')) {
    renderRoute();
    window.scrollTo(0, 0);
  }
});
mobileQuery.addEventListener('change', () => document.getElementById('view') && renderRoute());


boot();
