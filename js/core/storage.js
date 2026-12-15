/*
 * storage.js — Point d'accès unique aux données de l'application.
 *
 * Les composants lisent et écrivent via Storage.get/set, qui travaillent en
 * mémoire. Chaque écriture programme une sauvegarde dans le Gist 1,2 s plus
 * tard : plusieurs modifications rapprochées ne font qu'un seul envoi.
 *
 * Usage autorisé : Storage.get() renvoie l'objet en mémoire ; on peut le
 * modifier puis appeler Storage.set() avec le même objet pour enregistrer.
 *
 * Sécurités :
 *  - avant d'écrire, on relit la date de modification du Gist : si elle a
 *    changé, un autre appareil a écrit entre-temps ; on prévient au lieu
 *    d'écraser (onConflict) ;
 *  - une sauvegarde en attente est envoyée quand la page passe en arrière-plan
 *    ou se ferme ;
 *  - au retour sur la page, si rien n'est en attente, on relit le Gist pour
 *    récupérer les modifications faites ailleurs.
 */

import * as Gist from './gist.js';
import { setSync } from './sync-indicator.js';

const SAVE_DELAY = 1200;

let data = null;
let gistId = null;
let remoteUpdatedAt = null;
let parseRemote = null; // (raw) => doc, fourni par l'appelant (validation)
let onConflict = null;  // (resolve) => void, affiche le choix à l'utilisateur
let onRemoteRefresh = null;

let timer = null;
let dirty = false;
let saving = false;
let blocked = false; // conflit en cours : aucune écriture tant qu'il n'est pas résolu
let failed = false;  // dernière sauvegarde en erreur : on attend une nouvelle action
const listeners = new Set();

function notify(key) {
  for (const fn of listeners) fn(key);
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY);
}

async function save() {
  clearTimeout(timer);
  timer = null;
  if (!dirty || saving || blocked) return;
  saving = true;
  failed = false;
  setSync('saving');
  try {
    const remote = await Gist.loadGist(gistId);
    if (remote.updatedAt !== remoteUpdatedAt) {
      blocked = true;
      saving = false;
      setSync('error');
      onConflict?.(remote);
      return;
    }
    const content = JSON.stringify(data);
    dirty = false;
    const res = await Gist.saveGist(gistId, content);
    remoteUpdatedAt = res.updatedAt;
    setSync('ok');
  } catch (e) {
    dirty = true;
    failed = true;
    setSync('error');
    console.error('Sauvegarde impossible', e);
  } finally {
    saving = false;
    // Une écriture arrivée pendant l'envoi : on la programme à son tour.
    if (dirty && !failed && !blocked) schedule();
  }
}

/** Envoi de secours à la fermeture : pas de vérification possible, on envoie. */
function sendOnClose() {
  if (!dirty || blocked || !gistId) return;
  clearTimeout(timer);
  Gist.saveGist(gistId, JSON.stringify(data), { keepalive: true }).catch(() => {});
  dirty = false;
}

export const Storage = {
  /**
   * @param {object} o
   * @param {object} o.doc        Données validées.
   * @param {string} o.updatedAt  Date de modification du Gist lue au chargement.
   * @param {string} o.id         Identifiant du Gist.
   * @param {Function} o.parse    Validation d'un contenu distant (lève une erreur si illisible).
   * @param {Function} o.conflict Appelée avec le contenu distant en cas de conflit.
   * @param {Function} o.refreshed Appelée après un rechargement depuis le Gist.
   */
  init({ doc, updatedAt, id, parse, conflict, refreshed }) {
    data = doc;
    remoteUpdatedAt = updatedAt;
    gistId = id;
    parseRemote = parse;
    onConflict = conflict;
    onRemoteRefresh = refreshed;
    dirty = false;
    blocked = false;
  },

  get(key) {
    return data[key];
  },

  set(key, value) {
    data[key] = value;
    dirty = true;
    failed = false;
    schedule();
    notify(key);
  },

  /** Document complet (export, sauvegarde). */
  all() {
    return data;
  },

  /** Remplace toutes les données (import d'un fichier). */
  replaceAll(doc) {
    data = doc;
    dirty = true;
    failed = false;
    schedule();
    notify('*');
  },

  /** Marque les données comme à enregistrer sans les modifier (données d'exemple). */
  touch() {
    dirty = true;
    schedule();
  },

  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  hasPending() {
    return dirty || saving;
  },

  /** Sauvegarde immédiate (bouton réessayer, passage en arrière-plan). */
  flush() {
    failed = false;
    return save();
  },

  /** Résolution d'un conflit : 'reload' garde la version distante, 'overwrite' la nôtre. */
  resolveConflict(choice, remote) {
    blocked = false;
    remoteUpdatedAt = remote.updatedAt;
    if (choice === 'reload') {
      data = parseRemote(remote.raw);
      dirty = false;
      setSync('ok');
      notify('*');
    } else {
      dirty = true;
      save();
    }
  },

  /** Relit le Gist si rien n'est en attente localement. */
  async refreshFromRemote() {
    if (!gistId || dirty || saving || blocked) return;
    try {
      const remote = await Gist.loadGist(gistId);
      if (remote.updatedAt === remoteUpdatedAt || dirty || saving) return;
      data = parseRemote(remote.raw);
      remoteUpdatedAt = remote.updatedAt;
      notify('*');
      onRemoteRefresh?.();
    } catch (e) {
      // Échec silencieux : on garde les données en mémoire, rien n'est perdu.
      console.warn('Rafraîchissement impossible', e);
    }
  },
};

// Envoi des modifications en attente quand on quitte la page ou qu'elle
// passe en arrière-plan (sur mobile, « pagehide » n'est pas toujours émis).
document.addEventListener('visibilitychange', () => {
  if (!data) return;
  if (document.visibilityState === 'hidden') {
    if (dirty && !saving && !blocked) save();
  } else {
    Storage.refreshFromRemote();
  }
});
window.addEventListener('pagehide', sendOnClose);
window.addEventListener('beforeunload', sendOnClose);
