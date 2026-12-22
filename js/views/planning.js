/*
 * planning.js — Écran principal : grille de la semaine et liste des plats.
 *
 * Sur ordinateur : grille (jour, petit-déjeuner, midi, soir) à gauche,
 * liste des plats glissables à droite. Sur mobile : consultation seule,
 * une carte par jour.
 *
 * Glisser-déposer :
 *  - depuis la liste des plats : remplace le contenu du créneau ;
 *  - entre créneaux : déplacement si la cible est vide ou en repas libre,
 *    interversion si elle contient un plat.
 * Un créneau verrouillé (à la main) refuse les dépôts ; un créneau hors
 * fenêtre est grisé, sans contenu, et ignoré par tous les calculs.
 */

import { esc, html, $, isMobile, byName, fmtQty } from '../core/dom.js';
import { addDays, longLabel, shortLabel, toKey } from '../core/dates.js';
import { confirmDialog, openModal } from '../core/modal.js';
import { toastSuccess, toastInfo } from '../core/toast.js';
import { Storage } from '../core/storage.js';
import { SLOTS, SLOT_LABELS, SLOT_SHORT } from '../model/defaults.js';
import { buildWeek, currentWeekStart, isPassed, weekDates, weekLabel } from '../model/week.js';
import { dishKcal } from '../model/nutrition.js';
import { mapById, deleteDish } from '../model/catalog.js';
import * as P from '../model/planning.js';
import { addFreeMeal } from '../model/shopping.js';
import { openDishDetail } from './dish-detail.js';
import { openDishForm } from './dish-form.js';
import { openFreeIngredients } from './free-ingredients.js';
import { SLOT_BADGES } from './widgets.js';
import { actBtn, icon } from './icons.js';

// État d'affichage (non enregistré) : semaine affichée et filtre de la liste.
let weekOffset = 0;
let dishFilter = 'all';
let lastSettingsJson = '';
let scrolledToToday = false;

/** Remet le planning sur la semaine courante (après un changement de réglages). */
export function resetPlanningWeek() {
  weekOffset = 0;
}

/** Nouveau jour : sur mobile, le prochain affichage redéfile jusqu'à aujourd'hui. */
export function resetTodayScroll() {
  scrolledToToday = false;
}

function context() {
  const settings = Storage.get('settings');
  // Si les réglages ont changé, on revient à la semaine courante.
  const json = JSON.stringify(settings);
  if (json !== lastSettingsJson) { weekOffset = 0; lastSettingsJson = json; }
  weekOffset = Math.min(settings.weeksAfter, Math.max(-settings.weeksBefore, weekOffset));
  const now = new Date();
  const week = buildWeek(addDays(currentWeekStart(settings, now), 7 * weekOffset), settings.window);
  const dishById = mapById('dishes');
  const ingById = mapById('ingredients');
  return { settings, now, week, dishById, ingById, stats: P.weekStats(week, dishById) };
}

export function renderPlanning(root) {
  const ctx = context();
  const el = isMobile() ? renderMobile(ctx) : renderDesktop(ctx);
  root.replaceChildren(el);
  if (isMobile() && !scrolledToToday) {
    scrolledToToday = true;
    el.querySelector('.mday.today')?.scrollIntoView({ block: 'start' });
  }
}

const rerender = () => renderPlanning(document.getElementById('view'));

/* ---------- Barre de navigation entre semaines ---------- */

/*
 * Navigation (ordinateur et mobile) : flèches « ‹ » et « › » aux
 * extrémités, toujours présentes (désactivées en bout de plage). Le retour
 * à la semaine courante est une icône juste après « ‹ », et une place vide
 * de même largeur avant « › » garde le titre centré. Sur la semaine
 * courante, l'icône laisse sa place vide : rien ne bouge d'une semaine à
 * l'autre.
 */
