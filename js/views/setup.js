/*
 * setup.js — Configuration initiale en 3 étapes.
 *
 *  1. Saisie du token GitHub (scope « gist »), vérifié auprès de l'API.
 *  2. Avatar et nom, puis création d'un Gist privé ou saisie d'un
 *     identifiant existant (qui lance directement l'application).
 *  3. Affichage de l'identifiant créé avec un bouton Copier.
 */

import { logoSvg } from '../core/logo.js';
import { esc, html, $ } from '../core/dom.js';
import * as Creds from '../core/credentials.js';
import * as Gist from '../core/gist.js';
import { toastSuccess, toastError } from '../core/toast.js';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Planning%20repas';

let onFinished = null;

/**
 * Affiche l'étape demandée.
 * @param {number} step 1, 2 ou 3
 * @param {object} o { message, gistId, onDone }
 */
export function showSetup(step, { message = '', gistId = '', onDone } = {}) {
  if (onDone) onFinished = onDone;
  const app = document.getElementById('app');
  app.innerHTML = '';
  const wrap = html('<div class="setup"><div class="setup-card"></div></div>');
  app.append(wrap);
  const card = $('.setup-card', wrap);
  const steps = `<ol class="setup-steps">${[1, 2, 3].map((n) =>
    `<li class="${n === step ? 'active' : n < step ? 'done' : ''}">${n}</li>`).join('')}</ol>`;
  card.innerHTML = `<h1 class="brand-title">${logoSvg()} Planning repas</h1>${steps}
    ${message ? `<p class="setup-msg">${esc(message)}</p>` : ''}<div class="setup-step"></div>`;
  const body = $('.setup-step', card);
  if (step === 1) stepToken(body);
  else if (step === 2) stepGist(body);
  else stepCreated(body, gistId);
}

function stepToken(body) {
  body.innerHTML = `
    <h2>Connexion à GitHub</h2>
    <p>Tes données sont enregistrées dans un Gist privé de ton compte GitHub.
       Il faut un token avec <strong>uniquement</strong> le scope « gist ».</p>
    <p><a href="${TOKEN_URL}" target="_blank" rel="noopener">Créer un token sur GitHub ↗</a></p>
    <form class="form">
      <label>Token GitHub
        <span class="input-row">
          <input name="token" type="password" autocomplete="off" spellcheck="false" placeholder="ghp_…" required>
          <button type="button" class="btn btn-ghost" data-toggle>Afficher</button>
        </span>
      </label>
      <button class="btn btn-primary" type="submit">Valider</button>
    </form>`;
  const input = $('input', body);
  $('[data-toggle]', body).addEventListener('click', (e) => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'Masquer' : 'Afficher';
  });
  $('form', body).addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = input.value.trim();
    const btn = $('button[type=submit]', body);
    btn.disabled = true;
    btn.textContent = 'Vérification…';
    try {
      await Gist.getUser(token);
      Creds.setToken(token);
      showSetup(2);
    } catch (err) {
      const msg = err.kind === 'auth' ? 'Token invalide ou expiré.'
        : err.kind === 'scope' ? err.message
          : err.kind === 'network' ? 'Connexion impossible. Vérifie ta connexion internet.'
            : `Vérification impossible (${err.message}).`;
      toastError(msg);
      btn.disabled = false;
      btn.textContent = 'Valider';
    }
  });
}

async function stepGist(body) {
  body.innerHTML = '<p class="muted">Chargement du compte…</p>';
  let user;
  try {
    user = await Gist.getUser();
  } catch (err) {
    if (err.kind === 'auth' || err.kind === 'scope') {
      Creds.clearAll();
      showSetup(1, { message: 'Le token enregistré n’est plus valide. Saisis-en un nouveau.' });
    } else {
      body.innerHTML = `<p class="setup-msg">Connexion à GitHub impossible.</p>
        <button class="btn btn-primary" type="button">Réessayer</button>`;
      $('button', body).addEventListener('click', () => showSetup(2));
    }
    return;
  }
  body.innerHTML = `
    <div class="setup-user">
      <img src="${esc(user.avatar_url)}" alt="" width="56" height="56">
      <div><strong>${esc(user.name || user.login)}</strong><br><span class="muted">@${esc(user.login)}</span></div>
    </div>
    <h2>Gist de données</h2>
    <button class="btn btn-primary btn-block" type="button" data-create>Créer un Gist privé</button>
    <p class="setup-or">ou</p>
    <form class="form">
      <label>Identifiant d’un Gist existant (ou son adresse)
        <input name="gist" autocomplete="off" spellcheck="false" required>
      </label>
      <button class="btn" type="submit">Utiliser ce Gist</button>
    </form>
    <p class="setup-foot"><button type="button" class="link-btn" data-logout>Changer de token</button></p>`;

  $('[data-create]', body).addEventListener('click', async (e) => {
    e.target.disabled = true;
    e.target.textContent = 'Création…';
    try {
      const id = await Gist.createGist();
      Creds.setGistId(id);
      showSetup(3, { gistId: id });
    } catch (err) {
      toastError(`Création du Gist impossible (${err.message}).`);
      e.target.disabled = false;
      e.target.textContent = 'Créer un Gist privé';
    }
  });

  $('form', body).addEventListener('submit', (e) => {
    e.preventDefault();
    const id = Creds.normalizeGistId(e.target.gist.value);
    if (!id) {
      Creds.clearGistId();
      toastError('Identifiant de Gist invalide.');
      return;
    }
    Creds.setGistId(id);
    onFinished?.(); // lance directement l'application
  });

  $('[data-logout]', body).addEventListener('click', () => {
    Creds.clearAll();
    showSetup(1);
  });
}

function stepCreated(body, gistId) {
  body.innerHTML = `
    <h2>Gist créé ✓</h2>
    <p>Note cet identifiant : il te servira à connecter tes autres appareils
       (avec un token, qui peut être le même).</p>
    <div class="input-row">
      <input readonly value="${esc(gistId)}" class="mono">
      <button class="btn" type="button" data-copy>Copier</button>
    </div>
    <button class="btn btn-primary btn-block" type="button" data-go>Ouvrir l’application</button>`;
  $('[data-copy]', body).addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(gistId);
      toastSuccess('Identifiant copié.');
    } catch {
      $('input', body).select();
      toastError('Copie automatique impossible : l’identifiant est sélectionné, copie-le à la main.');
    }
  });
  $('[data-go]', body).addEventListener('click', () => onFinished?.());
}
