/*
 * dish-form.js — Formulaire de plat (création, modification, copie).
 *
 * Composition par glisser-déposer depuis la liste des ingrédients (un clic
 * fonctionne aussi). Les ingrédients déjà utilisés sont grisés. Quantité par
 * boutons −/+ (pas de 0,5) ou saisie directe. Le tableau nutritionnel et
 * l'aperçu de la préparation sont recalculés en direct.
 *
 * Le formulaire travaille sur une copie (draft) : rien n'est enregistré
 * avant « Enregistrer ».
 */

import { esc, html, $, $$, parseNum, byName, fmtNum } from '../core/dom.js';
import { openModal } from '../core/modal.js';
import { newId } from '../core/ids.js';
import { toastError, toastSuccess } from '../core/toast.js';
import { SLOTS, SLOT_LABELS } from '../model/defaults.js';
import { compositionNutrition } from '../model/nutrition.js';
import { list, mapById, upsert } from '../model/catalog.js';
import { nutritionTable, recipePreview, qtyControl, stepQty } from './widgets.js';
import { actBtn } from './icons.js';

/**
 * @param {object|null} dish  plat à modifier, ou null pour un nouveau
 * @param {object} o { copy: true pour créer une copie }
 */
export function openDishForm(dish = null, { copy = false } = {}) {
  const draft = dish
    ? structuredClone(dish)
    : { id: newId(), name: '', slots: ['midi', 'soir'], portions: 1, ingredients: [], recipe: '' };
  if (copy) {
    draft.id = newId();
    draft.name = `${dish.name} (copie)`;
  }
  const isNew = !dish || copy;
  const ingById = mapById('ingredients');
  let search = '';

  const body = html(`<form class="dish-form" autocomplete="off">
    <section class="df-main">
      <label>Nom <input name="name" value="${esc(draft.name)}" required></label>
      <fieldset class="df-slots"><legend>Créneaux</legend>
        ${SLOTS.map((s) => `<label class="check"><input type="checkbox" name="slot" value="${s}"
          ${draft.slots.includes(s) ? 'checked' : ''}> ${SLOT_LABELS[s]}</label>`).join('')}
      </fieldset>
      <label>Portions minimum par préparation
        <input name="portions" type="number" min="1" step="1" value="${draft.portions}">
        <small class="muted">1 = plat préparé pour un repas ; 2 = plat préparé pour 2 repas (ex. une conserve)…</small>
      </label>
      <div class="df-recipe">
        <div class="df-recipe-head"><span>Préparation (une étape par ligne)</span>
          <button type="button" class="btn btn-small" data-step-btn>+ Étape</button></div>
        <textarea name="recipe" rows="8">${esc(draft.recipe)}</textarea>
        <div class="df-preview"></div>
      </div>
    </section>
    <section class="df-compo">
      <h3>Composition (pour 1 portion)</h3>
      <div class="df-drop" data-drop></div>
      <h3>Valeurs nutritionnelles</h3>
      <div class="df-nutri"></div>
    </section>
    <section class="df-ings">
      <h3>Ingrédients disponibles</h3>
      <input type="search" placeholder="Rechercher…" data-search>
      <div class="df-available"></div>
    </section>
  </form>`);

  const drop = $('[data-drop]', body);
  const available = $('.df-available', body);

  function renderCompo() {
    const rows = draft.ingredients
      .map((x) => ({ ...x, ing: ingById.get(x.id) }))
      .filter((x) => x.ing);
    drop.innerHTML = rows.length
      ? rows.map((x) => `<div class="compo-row" data-id="${esc(x.id)}">
          <span class="compo-name">${esc(x.ing.name)}</span>
          ${qtyControl(x.qty, 'data-qty aria-label="Quantité"')}
          <span class="compo-unit">${esc(x.ing.unit)}</span>
          ${actBtn('remove', 'Retirer de la composition', { attrs: 'data-remove' })}
        </div>`).join('')
      : '<p class="muted drop-hint">Glisse des ingrédients ici (ou clique dessus).</p>';
    renderNutri();
    renderAvailable();
  }

  function renderNutri() {
    const box = $('.df-nutri', body);
    // Sur téléphone, les zones dépliées restent ouvertes après une modification.
    const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.id));
    box.innerHTML = nutritionTable(compositionNutrition(draft.ingredients, ingById));
    for (const d of box.querySelectorAll('details')) if (open.has(d.dataset.id)) d.open = true;
  }

  function renderAvailable() {
    const used = new Set(draft.ingredients.map((x) => x.id));
    const q = search.trim().toLocaleLowerCase('fr');
    available.innerHTML = [...list('ingredients')].sort(byName)
      .filter((i) => !q || i.name.toLocaleLowerCase('fr').includes(q))
      .map((i) => `<div class="ing-chip ${used.has(i.id) ? 'used' : ''}" data-id="${esc(i.id)}"
          draggable="${used.has(i.id) ? 'false' : 'true'}" title="${used.has(i.id) ? 'Déjà dans la composition' : 'Glisser ou cliquer pour ajouter'}">
          ${esc(i.name)}</div>`).join('')
      || '<p class="muted">Aucun ingrédient.</p>';
  }

  function renderPreview() {
    $('.df-preview', body).innerHTML = recipePreview($('[name=recipe]', body).value);
  }

  function addIngredient(id) {
    if (!ingById.has(id) || draft.ingredients.some((x) => x.id === id)) return;
    const unit = ingById.get(id).unit;
    // Quantité de départ : 100 pour les poids/volumes fins, 1 sinon.
    draft.ingredients.push({ id, qty: ['g', 'ml'].includes(unit) ? 100 : 1 });
    renderCompo();
  }

  // Ajout par clic ou glisser-déposer.
  available.addEventListener('click', (e) => {
    const chip = e.target.closest('.ing-chip:not(.used)');
    if (chip) addIngredient(chip.dataset.id);
  });
  available.addEventListener('dragstart', (e) => {
    const chip = e.target.closest('.ing-chip');
    if (chip) e.dataTransfer.setData('text/plain', `ing:${chip.dataset.id}`);
  });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drop-hover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('drop-hover'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('drop-hover');
    const data = e.dataTransfer.getData('text/plain');
    if (data.startsWith('ing:')) addIngredient(data.slice(4));
  });

  // Quantités et retrait.
  drop.addEventListener('click', (e) => {
    const row = e.target.closest('.compo-row');
    if (!row) return;
    const item = draft.ingredients.find((x) => x.id === row.dataset.id);
    if (e.target.closest('[data-remove]')) {
      draft.ingredients = draft.ingredients.filter((x) => x !== item);
      renderCompo();
    } else if (e.target.closest('[data-step]')) {
      item.qty = stepQty(item.qty, Number(e.target.closest('[data-step]').dataset.step));
      $('[data-qty]', row).value = fmtNum(item.qty, 3);
      renderNutri();
    }
  });
  drop.addEventListener('input', (e) => {
    if (!e.target.matches('[data-qty]')) return;
    const item = draft.ingredients.find((x) => x.id === e.target.closest('.compo-row').dataset.id);
    const v = parseNum(e.target.value);
    item.qty = v; // validé à l'enregistrement
    e.target.classList.toggle('invalid', !(v > 0));
    renderNutri();
  });

  $('[data-search]', body).addEventListener('input', (e) => { search = e.target.value; renderAvailable(); });
  $('[name=recipe]', body).addEventListener('input', renderPreview);
  let recipeTouched = false;
  $('[name=recipe]', body).addEventListener('focus', () => { recipeTouched = true; });

  // Bouton « Étape » : insère « Étape » + espace au curseur, en début de ligne.
  $('[data-step-btn]', body).addEventListener('click', () => {
    const ta = $('[name=recipe]', body);
    // Sans clic préalable dans le champ, on ajoute l'étape à la fin du texte.
    const pos = recipeTouched ? ta.selectionStart : ta.value.length;
    if (!recipeTouched) ta.setSelectionRange(pos, pos);
    const atLineStart = pos === 0 || ta.value[pos - 1] === '\n';
    const insert = `${atLineStart ? '' : '\n'}Étape `;
    ta.setRangeText(insert, pos, Math.max(pos, ta.selectionEnd), 'end');
    ta.focus();
    renderPreview();
  });

  renderCompo();
  renderPreview();

  const save = () => {
    const form = body;
    draft.name = $('[name=name]', form).value.trim();
    draft.slots = $$('[name=slot]:checked', form).map((c) => c.value);
    draft.portions = Math.max(1, Math.round(Number($('[name=portions]', form).value) || 1));
    draft.recipe = $('[name=recipe]', form).value.replace(/\s+$/, '');
    if (!draft.name) { toastError('Le nom est obligatoire.'); return false; }
    if (!draft.slots.length) { toastError('Choisis au moins un créneau.'); return false; }
    if (draft.ingredients.some((x) => !(x.qty > 0))) { toastError('Une quantité est invalide.'); return false; }
    upsert('dishes', draft);
    toastSuccess(isNew ? 'Plat créé.' : 'Plat modifié.');
    return true;
  };

  openModal({
    title: isNew ? (copy ? 'Copie de plat' : 'Nouveau plat') : `Modifier « ${dish.name} »`,
    body,
    size: 'full',
    actions: [{ label: 'Annuler' }, { label: 'Enregistrer', kind: 'primary', onClick: save }],
  });
  body.addEventListener('submit', (e) => e.preventDefault());
}