function weekNav(ctx) {
  const { settings } = ctx;
  const canPrev = weekOffset > -settings.weeksBefore;
  const canNext = weekOffset < settings.weeksAfter;
  const tag = weekOffset === 0 ? 'Semaine courante' : weekOffset < 0 ? 'Semaine passée' : 'Semaine à venir';
  const spacer = '<span class="week-spacer" aria-hidden="true"></span>';
  return `<div class="week-nav">
      <button class="btn btn-ghost week-step" data-nav="-1" ${canPrev ? '' : 'disabled'} title="Semaine précédente" aria-label="Semaine précédente">${icon('prev')}</button>
      ${weekOffset !== 0 ? todayBtn(ctx.now) : spacer}
      <div class="week-title"><span class="week-tag ${weekOffset === 0 ? 'current' : ''}">${tag}</span>
        <strong title="${esc(weekLabel(ctx.week))}">${esc(weekDates(ctx.week))}</strong></div>
      ${spacer}
      <button class="btn btn-ghost week-step" data-nav="1" ${canNext ? '' : 'disabled'} title="Semaine suivante" aria-label="Semaine suivante">${icon('next')}</button>
    </div>`;
}

/**
 * Retour à la semaine courante : un calendrier portant le
 * numéro du jour, pour faire comprendre que l'appui ramène à aujourd'hui.
 * Le numéro est écrit dans le SVG (et non dans icons.js) car il change
 * chaque jour.
 */
function todayBtn(now) {
  return `<button class="btn today-btn" data-nav="0" title="Revenir à aujourd’hui" aria-label="Revenir à aujourd’hui">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
        stroke-linejoin="round" aria-hidden="true" focusable="false">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>
        <text x="12" y="18.6" text-anchor="middle" font-size="8" font-weight="800" font-family="system-ui, sans-serif"
          fill="currentColor" stroke="none">${now.getDate()}</text></svg></button>`;
}

function handleNav(e) {
  const b = e.target.closest('[data-nav]');
  if (!b) return false;
  const v = Number(b.dataset.nav);
  weekOffset = v === 0 ? 0 : weekOffset + v;
  rerender();
  return true;
}

/**
 * Créneau du prochain repas à venir (« jour|créneau »), seul à recevoir le
 * fond du jour en cours : le premier créneau de la fenêtre, à partir
 * d'aujourd'hui, dont l'heure limite n'est pas encore passée.
 */
function nextSlotId(ctx) {
  // Seule la semaine courante contient le prochain repas : rien à mettre en
  // avant dans les semaines passées ou à venir.
  if (weekOffset !== 0) return null;
  const today = toKey(ctx.now);
  for (const day of ctx.week.days) {
    if (day.key < today) continue;
    for (const slot of SLOTS) {
      if (day.slots[slot] && !isPassed(day.key, slot, ctx.settings.cutoff, ctx.now)) return `${day.key}|${slot}`;
    }
  }
  return null;
}

/* ---------- Ordinateur ---------- */

function renderDesktop(ctx) {
  const { week, now } = ctx;
  const today = toKey(now);
  ctx.nextSlot = nextSlotId(ctx);
  // Boutons de la barre en icônes seules (libellé au survol) : la barre ne
  // bouge pas quand « Tout déverrouiller » apparaît après un verrouillage.
  const el = html(`<div class="planning-page">
      <section class="planning-main">
        <div class="planning-toolbar">
          ${weekNav(ctx)}
          <div class="toolbar-actions">
            ${P.weekHasLocks(week) ? actBtn('unlock', 'Tout déverrouiller', { act: 'unlock-all', cls: 'act-lg' }) : ''}
            ${actBtn('delete', 'Vider la semaine', { act: 'clear-week', cls: 'act-lg' })}
          </div>
        </div>
        <div class="pgrid" role="grid">
          <div class="pgrid-head" role="row">
            <div>Jour</div>${SLOTS.map((s) => `<div>${SLOT_LABELS[s]}</div>`).join('')}
          </div>
          ${week.days.map((day) => `<div class="pgrid-row ${day.key === today ? 'today' : ''}" role="row">
              <div class="pday"><span>${esc(longLabel(day.key).split(' ')[0])}</span>
                <small>${esc(shortLabel(day.key).split(' ')[1])}</small>${dayKcal(ctx, day)}</div>
              ${SLOTS.map((slot) => slotCell(ctx, day, slot)).join('')}
            </div>`).join('')}
        </div>
      </section>
      <aside class="dish-panel">${dishPanel(ctx)}</aside>
    </div>`);
  bindDesktop(el, ctx);
  return el;
}

