/*
 * shopping.js — Liste de courses : import d'une semaine, ajout manuel,
 * favoris, articles groupés par magasin puis par catégorie.
 *
 * Sur mobile, la liste se consulte et se coche ; la modification sur place
 * (quantité, unité, catégorie, magasin) est réservée à l'ordinateur.
 */

import { esc, html, $, $$, isMobile, parseNum, fmtQty, fmtNum, sameName } from '../core/dom.js';
import { confirmDialog } from '../core/modal.js';
import { newId } from '../core/ids.js';
import { toastSuccess, toastError, toastInfo } from '../core/toast.js';
import { Storage } from '../core/storage.js';
import { availableWeeks, isPassed, weekDates } from '../model/week.js';
import { whenLabel } from '../core/dates.js';
import * as S from '../model/shopping.js';
import { defaultCategoryId, findById, mapById, sorted, upsert, remove } from '../model/catalog.js';
import { unitOptions, categoryOptions, storeOptions, storeVars } from './widgets.js';
import { openSimpleForm } from './simple-form.js';
import { actBtn, icon } from './icons.js';

let selectedWeekOffset = null;

const rerender = () => renderShopping(document.getElementById('view'));

export function renderShopping(root) {
  const items = Storage.get('shopping');
  const mobile = isMobile();
  const checkedCount = items.filter((i) => i.checked).length;
  const el = html(`<div class="shopping ${mobile ? 'is-mobile' : ''}">
      <section class="shop-side">
        ${mobile ? '' : importCard()}
        ${mobile ? '' : addCard()}
        ${favoritesCard()}
      </section>
      <section class="shop-list">
        <div class="shop-list-head">
          <h2>Liste de courses <small class="muted">${items.length - checkedCount} à acheter · ${checkedCount} coché(s)</small></h2>
          ${items.length ? `<div class="btn-row">
            <label class="check"><input type="checkbox" data-check-all ${checkedCount === items.length ? 'checked' : ''}> Tout cocher</label>
            <button class="btn btn-small ${checkedCount ? 'btn-tinted act-delete' : 'btn-ghost'}" data-act="delete-checked" ${checkedCount ? '' : 'disabled'}>${checkedCount ? icon('trash') : ''} Supprimer les cochés</button>
          </div>` : ''}
        </div>
        ${items.length ? S.groupItems(items).map((g) => storeGroup(g, mobile)).join('')
          : '<div class="empty-state"><p>La liste est vide.</p><p class="muted">Importe une semaine du planning ou ajoute des articles.</p></div>'}
      </section>
    </div>`);
  // État intermédiaire des cases de groupe (impossible à exprimer en HTML).
  for (const cb of $$('[data-check-group]', el)) {
    const boxes = $$(`[data-group="${cb.dataset.checkGroup}"] [data-check]`, el);
    const n = boxes.filter((b) => b.checked).length;
    cb.checked = n === boxes.length;
    cb.indeterminate = n > 0 && n < boxes.length;
  }
  bind(el);
  root.replaceChildren(el);
}

/* ---------- Blocs latéraux ---------- */

function importCard() {
  // Seules la semaine courante et les suivantes sont proposées à l'import.
  const offsets = importOffsets();
  // Par défaut : la semaine qui suit la semaine courante.
  if (!offsets.includes(selectedWeekOffset)) selectedWeekOffset = offsets.includes(1) ? 1 : 0;
  const w = availableWeeks(Storage.get('settings')).find((x) => x.offset === selectedWeekOffset);
  const o = selectedWeekOffset;
  const tag = o === 0 ? 'Semaine courante' : o === 1 ? 'Semaine suivante' : `Dans ${o} semaines`;
  const canPrev = offsets.includes(o - 1);
  const canNext = offsets.includes(o + 1);
  // Repères sous le titre : import déjà fait, repas passés ignorés.
  const notes = [];
  const done = w && S.importedAt(w.week);
  if (done) notes.push(`Déjà importée le ${esc(whenLabel(done))}.`);
  if (o === 0) notes.push('Les repas déjà passés ne sont pas importés.');
  // Une seule semaine affichée, parcourue avec les flèches : plus compact
  // qu'une carte par semaine. Les flèches sont désactivées aux limites.
  return `<div class="panel">
      <h3>Importer une semaine</h3>
      <div class="import-week" aria-label="Semaine à importer">
        <button class="btn btn-ghost week-step" data-act="import-week" data-step="-1" ${canPrev ? '' : 'disabled'}
          title="Semaine précédente" aria-label="Semaine précédente">${icon('prev')}</button>
        <div class="week-title" aria-live="polite"><span class="week-tag ${o === 0 ? 'current' : ''}">${tag}</span>
          <strong>${w ? esc(weekDates(w.week)) : '—'}</strong></div>
        <button class="btn btn-ghost week-step" data-act="import-week" data-step="1" ${canNext ? '' : 'disabled'}
          title="Semaine suivante" aria-label="Semaine suivante">${icon('next')}</button>
      </div>
      ${notes.length ? `<p class="import-note muted small">${notes.join('<br>')}</p>` : ''}
      <button class="btn btn-primary import-btn" data-act="import">Importer</button>
    </div>`;
}

