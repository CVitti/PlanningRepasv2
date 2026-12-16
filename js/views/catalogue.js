/*
 * catalogue.js — Catalogue en cinq onglets : Ingrédients, Plats, Catégories,
 * Magasins, Unités. Les listes sont triées selon l'ordre alphabétique
 * français ; les doublons de nom sont refusés (casse ignorée), sauf pour
 * les plats.
 */

import { esc, html, $$ } from '../core/dom.js';
import { newId } from '../core/ids.js';
import { confirmDialog } from '../core/modal.js';
import { toastError, toastSuccess } from '../core/toast.js';
import { UNIT_TYPES, STORE_COLORS } from '../model/defaults.js';
import { kcalPer100, dishKcal, formatValue } from '../model/nutrition.js';
import * as C from '../model/catalog.js';
import { openIngredientForm, openIngredientUsage } from './ingredient-form.js';
import { openDishForm } from './dish-form.js';
import { openDishDetail } from './dish-detail.js';
import { openSimpleForm } from './simple-form.js';
import { SLOT_BADGES, storeVars } from './widgets.js';
import { actBtn } from './icons.js';

const TABS = [
  ['ingredients', 'Ingrédients'], ['plats', 'Plats'], ['categories', 'Catégories'],
  ['magasins', 'Magasins'], ['unites', 'Unités'],
];
const searches = {};

export function renderCatalogue(root, sub) {
  const tab = TABS.some(([k]) => k === sub) ? sub : 'ingredients';
  const el = html(`<div class="catalogue">
      <nav class="tabs">${TABS.map(([k, l]) =>
        `<a href="#/catalogue/${k}" class="tab ${k === tab ? 'active' : ''}">${l}</a>`).join('')}</nav>
      <div class="tab-body"></div>
    </div>`);
  const body = el.querySelector('.tab-body');
  ({ ingredients, plats: dishes, categories, magasins: stores, unites: units })[tab](body, tab);
  root.replaceChildren(el);
}

/**
 * Barre d'outils commune : bouton d'ajout, et recherche (filtrage sans
 * re-rendu) seulement pour les longues listes (ingrédients et plats).
 */
function toolbar(tab, addLabel, { search = false } = {}) {
  return `<div class="cat-toolbar">
      ${search ? `<input type="search" placeholder="Rechercher…" data-search value="${esc(searches[tab] || '')}">` : ''}
      <button class="btn btn-primary" data-act="add">＋ ${esc(addLabel)}</button>
    </div>`;
}

function bindSearch(body, tab) {
  const input = body.querySelector('[data-search]');
  if (!input) return;
  const apply = () => {
    const q = input.value.trim().toLocaleLowerCase('fr');
    searches[tab] = input.value;
    for (const card of $$('[data-name]', body)) {
      card.hidden = !!q && !card.dataset.name.toLocaleLowerCase('fr').includes(q);
    }
    // Colonnes de catégorie : masquées quand aucune de leurs cartes ne correspond.
    for (const group of $$('[data-group]', body)) {
      group.hidden = $$('[data-name]', group).every((c) => c.hidden);
    }
  };
  input.addEventListener('input', apply);
  apply();
}

/** Boutons d'action d'une carte : [type d'action, libellé, compteur facultatif]. */
const cardActions = (acts) => `<span class="card-actions">${acts.map(([kind, title, count = '']) =>
  actBtn(kind, title, { act: kind, count })).join('')}</span>`;

/* ---------- Ingrédients ---------- */