/**
 * Classes d'une carte de plat placé : alerte de portions manquantes, sinon
 * couleur du plat répété. Jamais de couleur au petit-déjeuner : un même
 * petit-déj sur plusieurs jours s'affiche comme un plat simple.
 */
/**
 * Ingrédients d'un repas libre encore au catalogue. La carte du planning
 * n'affiche que les noms (place comptée) ; le planning mobile, une ligne par
 * créneau, ajoute les quantités (withQty).
 */
function freeIngredientNames(ctx, cell, withQty = false) {
  return P.freeItems(cell).filter((x) => ctx.ingById.has(x.id)).map((x) => {
    const ing = ctx.ingById.get(x.id);
    return withQty && x.qty != null ? `${ing.name} ${fmtQty(x.qty, ing.unit)}` : ing.name;
  });
}

/** Ingrédients en une ligne : « Pain, Jambon » (ou « Pain 1 Unité, Jambon 100 g »). */
function freeIngredientsText(ctx, cell, withQty = false) {
  return freeIngredientNames(ctx, cell, withQty).join(', ');
}

function dishCardStyle(ctx, dishId, slot) {
  if (ctx.stats.warnings.has(dishId)) return 'dish-warn';
  if (slot === 'pdj') return '';
  const c = ctx.stats.colors.get(dishId);
  return c === undefined ? '' : `dup dup-${c}`;
}

/**
 * Total des kcal (par portion) des plats de la journée, créneaux de la
 * fenêtre uniquement. Les repas libres et les plats sans valeur connue ne
 * sont pas comptés : le survol le signale.
 */
function dayKcal(ctx, day) {
  let total = 0;
  let counted = 0;
  let skipped = 0;
  for (const slot of SLOTS) {
    if (!day.slots[slot]) continue;
    const cell = P.getCell(day.key, slot);
    if (!cell) continue;
    const dish = cell.dish ? ctx.dishById.get(cell.dish) : null;
    const kcal = dish ? dishKcal(dish, ctx.ingById) : null;
    if (kcal == null) { skipped++; continue; }
    total += kcal;
    counted++;
  }
  if (!counted) return '';
  const note = skipped ? ` title="${skipped} repas non compté${skipped > 1 ? 's' : ''} (repas libre ou valeurs inconnues)"` : '';
  return `<em class="day-kcal"${note}>${Math.round(total)} kcal${skipped ? ' +' : ''}</em>`;
}

function slotCell(ctx, day, slot) {
  if (!day.slots[slot]) return '<div class="slot slot-off" title="Hors de la fenêtre du planning"></div>';
  const cell = P.getCell(day.key, slot);
  const locked = !!cell?.locked;
  const passed = isPassed(day.key, slot, ctx.settings.cutoff, ctx.now);
  const lockBtn = locked
    ? actBtn('lock', 'Déverrouiller ce créneau', { act: 'lock', cls: 'lock-btn on' })
    : actBtn('unlock', 'Verrouiller ce créneau', { act: 'lock', cls: 'lock-btn' });
  let inner;
  if (cell?.dish) {
    const dish = ctx.dishById.get(cell.dish);
    const kcal = dish ? dishKcal(dish, ctx.ingById) : null;
    inner = `<div class="pcard ${dishCardStyle(ctx, cell.dish, slot)}" ${locked ? '' : 'draggable="true"'} data-drag="cell">
        <span class="pcard-name">${esc(dish?.name || 'Plat supprimé')}</span>
        <span class="pcard-kcal">${kcal == null ? '— kcal' : `${Math.round(kcal)} kcal`}</span>
        <span class="pcard-actions">
          ${actBtn('view', 'Aperçu', { act: 'preview' })}
          ${locked ? '' : actBtn('remove', 'Retirer du créneau', { act: 'remove' })}
        </span>
      </div>`;
  } else if (cell?.free) {
    // Toute la carte ouvre l'édition de la note (les boutons gardent leur action).
    inner = `<div class="pcard free" ${locked ? '' : 'draggable="true"'} data-drag="cell" data-act="edit-note"
        title="Cliquer pour ${cell.note ? 'modifier' : 'ajouter'} une note">
        <span class="free-kicker">Repas libre</span>
        <span class="pcard-name free-text">${esc(cell.note || '')}</span>
        ${freeIngredientsText(ctx, cell) ? `<span class="free-ings">${esc(freeIngredientsText(ctx, cell))}</span>` : ''}
        <span class="pcard-actions">
          ${actBtn('ingredients', 'Ingrédients du repas libre', { act: 'free-ings', count: freeIngredientNames(ctx, cell).length || '' })}
          ${actBtn('shop', 'Ajouter à la liste de courses', { act: 'free-shop' })}
          ${locked ? '' : actBtn('remove', 'Retirer du créneau', { act: 'remove' })}
        </span>
      </div>`;
  } else {
    inner = locked ? '<span class="muted small">Verrouillé</span>'
      : '<button class="btn btn-small btn-free" data-act="free">Libre</button>';
  }
  const next = ctx.nextSlot === `${day.key}|${slot}`;
  return `<div class="slot ${passed ? 'passed' : ''} ${next ? 'next' : ''} ${locked ? 'locked' : ''}" ${next ? 'title="Prochain repas"' : ''} data-key="${day.key}" data-slot="${slot}">
      ${inner}${lockBtn}</div>`;
}