const importOffsets = () => availableWeeks(Storage.get('settings')).map((w) => w.offset).filter((o) => o >= 0);

// Import et ajout d'article : ordinateur uniquement (le téléphone sert à
// consulter et cocher la liste).
function addCard() {
  const names = [...new Set([...sorted('ingredients'), ...sorted('favorites')].map((x) => x.name))];
  return `<details class="panel" open>
      <summary><h3>Ajouter un article</h3></summary>
      <form class="form add-item" autocomplete="off" data-add>
        <label>Nom * <input name="name" list="shop-names" required></label>
        <datalist id="shop-names">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="form-row">
          <label>Quantité <input name="qty" inputmode="decimal"></label>
          <label>Unité <select name="unit">${unitOptions('', { allowEmpty: true })}</select></label>
        </div>
        <label>Catégorie <select name="categoryId">${categoryOptions(defaultCategoryId())}</select></label>
        <label>Magasin <select name="storeId">${storeOptions(null)}</select></label>
        <button class="btn btn-primary" type="submit">Ajouter</button>
      </form>
    </details>`;
}

function favoritesCard() {
  const favs = sorted('favorites');
  const stores = mapById('stores');
  return `<div class="panel">
      <div class="panel-head"><h3>Favoris</h3>
        <button class="btn btn-small" data-act="fav-new">＋ Favori</button></div>
      <div class="fav-list">${favs.map((f) => {
        const store = stores.get(f.storeId);
        // Seule l'étoile prend la couleur du magasin.
        return `<span class="fav" data-fav="${esc(f.id)}">
          <button class="fav-add" data-act="fav-add" title="Ajouter à la liste${store ? ` (${esc(store.name)})` : ''}"><span class="fav-star" ${store ? `style="color:${esc(store.color)}"` : ''}>★</span> ${esc(f.name)}
            ${f.qty != null ? `<small>${esc(fmtQty(f.qty, f.unit))}</small>` : ''}</button>
          ${actBtn('edit', 'Modifier le favori', { act: 'fav-edit', cls: 'act-sm' })}
          ${actBtn('delete', 'Supprimer le favori', { act: 'fav-delete', cls: 'act-sm' })}
        </span>`;
      }).join('') || '<p class="muted small">Aucun favori : ajoute tes achats réguliers pour les retrouver en un clic.</p>'}</div>
    </div>`;
}

/* ---------- Liste groupée ---------- */

function storeGroup({ store, categories }, mobile) {
  const sid = store?.id || 'none';
  return `<div class="store-group ${store ? '' : 'no-store'}" ${store ? `style="${storeVars(store)}"` : ''}>
      <h3 class="store-title"><span class="store-dot"></span>${esc(store?.name || 'Sans magasin')}</h3>
      ${categories.map(({ category, items }) => {
        const gid = `${sid}-${category.id}`;
        return `<div class="cat-group" data-group="${esc(gid)}">
          <label class="cat-title check"><input type="checkbox" data-check-group="${esc(gid)}"> ${esc(category.name)}</label>
          ${items.map((it) => itemRow(it, mobile)).join('')}
        </div>`;
      }).join('')}
    </div>`;
}