function ingredients(body, tab) {
  const cats = C.mapById('categories');
  const stores = C.mapById('stores');
  const items = C.sorted('ingredients');
  // Une colonne par catégorie (ordre alphabétique), « Sans catégorie » à la fin.
  const groups = C.sorted('categories')
    .map((c) => ({ name: c.name, items: items.filter((i) => i.categoryId === c.id) }));
  const orphans = items.filter((i) => !cats.has(i.categoryId));
  if (orphans.length) groups.push({ name: 'Sans catégorie', items: orphans });
  const card = (i) => {
    const store = stores.get(i.storeId);
    const used = C.dishesUsingIngredient(i.id).length;
    return `<div class="ccard ing-card" data-id="${esc(i.id)}" data-name="${esc(i.name)}">
        <div class="ccard-name" title="${esc(i.name)} (${esc(i.unit)})">${esc(i.name)} <span class="muted">(${esc(i.unit)})</span></div>
        <div class="ccard-meta">${store ? `<span class="store-pill" style="${storeVars(store)}">${esc(store.name)}</span>`
          : '<span class="muted">Aucun magasin</span>'}</div>
        <div class="ccard-kcal">${formatValue('kcal', kcalPer100(i))} kcal</div>
        ${cardActions([
          ['usage', 'Plats utilisant cet ingrédient', used],
          ['copy', 'Créer une copie'], ['edit', 'Modifier'], ['delete', 'Supprimer'],
        ])}
      </div>`;
  };
  body.innerHTML = `${toolbar(tab, 'Ingrédient', { search: true })}
    ${items.length ? `<div class="ing-columns">${groups.filter((g) => g.items.length).map((g) => `
      <section class="ing-col item-group" data-group>
        <h3 class="group-title">${esc(g.name)} <small>${g.items.length}</small></h3>
        ${g.items.map(card).join('')}
      </section>`).join('')}</div>` : '<p class="muted">Aucun ingrédient.</p>'}`;
  bindSearch(body, tab);
  body.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'add') return openIngredientForm(null);
    const ing = C.findById('ingredients', e.target.closest('[data-id]').dataset.id);
    if (act === 'edit') openIngredientForm(ing);
    if (act === 'copy') openIngredientForm(ing, { copy: true });
    if (act === 'usage') openIngredientUsage(ing);
    if (act === 'delete') {
      const used = C.dishesUsingIngredient(ing.id);
      if (used.length) {
        toastError(`Suppression impossible : utilisé dans ${used.length} plat(s) (${used.map((d) => d.name).join(', ')}).`);
        return;
      }
      if (await confirmDialog(`Supprimer l’ingrédient « ${ing.name} » ?`, { okLabel: 'Supprimer', danger: true })) {
        C.remove('ingredients', ing.id);
        toastSuccess('Ingrédient supprimé.');
      }
    }
    return undefined;
  });
}

/* ---------- Plats ---------- */

function dishes(body, tab) {
  const ingById = C.mapById('ingredients');
  const items = C.sorted('dishes');
  // Une colonne par type : petit-déjeuner, puis repas (midi et/ou soir). Un
  // plat proposé aux deux apparaît dans les deux colonnes ; un plat sans
  // créneau est regroupé à part pour rester visible.
  const groups = [
    { name: 'Petit-déjeuner', items: items.filter((d) => d.slots.includes('pdj')) },
    { name: 'Repas', items: items.filter((d) => d.slots.includes('midi') || d.slots.includes('soir')) },
    { name: 'Sans créneau', items: items.filter((d) => !d.slots.length) },
  ].filter((g) => g.items.length);
  const card = (d) => `<div class="ccard" data-id="${esc(d.id)}" data-name="${esc(d.name)}">
        <div class="ccard-name">${esc(d.name)}</div>
        <div class="ccard-meta">${SLOT_BADGES(d.slots)}
          ${d.portions > 1 ? `<span class="badge badge-portions">×${d.portions}</span>` : ''}</div>
        <div class="ccard-kcal">${formatValue('kcal', dishKcal(d, ingById))} kcal / portion · ${d.ingredients.length} ingrédient(s)</div>
        ${cardActions([['view', 'Aperçu'], ['copy', 'Créer une copie'], ['edit', 'Modifier'], ['delete', 'Supprimer']])}
      </div>`;
  // Peu de colonnes : chacune s'élargit en proportion de son nombre de plats
  // (flex-grow) et range ses cartes sur plusieurs rangs.
  body.innerHTML = `${toolbar(tab, 'Plat', { search: true })}
    ${items.length ? `<div class="dish-columns">${groups.map((g) => `
      <section class="item-group" data-group style="flex-grow: ${g.items.length}">
        <h3 class="group-title">${esc(g.name)} <small>${g.items.length}</small></h3>
        <div class="card-grid">${g.items.map(card).join('')}</div>
      </section>`).join('')}</div>` : '<p class="muted">Aucun plat.</p>'}`;
  bindSearch(body, tab);
  body.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'add') return openDishForm(null);
    const dish = C.findById('dishes', e.target.closest('[data-id]').dataset.id);
    if (act === 'view') openDishDetail(dish);
    if (act === 'edit') openDishForm(dish);
    if (act === 'copy') openDishForm(dish, { copy: true });
    if (act === 'delete' && await confirmDialog(`Supprimer le plat « ${dish.name} » ? Il sera aussi retiré du planning.`,
      { okLabel: 'Supprimer', danger: true })) {
      C.deleteDish(dish.id);
      toastSuccess('Plat supprimé.');
    }
    return undefined;
  });
}

