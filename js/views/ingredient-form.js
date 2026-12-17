/*
 * ingredient-form.js — Formulaire d'ingrédient (ajout, modification, copie)
 * et fenêtre « plats utilisant cet ingrédient » (modification des quantités).
 *
 * Champ nutritionnel vide = valeur inconnue (affichée « — ») ; 0 est une
 * vraie valeur. L'équivalent en grammes est masqué pour g et kg.
 */

import { esc, html, $, $$, parseNum, fmtNum, round3 } from '../core/dom.js';
import { choiceDialog, openModal } from '../core/modal.js';
import { newId } from '../core/ids.js';
import { toastError, toastSuccess } from '../core/toast.js';
import { Storage } from '../core/storage.js';
import { NUTRIENTS } from '../model/defaults.js';
import { toGrams } from '../model/nutrition.js';
import { defaultCategoryId, dishesUsingIngredient, isDuplicate, upsert } from '../model/catalog.js';
import { unitOptions, categoryOptions, storeOptions, qtyControl, stepQty } from './widgets.js';

const NATIVE_GRAMS = ['g', 'kg'];

export function openIngredientForm(ing = null, { copy = false } = {}) {
  const draft = ing ? structuredClone(ing) : {
    id: newId(), name: '', unit: 'g', categoryId: defaultCategoryId(), storeId: null,
    gramsPerUnit: null, nutrition: null,
  };
  if (copy) {
    draft.id = newId();
    draft.name = `${ing.name} (copie)`;
  }
  const isNew = !ing || copy;
  const n = draft.nutrition || {};
  const val = (v) => (v == null ? '' : fmtNum(v, 3));

  const body = html(`<form class="form form-grid" autocomplete="off">
      <label class="span-2">Nom <input name="name" value="${esc(draft.name)}" required></label>
      <label>Unité <select name="unit">${unitOptions(draft.unit)}</select></label>
      <!-- Équivalence sur une seule ligne : « 1 Boite = [ 980 ] g ». -->
      <label class="grams-field">Équivalent en grammes
        <span class="equiv-row"><span>1 <strong data-unit-label>${esc(draft.unit)}</strong> =</span>
          <input name="gramsPerUnit" inputmode="decimal" value="${val(draft.gramsPerUnit)}" placeholder="inconnu">
          <span>g</span></span>
      </label>
      <label>Catégorie <select name="categoryId">${categoryOptions(draft.categoryId)}</select></label>
      <label>Magasin <select name="storeId">${storeOptions(draft.storeId)}</select></label>
      <details class="span-2" ${!ing || draft.nutrition ? 'open' : ''}>
        <summary>Valeurs nutritionnelles</summary>
        <p class="muted small">Un champ vide signifie « inconnu » ; 0 est une vraie valeur.</p>
        <div class="nutri-fields">
          <label>Quantité de référence <span class="equiv-row"><input name="per" inputmode="decimal" value="${val(n.per ?? 100)}"><span>g</span></span></label>
          ${NUTRIENTS.map((x) => `<label>${esc(x.label)} (${x.unit})
            <input name="n-${x.key}" inputmode="decimal" value="${val(n[x.key])}"></label>`).join('')}
        </div>
      </details>
    </form>`);

  const unitSel = $('[name=unit]', body);
  const syncUnit = () => {
    // Masqué sans être retiré de la mise en page : Catégorie et Magasin
    // gardent leur place quelle que soit l'unité choisie.
    const native = NATIVE_GRAMS.includes(unitSel.value);
    const field = $('.grams-field', body);
    field.style.visibility = native ? 'hidden' : '';
    field.setAttribute('aria-hidden', String(native));
    $('[name=gramsPerUnit]', body).disabled = native;
    $('[data-unit-label]', body).textContent = unitSel.value;
  };
  unitSel.addEventListener('change', syncUnit);
  syncUnit();

  const save = async () => {
    const get = (name) => $(`[name="${name}"]`, body).value;
    const name = get('name').trim();
    if (!name) { toastError('Le nom est obligatoire.'); return false; }
    if (isDuplicate('ingredients', name, draft.id)) { toastError('Un ingrédient porte déjà ce nom.'); return false; }
    const unit = get('unit');
    const grams = NATIVE_GRAMS.includes(unit) ? null : parseNum(get('gramsPerUnit'));
    if (Number.isNaN(grams) || grams < 0) { toastError('Équivalent en grammes invalide.'); return false; }

    const nutrition = { per: parseNum(get('per')) };
    let anyValue = false;
    for (const x of NUTRIENTS) {
      const v = parseNum(get(`n-${x.key}`));
      if (Number.isNaN(v) || v < 0) { toastError(`Valeur invalide : ${x.label}.`); return false; }
      nutrition[x.key] = v;
      if (v != null) anyValue = true;
    }
    if (!(nutrition.per > 0)) nutrition.per = 100;

    // Les plats ne stockent qu'un nombre : changer l'unité changerait le
    // sens de toutes leurs quantités. On prévient et on propose de convertir.
    let ratio = null;
    if (!isNew && unit !== ing.unit) {
      const choice = await askUnitChange(ing, name, unit, grams);
      if (!choice) return false;
      if (choice !== 'keep') ratio = choice;
    }

    upsert('ingredients', {
      ...draft,
      name,
      unit,
      categoryId: get('categoryId') || defaultCategoryId(), // « Autres » par défaut
      storeId: get('storeId') || null,
      gramsPerUnit: grams,
      nutrition: anyValue ? nutrition : null,
    });
    if (ratio) convertDishQuantities(ing.id, ratio);
    toastSuccess(isNew ? 'Ingrédient créé.' : ratio ? 'Ingrédient modifié et quantités des plats converties.' : 'Ingrédient modifié.');
    return true;
  };

  openModal({
    title: isNew ? (copy ? 'Copie d’ingrédient' : 'Nouvel ingrédient') : `Modifier « ${ing.name} »`,
    body,
    size: 'wide',
    actions: [{ label: 'Annuler' }, { label: 'Enregistrer', kind: 'primary', onClick: save }],
  });
  body.addEventListener('submit', (e) => e.preventDefault());
}