function itemRow(it, mobile) {
  const head = `<input type="checkbox" data-check ${it.checked ? 'checked' : ''} aria-label="Cocher ${esc(it.name)}">
      <span class="item-name">${esc(it.name)}</span>`;
  if (mobile) {
    return `<label class="item ${it.checked ? 'checked' : ''}" data-id="${esc(it.id)}">${head}
        <span class="item-qty-text">${it.qty == null && it.unit ? 'quantité à définir' : esc(fmtQty(it.qty, it.unit))}</span></label>`;
  }
  return `<div class="item ${it.checked ? 'checked' : ''}" data-id="${esc(it.id)}">${head}
      <input class="item-qty" data-field="qty" inputmode="decimal" value="${it.qty == null ? '' : esc(fmtNum(it.qty, 3))}" placeholder="?" title="${it.qty == null ? 'Quantité à définir' : 'Quantité'}" aria-label="Quantité">
      <select data-field="unit" aria-label="Unité">${unitOptions(it.unit, { allowEmpty: true })}</select>
      <select data-field="categoryId" aria-label="Catégorie">${categoryOptions(it.categoryId)}</select>
      <select data-field="storeId" aria-label="Magasin">${storeOptions(it.storeId)}</select>
      ${actBtn('fav', 'Enregistrer comme favori', { act: 'to-fav' })}
      ${actBtn('delete', 'Supprimer', { act: 'delete' })}
    </div>`;
}

/* ---------- Favoris : formulaire ---------- */

function favoriteForm(fav, preset = null) {
  const v = fav || preset || {};
  openSimpleForm({
    title: fav ? 'Modifier le favori' : 'Nouveau favori',
    fields: [
      { name: 'name', label: 'Nom', value: v.name, required: true },
      { name: 'qty', label: 'Quantité', type: 'number', value: v.qty == null ? '' : fmtNum(v.qty, 3) },
      { name: 'unit', label: 'Unité', type: 'select', options: unitOptions(v.unit || '', { allowEmpty: true }) },
      { name: 'categoryId', label: 'Catégorie', type: 'select', options: categoryOptions(v.categoryId || defaultCategoryId()) },
      { name: 'storeId', label: 'Magasin (facultatif)', type: 'select', options: storeOptions(v.storeId) },
    ],
    onSubmit: ({ name, qty, unit, categoryId, storeId }) => {
      name = name.trim();
      if (!name) return 'Le nom est obligatoire.';
      const q = parseNum(qty);
      if (Number.isNaN(q) || q < 0) return 'Quantité invalide.';
      if (Storage.get('favorites').some((f) => f.id !== fav?.id && sameName(f.name, name) && f.unit === unit)) {
        return 'Ce favori existe déjà.';
      }
      upsert('favorites', { id: fav?.id || newId(), name, qty: q, unit, categoryId, storeId: storeId || null });
      toastSuccess(fav ? 'Favori modifié.' : 'Favori créé.');
      return null;
    },
  });
}

/* ---------- Événements ---------- */