/* ---------- Catégories ---------- */

function categories(body, tab) {
  const items = C.categoriesOrdered();
  body.innerHTML = `${toolbar(tab, 'Catégorie')}
    <div class="card-grid compact">${items.map((c) => {
      const isDefault = C.isDefaultCategory(c);
      return `<div class="ccard" data-id="${esc(c.id)}" data-name="${esc(c.name)}">
        <div class="ccard-name">${esc(c.name)}${isDefault ? ' <span class="badge">par défaut</span>' : ''}</div>
        <div class="ccard-meta">${C.categoryUsage(c.id)} utilisation(s)</div>
        ${isDefault ? '' : cardActions([['edit', 'Modifier'], ['delete', 'Supprimer']])}
      </div>`;
    }).join('')}</div>`;
  bindSearch(body, tab);
  const form = (cat) => openSimpleForm({
    title: cat ? 'Modifier la catégorie' : 'Nouvelle catégorie',
    fields: [{ name: 'name', label: 'Nom', value: cat?.name, required: true }],
    onSubmit: ({ name }) => {
      name = name.trim();
      if (!name) return 'Le nom est obligatoire.';
      if (C.isDuplicate('categories', name, cat?.id)) return 'Cette catégorie existe déjà.';
      C.upsert('categories', { ...(cat || { id: newId() }), name });
      toastSuccess(cat ? 'Catégorie modifiée.' : 'Catégorie créée.');
      return null;
    },
  });
  body.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'add') return form(null);
    const cat = C.findById('categories', e.target.closest('[data-id]').dataset.id);
    if (act === 'edit') form(cat);
    if (act === 'delete') {
      const n = C.categoryUsage(cat.id);
      if (n) { toastError(`Suppression impossible : catégorie utilisée ${n} fois.`); return; }
      if (await confirmDialog(`Supprimer la catégorie « ${cat.name} » ?`, { okLabel: 'Supprimer', danger: true })) {
        C.remove('categories', cat.id);
        toastSuccess('Catégorie supprimée.');
      }
    }
    return undefined;
  });
}

/* ---------- Magasins ---------- */

