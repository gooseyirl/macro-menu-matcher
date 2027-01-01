// filters.js — the filter rules, with no page code, so they can be tested.

const MACROS = {
    kcal:    { name: 'Calories', unit: 'kcal' },
    protein: { name: 'Protein',  unit: 'g' },
    carbs:   { name: 'Carbs',    unit: 'g' },
    fat:     { name: 'Fat',      unit: 'g' },
    fibre:   { name: 'Fibre',    unit: 'g' },
};

// The 14 allergens restaurants must declare (same keys as data.js).
const ALLERGEN_NAMES = {
    gluten: 'Gluten', milk: 'Milk', eggs: 'Eggs', soya: 'Soya', peanuts: 'Peanuts',
    nuts: 'Tree nuts', sesame: 'Sesame', fish: 'Fish', crustaceans: 'Crustaceans',
    molluscs: 'Molluscs', mustard: 'Mustard', celery: 'Celery', sulphites: 'Sulphites',
    lupin: 'Lupin',
};

// In data.js: 2 = contains, 1 = may contain, 0 = not listed, missing = not known.
function allergensOf(item) {
    if (item.allergens) return item.allergens;
    return item.glutenFree ? { gluten: 0 } : {}; // older data.js
}

function hasAllergenInfo(item) {
    return Object.keys(allergensOf(item)).length > 0;
}

// Filters: { type: 'macro', macro, mode: 'max' | 'min', value: number | null }
//          { type: 'allergens', avoid: [keys], strict: bool }
// Returns null when the item is filtered out, or
// { may: [keys], unknown: [keys] } for the avoided allergens we can't rule out.
function checkItem(item, filters) {
    const flags = { may: [], unknown: [] };
    for (const f of filters) {
        if (f.type === 'macro') {
            if (f.value === null || f.value === undefined || Number.isNaN(f.value)) continue;
            const v = item[f.macro];
            if (v === null || v === undefined) return null; // not published
            if (f.mode === 'min' ? v < f.value : v > f.value) return null;
        } else if (f.type === 'allergens') {
            const a = allergensOf(item);
            for (const k of f.avoid) {
                const level = a[k];
                if (level === 2) return null;
                if (level === 1) { if (f.strict) return null; flags.may.push(k); }
                if (level === undefined) { if (f.strict) return null; flags.unknown.push(k); }
            }
        }
    }
    return flags;
}

// Items that pass, split into those that are clear and those to check.
function applyFilters(items, filters) {
    const clear = [];
    const check = [];
    for (const item of items) {
        const flags = checkItem(item, filters);
        if (!flags) continue;
        (flags.may.length || flags.unknown.length ? check : clear).push({ item, flags });
    }
    return { clear, check };
}

if (typeof module !== 'undefined') module.exports = { MACROS, ALLERGEN_NAMES, allergensOf, hasAllergenInfo, checkItem, applyFilters };