function bind(el) {
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-check]')) { S.setChecked([t.closest('[data-id]').dataset.id], t.checked); return; }
    if (t.matches('[data-check-group]')) {
      const ids = $$(`[data-group="${t.dataset.checkGroup}"] [data-id]`, el).map((r) => r.dataset.id);
      S.setChecked(ids, t.checked);
      return;
    }
    if (t.matches('[data-check-all]')) {
      S.setChecked(Storage.get('shopping').map((i) => i.id), t.checked);
      return;
    }
    if (t.matches('[data-field]')) {
      const id = t.closest('[data-id]').dataset.id;
      const field = t.dataset.field;
      if (field === 'qty') {
        const q = parseNum(t.value);
        if (Number.isNaN(q) || q < 0) { toastError('Quantité invalide.'); rerender(); return; }
        S.updateItem(id, { qty: q });
      } else {
        S.updateItem(id, { [field]: t.value || (field === 'storeId' ? null : '') });
      }
    }
    // Nom saisi dans l'ajout : s'il correspond à un ingrédient, on pré-remplit.
    if (t.matches('[data-add] [name=name]')) prefillFromIngredient(t.form);
  });

  el.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-add]')) return;
    e.preventDefault();
    const f = e.target;
    const name = $('[name=name]', f).value.trim();
    if (!name) { toastError('Le nom est obligatoire.'); return; }
    const qty = parseNum($('[name=qty]', f).value);
    if (Number.isNaN(qty) || qty < 0) { toastError('Quantité invalide.'); return; }
    const ing = Storage.get('ingredients').find((i) => sameName(i.name, name));
    const created = S.addItem({
      name,
      qty,
      unit: $('[name=unit]', f).value,
      categoryId: $('[name=categoryId]', f).value,
      storeId: $('[name=storeId]', f).value || null,
      ingredientId: ing && ing.unit === $('[name=unit]', f).value ? ing.id : null,
    });
    toastSuccess(created ? 'Article ajouté.' : 'Quantité ajoutée à l’article existant.');
  });

  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    const id = e.target.closest('[data-id]')?.dataset.id;
    const favId = e.target.closest('[data-fav]')?.dataset.fav;
    switch (act) {
      case 'import-week': {
        const next = selectedWeekOffset + Number(e.target.closest('[data-step]').dataset.step);
        if (importOffsets().includes(next)) { selectedWeekOffset = next; rerender(); }
        break;
      }
      case 'import': {
        const settings = Storage.get('settings');
        const w = availableWeeks(settings).find((x) => x.offset === selectedWeekOffset);
        if (!w) return;
        // Semaine courante : les repas déjà passés ne sont plus à acheter.
        const now = new Date();
        const keep = w.offset === 0 ? (p) => !isPassed(p.key, p.slot, settings.cutoff, now) : undefined;
        // Un second import ajouterait ses quantités une deuxième fois : à
        // confirmer, sauf si la liste n'a aucun ingrédient en commun avec la
        // semaine (vide, ou vidée depuis le premier import).
        const done = S.importedAt(w.week);
        if (done && S.sharesIngredients(w.week, keep) && !await confirmDialog(`Cette semaine a déjà été importée le ${whenLabel(done)}.\n`
          + 'L’importer à nouveau ajoutera ses quantités une seconde fois à la liste.',
        { title: 'Semaine déjà importée', okLabel: 'Importer à nouveau' })) break;
        const { added, merged, skipped } = S.importWeek(w.week, keep);
        const note = skipped ? ` ${skipped} repas déjà passé(s) non importé(s).` : '';
        if (added + merged === 0) toastInfo(skipped ? `Aucun plat à venir dans cette semaine.${note}` : 'Aucun plat placé dans cette semaine.');
        else toastSuccess(`Import terminé : ${added} article(s) ajouté(s), ${merged} complété(s).${note}`);
        break;
      }
      case 'delete': {
        const it = findById('shopping', id);
        if (await confirmDialog(`Supprimer « ${it.name} » de la liste ?`, { okLabel: 'Supprimer', danger: true })) {
          S.removeItems([id]);
        }
        break;
      }
      case 'delete-checked': {
        const ids = Storage.get('shopping').filter((i) => i.checked).map((i) => i.id);
        if (ids.length && await confirmDialog(`Supprimer les ${ids.length} article(s) coché(s) ?`,
          { okLabel: 'Supprimer', danger: true })) {
          S.removeItems(ids);
          toastSuccess('Articles cochés supprimés.');
        }
        break;
      }
      case 'to-fav': favoriteForm(null, findById('shopping', id)); break;
      case 'fav-new': favoriteForm(null); break;
      case 'fav-edit': favoriteForm(findById('favorites', favId)); break;
      case 'fav-add': {
        const fav = findById('favorites', favId);
        S.addFromFavorite(fav);
        toastSuccess(`« ${fav.name} » ajouté à la liste.`);
        break;
      }
      case 'fav-delete': {
        const fav = findById('favorites', favId);
        if (await confirmDialog(`Supprimer le favori « ${fav.name} » ?`, { okLabel: 'Supprimer', danger: true })) {
          remove('favorites', favId);
        }
        break;
      }
      default:
    }
  });
}

function prefillFromIngredient(form) {
  const name = $('[name=name]', form).value;
  const ing = Storage.get('ingredients').find((i) => sameName(i.name, name));
  const fav = Storage.get('favorites').find((f) => sameName(f.name, name));
  const src = ing || fav;
  if (!src) return;
  $('[name=unit]', form).value = src.unit || '';
  if (src.categoryId) $('[name=categoryId]', form).value = src.categoryId;
  $('[name=storeId]', form).value = src.storeId || '';
  if (fav && fav.qty != null && !$('[name=qty]', form).value) $('[name=qty]', form).value = fmtNum(fav.qty, 3);
}
