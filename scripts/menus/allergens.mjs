// The 14 allergens EU and Irish law say restaurants must declare.
// Per item, data.js stores `allergens: { key: level }` with
//   2 = contains, 1 = may contain (cross-contact), 0 = not listed by the chain.
// A key that is missing means the chain's data doesn't say (unknown).
export const ALLERGENS = [
    'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soya', 'milk',
    'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
];

// Maps a chain's own allergen name to one of ours (or null).
export function allergenKey(name) {
    const s = String(name).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z ]/g, ' ');
    if (/gluten|wheat|barley|rye|oat|spelt|kamut/.test(s)) return 'gluten';
    if (/crustacean|shellfish|prawn|shrimp/.test(s)) return 'crustaceans';
    if (/mollus/.test(s)) return 'molluscs';
    if (/\begg/.test(s)) return 'eggs';
    if (/peanut/.test(s)) return 'peanuts';
    if (/\bfish\b/.test(s)) return 'fish';
    if (/soy/.test(s)) return 'soya';
    if (/milk|dairy|lactose/.test(s)) return 'milk';
    if (/\bnut|almond|hazel|walnut|cashew|pecan|brazil|pistach|macadamia/.test(s)) return 'nuts';
    if (/celer/.test(s)) return 'celery';
    if (/mustard/.test(s)) return 'mustard';
    if (/sesame/.test(s)) return 'sesame';
    if (/sulph|sulfit|sulfur/.test(s)) return 'sulphites';
    if (/lupin/.test(s)) return 'lupin';
    return null;
}

// Builds an allergens object from [name, level] pairs. Keys that never
// appear stay unknown; the highest level wins when names map to one key.
export function allergensFrom(pairs, { allKnown = false } = {}) {
    const out = allKnown ? Object.fromEntries(ALLERGENS.map(k => [k, 0])) : {};
    for (const [name, level] of pairs) {
        const key = allergenKey(name);
        if (!key || level === null || level === undefined) continue;
        out[key] = Math.max(out[key] ?? 0, level);
    }
    return out;
}

// Combines the allergens of several parts (a burger from its bun, patty...).
export function combineAllergens(list) {
    const out = {};
    for (const k of ALLERGENS) {
        const vals = list.map(a => a?.[k]);
        if (vals.some(v => v === undefined)) continue; // one part unknown -> unknown
        out[k] = Math.max(...vals);
    }
    return out;
}
