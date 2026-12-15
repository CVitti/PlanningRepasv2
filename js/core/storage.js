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
 * Détection des écritures faites ailleurs : chaque sauvegarde inscrit dans
 * les données un numéro de révision (« rev ») et l'identifiant de la page
 * qui écrit (« writer »). Avant d'écrire, on relit le Gist :
 *  - révision distante plus grande (ou égale mais écrite par une autre
 *    page) : un autre appareil a écrit, on prévient au lieu d'écraser ;
 *  - révision distante plus petite : GitHub sert encore une ancienne copie
 *    juste après notre propre sauvegarde (lecture en retard). Ce n'est pas
 *    un conflit, on écrit normalement.
 * On ne compare plus la date de modification du Gist : elle aussi pouvait
 * être relue en retard et provoquait de faux conflits.
 *
 * Autres sécurités :
 *  - une sauvegarde en attente est envoyée quand la page passe en arrière-plan
 *    ou se ferme ;
 *  - au retour sur la page, si rien n'est en attente, on relit le Gist et on
 *    ne garde la version distante que si elle est plus récente (jamais de
 *    retour en arrière sur une copie en retard).
 */

import * as Gist from './gist.js';
import { newId } from './ids.js';
import { setSync } from './sync-indicator.js';

const SAVE_DELAY = 1200;
/** Identifiant de cette page : distingue deux onglets ou deux appareils. */
const WRITER = newId();

let data = null;
let gistId = null;
let known = { rev: 0, writer: null }; // dernière révision lue ou écrite
let parseRemote = null; // (raw) => doc, fourni par l'appelant (validation)
let onConflict = null;  // (remote) => void, affiche le choix à l'utilisateur
let onRemoteRefresh = null;
let onError = null;

let timer = null;
let dirty = false;
let saving = false;
let blocked = false; // conflit en cours : aucune écriture tant qu'il n'est pas résolu
let failed = false;  // dernière sauvegarde en erreur : on attend une nouvelle action
const listeners = new Set();

const revOf = (doc) => ({ rev: Number.isInteger(doc?.rev) ? doc.rev : 0, writer: doc?.writer ?? null });

/** Vrai si la version distante a été écrite ailleurs depuis notre dernière lecture/écriture. */
function writtenElsewhere(remote) {
  return remote.rev > known.rev || (remote.rev === known.rev && remote.writer !== known.writer);
}

function notify(key) {
  for (const fn of listeners) fn(key);
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY);
}

/** Lit et valide le Gist distant. Lève une erreur si le fichier est illisible. */
async function readRemote() {
  const { raw } = await Gist.loadGist(gistId);
  const doc = parseRemote(raw);
  return { doc, ...revOf(doc) };
}

/** Prépare le contenu à envoyer avec la révision suivante. */
function stamp() {
  data.rev = known.rev + 1;
  data.writer = WRITER;
  return JSON.stringify(data);
}

async function save() {
  clearTimeout(timer);
  timer = null;
  if (!dirty || saving || blocked) return;
  saving = true;
  failed = false;
  setSync('saving');
  try {
    // Un fichier distant illisible lève une erreur : on n'écrit pas par-dessus.
    const remote = await readRemote();
    if (writtenElsewhere(remote)) {
      blocked = true;
      saving = false;
      setSync('error');
      onConflict?.(remote);
      return;
    }
    const content = stamp();
    dirty = false;
    await Gist.saveGist(gistId, content);
    known = revOf(data);
    setSync('ok');
  } catch (e) {
    dirty = true;
    failed = true;
    setSync('error');
    console.error('Sauvegarde impossible', e);
    onError?.(e);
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
  Gist.saveGist(gistId, stamp(), { keepalive: true }).catch(() => {});
  dirty = false;
}

export const Storage = {
  /**
   * @param {object} o
   * @param {object} o.doc        Données validées.
   * @param {string} o.id         Identifiant du Gist.
   * @param {Function} o.parse    Validation d'un contenu distant (lève une erreur si illisible).
   * @param {Function} o.conflict Appelée avec la version distante en cas de conflit.
   * @param {Function} o.refreshed Appelée après un rechargement depuis le Gist.
   * @param {Function} o.error    Appelée quand une sauvegarde échoue.
   */
  init({ doc, id, parse, conflict, refreshed, error }) {
    data = doc;
    known = revOf(doc);
    gistId = id;
    parseRemote = parse;
    onConflict = conflict;
    onRemoteRefresh = refreshed;
    onError = error;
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
    known = { rev: remote.rev, writer: remote.writer };
    if (choice === 'reload') {
      data = remote.doc;
      dirty = false;
      setSync('ok');
      notify('*');
    } else {
      dirty = true;
      save();
    }
  },

  /** Relit le Gist si rien n'est en attente, et ne garde que plus récent. */
  async refreshFromRemote() {
    if (!gistId || dirty || saving || blocked) return;
    try {
      const remote = await readRemote();
      if (!writtenElsewhere(remote) || dirty || saving) return;
      data = remote.doc;
      known = { rev: remote.rev, writer: remote.writer };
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
