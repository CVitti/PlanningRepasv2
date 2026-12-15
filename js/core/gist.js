/*
 * gist.js — Accès à l'API GitHub (utilisateur et Gist de données).
 *
 * Toutes les données tiennent dans un seul fichier JSON d'un Gist privé.
 * Les erreurs sont converties en GistError avec un « kind » simple
 * (auth, forbidden, notfound, network, other) pour que l'appelant puisse
 * afficher un message adapté sans connaître les codes HTTP.
 */

import { getToken } from './credentials.js';

const API = 'https://api.github.com';
export const FILE_NAME = 'planning-repas.json';

export class GistError extends Error {
  constructor(kind, status, message) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

const KIND_BY_STATUS = { 401: 'auth', 403: 'forbidden', 404: 'notfound' };

async function request(path, { method = 'GET', body, token = getToken(), keepalive = false } = {}) {
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` };
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      // L'API met les réponses en cache 60 s : sans « no-store », on relirait
      // une ancienne date de modification et on croirait à un conflit.
      cache: 'no-store',
      keepalive,
    });
  } catch {
    throw new GistError('network', 0, 'Connexion à GitHub impossible (réseau).');
  }
  if (!res.ok) {
    const kind = KIND_BY_STATUS[res.status] || 'other';
    throw new GistError(kind, res.status, `GitHub a répondu ${res.status}.`);
  }
  return { data: res.status === 204 ? null : await res.json(), headers: res.headers };
}

/**
 * Vérifie un token et renvoie l'utilisateur. Pour un token « classique »,
 * GitHub liste ses scopes dans un en-tête : on refuse s'il manque « gist ».
 * Les tokens « fine-grained » n'ont pas cet en-tête et sont acceptés.
 */
export async function getUser(token) {
  const { data, headers } = await request('/user', { token });
  const scopes = headers.get('x-oauth-scopes');
  if (scopes !== null && !scopes.split(',').map((s) => s.trim()).includes('gist')) {
    throw new GistError('scope', 200, 'Ce token n’a pas le scope « gist ».');
  }
  return data;
}

/** Crée un Gist privé contenant un fichier de données vide. */
export async function createGist() {
  const { data } = await request('/gists', {
    method: 'POST',
    body: {
      description: 'Planning repas — données',
      public: false,
      files: { [FILE_NAME]: { content: '{}' } },
    },
  });
  return data.id;
}

/**
 * Lit le Gist. Renvoie le contenu brut du fichier de données (null s'il
 * n'existe pas encore) et la date de dernière modification, utilisée pour
 * détecter une écriture depuis un autre appareil.
 */
export async function loadGist(id) {
  const { data } = await request(`/gists/${encodeURIComponent(id)}`);
  const file = data.files?.[FILE_NAME];
  let raw = null;
  if (file) {
    raw = file.content;
    // Au-delà d'1 Mo, l'API tronque le contenu : il faut lire raw_url.
    if (file.truncated) {
      try {
        raw = await (await fetch(file.raw_url, { cache: 'no-store' })).text();
      } catch {
        throw new GistError('network', 0, 'Lecture du fichier de données impossible.');
      }
    }
  }
  return { raw, updatedAt: data.updated_at };
}

/** Écrit le fichier de données. keepalive permet l'envoi pendant la fermeture de la page. */
export async function saveGist(id, content, { keepalive = false } = {}) {
  const { data } = await request(`/gists/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { files: { [FILE_NAME]: { content } } },
    keepalive,
  });
  return { updatedAt: data?.updated_at };
}