function stores(body, tab) {
  const items = C.sorted('stores');
  body.innerHTML = `${toolbar(tab, 'Magasin')}
    <p class="muted small">La couleur d’un magasin sert à le repérer dans la liste de courses.</p>
    <div class="card-grid compact">${items.map((s) => `<div class="ccard store-card" style="${storeVars(s)}"
        data-id="${esc(s.id)}" data-name="${esc(s.name)}">
        <div class="ccard-name"><span class="store-dot"></span>${esc(s.name)}</div>
        <div class="ccard-meta">${C.storeUsage(s.id)} utilisation(s)</div>
        ${cardActions([['edit', 'Modifier'], ['delete', 'Supprimer']])}
      </div>`).join('') || '<p class="muted">Aucun magasin.</p>'}</div>`;
  bindSearch(body, tab);
  const form = (store) => openSimpleForm({
    title: store ? 'Modifier le magasin' : 'Nouveau magasin',
    fields: [
      { name: 'name', label: 'Nom', value: store?.name, required: true },
      { name: 'color', label: 'Couleur', type: 'color', value: store?.color || STORE_COLORS[items.length % STORE_COLORS.length] },
    ],
    onSubmit: ({ name, color }) => {
      name = name.trim();
      if (!name) return 'Le nom est obligatoire.';
      if (C.isDuplicate('stores', name, store?.id)) return 'Ce magasin existe déjà.';
      C.upsert('stores', { ...(store || { id: newId() }), name, color });
      toastSuccess(store ? 'Magasin modifié.' : 'Magasin créé.');
      return null;
    },
  });
  body.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'add') return form(null);
    const store = C.findById('stores', e.target.closest('[data-id]').dataset.id);
    if (act === 'edit') form(store);
    if (act === 'delete') {
      const n = C.storeUsage(store.id);
      if (n) { toastError(`Suppression impossible : magasin utilisé ${n} fois.`); return; }
      if (await confirmDialog(`Supprimer le magasin « ${store.name} » ?`, { okLabel: 'Supprimer', danger: true })) {
        C.remove('stores', store.id);
        toastSuccess('Magasin supprimé.');
      }
    }
    return undefined;
  });
}

/* ---------- Unités ---------- */

function units(body, tab) {
  const groups = C.unitsByType();
  body.innerHTML = `${toolbar(tab, 'Unité')}
    ${UNIT_TYPES.map((t) => `<h3 class="group-title">${esc(t.label)}</h3>
      <div class="card-grid compact">${groups[t.key].map((u) => `<div class="ccard" data-id="${esc(u.id)}" data-name="${esc(u.name)}">
          <div class="ccard-name">${esc(u.name)}</div>
          <div class="ccard-meta">${C.unitUsage(u.name)} utilisation(s)</div>
          ${cardActions([['edit', 'Modifier'], ['delete', 'Supprimer']])}
        </div>`).join('') || '<p class="muted small">Aucune unité.</p>'}</div>`).join('')}`;
  bindSearch(body, tab);
  const form = (unit) => openSimpleForm({
    title: unit ? 'Modifier l’unité' : 'Nouvelle unité',
    fields: [
      { name: 'name', label: 'Nom', value: unit?.name, required: true },
      { name: 'type', label: 'Type', type: 'select',
        options: UNIT_TYPES.map((t) => `<option value="${t.key}" ${unit?.type === t.key ? 'selected' : ''}>${t.label}</option>`).join('') },
    ],
    onSubmit: ({ name, type }) => {
      name = name.trim();
      if (!name) return 'Le nom est obligatoire.';
      if (C.isDuplicate('units', name, unit?.id)) return 'Cette unité existe déjà.';
      if (unit) C.renameUnit(unit.name, name); // met à jour ingrédients, courses et favoris
      C.upsert('units', { ...(unit || { id: newId() }), name, type });
      toastSuccess(unit ? 'Unité modifiée.' : 'Unité créée.');
      return null;
    },
  });
  body.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'add') return form(null);
    const unit = C.findById('units', e.target.closest('[data-id]').dataset.id);
    if (act === 'edit') form(unit);
    if (act === 'delete') {
      const n = C.unitUsage(unit.name);
      if (n) { toastError(`Suppression impossible : unité utilisée ${n} fois.`); return; }
      if (await confirmDialog(`Supprimer l’unité « ${unit.name} » ?`, { okLabel: 'Supprimer', danger: true })) {
        C.remove('units', unit.id);
        toastSuccess('Unité supprimée.');
      }
    }
    return undefined;
  });
}