/**
 * Changement d'unité d'un ingrédient utilisé : renvoie le coefficient de
 * conversion des quantités, 'keep' pour garder les nombres, ou null pour
 * annuler. La conversion passe par les grammes ; elle n'est proposée que si
 * les deux unités en ont un équivalent (g, kg, ml/cl/l ou « 1 unité = x g »).
 */
async function askUnitChange(ing, name, unit, grams) {
  const used = dishesUsingIngredient(ing.id);
  if (!used.length) return 'keep';
  const before = toGrams(1, ing);
  const after = toGrams(1, { unit, gramsPerUnit: grams });
  const ratio = before && after ? before / after : null;
  const ex = used[0].ingredients.find((x) => x.id === ing.id).qty;
  const sample = `${fmtNum(ex, 3)} ${ing.unit}`;
  const lines = [
    `« ${name} » est utilisé dans ${used.length} plat(s) : ${used.map((d) => d.name).join(', ')}.`,
    `Leurs quantités sont exprimées dans l’unité de l’ingrédient : sans conversion, « ${sample} » dans « ${used[0].name} » deviendrait « ${fmtNum(ex, 3)} ${unit} ».`,
  ];
  if (ratio) lines.push(`Convertir donne « ${fmtNum(round3(ex * ratio), 3)} ${unit} ».`);
  else lines.push('Conversion automatique impossible : il manque un équivalent en grammes. Vérifie ensuite les quantités avec « Plats utilisant cet ingrédient ».');
  return choiceDialog(lines.join('\n\n'), {
    title: 'Changement d’unité',
    choices: [
      { label: 'Annuler' },
      { label: 'Garder les nombres', value: 'keep', kind: ratio ? '' : 'primary' },
      ...(ratio ? [{ label: 'Convertir les quantités', value: ratio, kind: 'primary' }] : []),
    ],
  });
}

/** Multiplie la quantité de l'ingrédient dans tous les plats qui l'utilisent. */
function convertDishQuantities(ingId, ratio) {
  const all = Storage.get('dishes');
  for (const d of all) {
    for (const item of d.ingredients) {
      if (item.id !== ingId) continue;
      // Arrondi à 3 décimales, sauf s'il ramenait une petite quantité à 0.
      const q = item.qty * ratio;
      item.qty = round3(q) > 0 ? round3(q) : q;
    }
  }
  Storage.set('dishes', all);
}

/** Liste des plats contenant l'ingrédient, avec modification de la quantité. */
export function openIngredientUsage(ing) {
  const dishes = dishesUsingIngredient(ing.id);
  const qtys = new Map(dishes.map((d) => [d.id, d.ingredients.find((x) => x.id === ing.id).qty]));
  const body = html(`<div class="usage">
      ${dishes.length ? dishes.map((d) => `<div class="compo-row" data-id="${esc(d.id)}">
          <span class="compo-name">${esc(d.name)}</span>
          ${qtyControl(qtys.get(d.id), 'data-qty aria-label="Quantité par portion"')}
          <span class="compo-unit">${esc(ing.unit)} / portion</span>
        </div>`).join('') : '<p class="muted">Cet ingrédient n’est utilisé dans aucun plat.</p>'}
    </div>`);

  body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const row = b.closest('.compo-row');
    const q = stepQty(qtys.get(row.dataset.id), Number(b.dataset.step));
    qtys.set(row.dataset.id, q);
    $('[data-qty]', row).value = fmtNum(q, 3);
  });
  body.addEventListener('input', (e) => {
    if (!e.target.matches('[data-qty]')) return;
    const v = parseNum(e.target.value);
    qtys.set(e.target.closest('.compo-row').dataset.id, v);
    e.target.classList.toggle('invalid', !(v > 0));
  });

  const save = () => {
    if ([...qtys.values()].some((q) => !(q > 0))) { toastError('Une quantité est invalide.'); return false; }
    const all = Storage.get('dishes');
    for (const d of all) {
      const item = qtys.has(d.id) && d.ingredients.find((x) => x.id === ing.id);
      if (item) item.qty = qtys.get(d.id);
    }
    Storage.set('dishes', all);
    toastSuccess('Quantités mises à jour.');
    return true;
  };

  openModal({
    title: `Plats contenant « ${ing.name} »`,
    body,
    actions: dishes.length
      ? [{ label: 'Annuler' }, { label: 'Enregistrer', kind: 'primary', onClick: save }]
      : [{ label: 'Fermer' }],
  });
  $$('input', body)[0]?.blur();
}