/* ---------- Liste des plats ---------- */

const FILTERS = [['all', 'Tous'], ['pdj', 'Petit-déjeuner'], ['midi', 'Midi'], ['soir', 'Soir']];

function dishPanel(ctx) {
  const dishes = [...Storage.get('dishes')].sort(byName)
    .filter((d) => dishFilter === 'all' || d.slots.includes(dishFilter));
  return `<div class="dish-panel-head">
      <h2>Plats <small class="muted">(${dishes.length})</small></h2>
      <button class="btn btn-primary btn-small" data-act="new-dish">＋ Nouveau</button>
    </div>
    <div class="chips">${FILTERS.map(([k, l]) =>
      `<button class="chip ${dishFilter === k ? 'active' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
    <div class="dish-grid">
      ${dishes.map((d) => {
        const count = ctx.stats.counts.get(d.id) || 0;
        const kcal = dishKcal(d, ctx.ingById);
        return `<div class="dcard ${count ? 'placed' : ''} ${ctx.stats.warnings.has(d.id) ? 'dish-warn' : ''}"
            draggable="true" data-dish="${esc(d.id)}" title="Glisser vers un créneau">
          <div class="dcard-name" title="${esc(d.name)}">${esc(d.name)}</div>
          <div class="dcard-meta">
            <span>${kcal == null ? '— kcal' : `${Math.round(kcal)} kcal`}</span>
            ${d.portions > 1 ? `<span class="badge badge-portions" title="Préparé pour ${d.portions} portions">×${d.portions}</span>` : ''}
            ${count ? `<span class="badge badge-placed" title="Placé ${count} fois cette semaine">${count} placé${count > 1 ? 's' : ''}</span>` : ''}
          </div>
          <div class="dcard-slots">${SLOT_BADGES(d.slots)}</div>
          <span class="dcard-actions">
            ${d.slots.includes('pdj') ? actBtn('fill', 'Placer sur tous les petits-déjeuners de la semaine', { act: 'fill-pdj' }) : ''}
            ${actBtn('view', 'Aperçu', { act: 'view-dish' })}
            ${actBtn('edit', 'Modifier', { act: 'edit-dish' })}
            ${actBtn('delete', 'Supprimer', { act: 'delete-dish' })}
          </span>
        </div>`;
      }).join('') || '<p class="muted">Aucun plat.</p>'}
    </div>`;
}

/**
 * Place un plat sur tous les petits-déjeuners de la semaine affichée.
 * Sont écartés : les créneaux verrouillés, déjà passés ou contenant déjà ce
 * plat. Si certains contiennent un autre repas, on demande s'il faut les
 * remplacer ou ne remplir que les cases vides.
 */
async function fillBreakfasts(ctx, dish) {
  const targets = P.breakfastTargets(ctx.week,
    (s) => !isPassed(s.key, s.slot, ctx.settings.cutoff, ctx.now))
    .filter((t) => t.cell?.dish !== dish.id);
  if (!targets.length) {
    toastInfo('Aucun petit-déjeuner à remplir cette semaine (déjà placé, passé ou verrouillé).');
    return;
  }
  const empty = targets.filter((t) => !P.hasContent(t.cell));
  const taken = targets.length - empty.length;
  let chosen = targets;
  if (taken) {
    const plural = taken > 1;
    const answer = await new Promise((resolve) => {
      let pick = null;
      const p = document.createElement('p');
      p.className = 'confirm-text';
      p.textContent = `${taken} petit${plural ? 's' : ''}-déjeuner${plural ? 's' : ''} de la semaine `
        + `contien${plural ? 'nent' : 't'} déjà un autre repas. Faut-il ${plural ? 'les' : 'le'} remplacer par « ${dish.name} » ?`;
      openModal({
        title: 'Petits-déjeuners de la semaine',
        body: p,
        actions: [
          { label: 'Annuler' },
          ...(empty.length ? [{ label: 'Cases vides seulement', onClick: () => { pick = 'empty'; } }] : []),
          { label: 'Tout remplacer', kind: 'primary', onClick: () => { pick = 'all'; } },
        ],
        onClose: () => resolve(pick),
      });
    });
    if (!answer) return;
    if (answer === 'empty') chosen = empty;
  }
  P.placeDishOn(chosen, dish.id);
  toastSuccess(`« ${dish.name} » placé sur ${chosen.length} petit${chosen.length > 1 ? 's' : ''}-déjeuner${chosen.length > 1 ? 's' : ''}.`);
}

/* ---------- Événements (ordinateur) ---------- */

function bindDesktop(el, ctx) {
  el.addEventListener('click', async (e) => {
    if (handleNav(e)) return;
    const filter = e.target.closest('[data-filter]');
    if (filter) { dishFilter = filter.dataset.filter; rerender(); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const slotEl = e.target.closest('.slot');
    const key = slotEl?.dataset.key;
    const slot = slotEl?.dataset.slot;
    const dishEl = e.target.closest('[data-dish]');
    const dish = dishEl ? ctx.dishById.get(dishEl.dataset.dish) : null;

    switch (act) {
      case 'free': P.setFree(key, slot); break;
      case 'remove': P.clearCell(key, slot); break;
      case 'lock': P.toggleLock(key, slot); break;
      case 'preview': {
        const d = ctx.dishById.get(P.getCell(key, slot)?.dish);
        if (d) openDishDetail(d, { week: ctx.week, key, slot });
        break;
      }
      case 'edit-note': editNote(slotEl.querySelector('.free-text'), key, slot); break;
      case 'free-ings': openFreeIngredients(key, slot); break;
      case 'free-shop': {
        const cell = P.getCell(key, slot);
        const { added, merged } = addFreeMeal(key, slot, cell?.note || '', P.freeItems(cell));
        toastSuccess(added + merged
          ? `Ingrédients du repas libre ajoutés à la liste de courses : ${added} ajouté(s), ${merged} complété(s).`
          : 'Repas libre ajouté à la liste de courses.');
        break;
      }
      case 'clear-week':
        if (await confirmDialog('Vider tous les créneaux non verrouillés de cette semaine ?',
          { okLabel: 'Vider', danger: true })) {
          P.clearWeek(ctx.week);
          toastSuccess('Semaine vidée.');
        }
        break;
      case 'unlock-all': P.unlockWeek(ctx.week); toastInfo('Créneaux déverrouillés.'); break;
      case 'new-dish': openDishForm(null); break;
      case 'fill-pdj': fillBreakfasts(ctx, dish); break;
      case 'view-dish': openDishDetail(dish); break;
      case 'edit-dish': openDishForm(dish); break;
      case 'delete-dish':
        if (await confirmDialog(`Supprimer le plat « ${dish.name} » ? Il sera aussi retiré du planning.`,
          { okLabel: 'Supprimer', danger: true })) {
          deleteDish(dish.id);
          toastSuccess('Plat supprimé.');
        }
        break;
      default:
    }
  });

  // Glisser-déposer : la donnée transportée indique l'origine.
  el.addEventListener('dragstart', (e) => {
    const dcard = e.target.closest?.('[data-dish]');
    const pcard = e.target.closest?.('[data-drag="cell"]');
    if (dcard) {
      e.dataTransfer.setData('text/plain', `dish:${dcard.dataset.dish}`);
      e.dataTransfer.effectAllowed = 'copy';
    } else if (pcard) {
      const s = pcard.closest('.slot');
      e.dataTransfer.setData('text/plain', `cell:${s.dataset.key}:${s.dataset.slot}`);
      e.dataTransfer.effectAllowed = 'move';
    }
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    el.querySelectorAll('.drop-hover').forEach((x) => x.classList.remove('drop-hover'));
  });
  const dropTarget = (e) => e.target.closest?.('.slot:not(.slot-off):not(.locked)');
  el.addEventListener('dragover', (e) => {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    el.querySelectorAll('.drop-hover').forEach((x) => x !== t && x.classList.remove('drop-hover'));
    t.classList.add('drop-hover');
  });
  el.addEventListener('drop', (e) => {
    const t = dropTarget(e);
    if (!t) return;
    e.preventDefault();
    const data = e.dataTransfer.getData('text/plain');
    const to = { key: t.dataset.key, slot: t.dataset.slot };
    if (data.startsWith('dish:')) P.placeDish(to.key, to.slot, data.slice(5));
    else if (data.startsWith('cell:')) {
      const [, key, slot] = data.split(':');
      P.moveCell({ key, slot }, to);
    }
  });
}

/** Édition sur place de la note d'un repas libre. */
function editNote(span, key, slot) {
  // Déjà en cours d'édition (clic dans le champ, qui est dans la carte).
  if (!span) return;
  const cell = P.getCell(key, slot);
  const input = document.createElement('input');
  input.className = 'note-input';
  input.value = cell?.note || '';
  input.placeholder = 'Note (facultative)';
  input.maxLength = 80;
  span.replaceWith(input);
  input.focus();
  let done = false;
  const commit = (save) => {
    if (done) return;
    done = true;
    if (save) {
      const note = input.value.trim();
      const next = { ...cell, free: true };
      if (note) next.note = note; else delete next.note;
      P.setCell(key, slot, next);
    } else rerender();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit(true);
    if (e.key === 'Escape') commit(false);
  });
  input.addEventListener('blur', () => commit(true));
}

/* ---------- Mobile : consultation ---------- */

function renderMobile(ctx) {
  const { week, now } = ctx;
  const today = toKey(now);
  const nextSlot = nextSlotId(ctx);
  const el = html(`<div class="planning-mobile">
      ${weekNav(ctx)}
      ${week.days.map((day) => {
        const slots = SLOTS.filter((s) => day.slots[s]);
        if (!slots.length) return '';
        return `<div class="mday ${day.key === today ? 'today' : ''}">
          <h3>${esc(longLabel(day.key))}${day.key === today ? ' <span class="week-tag current">Aujourd’hui</span>' : ''}</h3>
          ${slots.map((slot) => {
            const cell = P.getCell(day.key, slot);
            const dish = cell?.dish ? ctx.dishById.get(cell.dish) : null;
            const passed = isPassed(day.key, slot, ctx.settings.cutoff, now);
            const text = dish ? esc(dish.name)
              : cell?.free ? `<em>${esc(cell.note || 'Repas libre')}</em>${freeIngredientsText(ctx, cell)
                ? `<small class="mslot-ings">${esc(freeIngredientsText(ctx, cell, true))}</small>` : ''}`
                : '<span class="muted">—</span>';
            const next = nextSlot === `${day.key}|${slot}`;
            return `<div class="mslot ${passed ? 'passed' : ''} ${next ? 'next' : ''} ${dish ? dishCardStyle(ctx, dish.id, slot) : ''}"
                ${dish ? `data-key="${day.key}" data-slot="${slot}"` : ''}>
                <span class="mslot-label">${SLOT_SHORT[slot]}</span><span class="mslot-dish">${text}</span>
                ${dish ? '<span class="mslot-go">›</span>' : ''}</div>`;
          }).join('')}
        </div>`;
      }).join('')}
    </div>`);
  el.addEventListener('click', (e) => {
    if (handleNav(e)) return;
    const s = e.target.closest('.mslot[data-key]');
    if (!s) return;
    const dish = ctx.dishById.get(P.getCell(s.dataset.key, s.dataset.slot)?.dish);
    if (dish) openDishDetail(dish, { week: ctx.week, key: s.dataset.key, slot: s.dataset.slot });
  });
  return el;
}
