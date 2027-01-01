// Five Guys: the "Nutritional information" PDF for Ireland (and other EU
// countries) lists each part (patty, bun, cheese, bacon...) per serving, so
// the burgers are built from their standard recipes. Toppings are free and
// up to you, so they are left out.
import { get, pdfText, pdfBbox, splitRow, num } from '../lib.mjs';
import { parseMatrix, matchName } from '../matrix.mjs';
import { combineAllergens } from '../allergens.mjs';

export const chain = 'Five Guys';
export const source = 'https://www.fiveguys.co.uk/nutritional-allergy-information/';
export const menu = 'https://www.fiveguys.ie/menu/';
// Five Guys Ireland has one page per kind of item.
const itemPage = item => 'https://www.fiveguys.ie/menu/' + (
    /fries/i.test(item) ? 'fries/' : /milkshake/i.test(item) ? 'shakes/' : /hotdog/i.test(item) ? 'dogs/'
        : /sandwich|grilled cheese|blt/i.test(item) ? 'sandwiches/' : 'burgers/');

// item -> parts (names as in the PDF, lower case) and how many of each
const RECIPES = {
    'Hamburger': { 'burger bun': 1, 'beef burger patty': 2 },
    'Cheeseburger': { 'burger bun': 1, 'beef burger patty': 2, 'cheese (1 slice)': 2 },
    'Bacon Burger': { 'burger bun': 1, 'beef burger patty': 2, 'bacon (2 pieces)': 1 },
    'Bacon Cheeseburger': { 'burger bun': 1, 'beef burger patty': 2, 'cheese (1 slice)': 2, 'bacon (2 pieces)': 1 },
    'Little Hamburger': { 'burger bun': 1, 'beef burger patty': 1 },
    'Little Cheeseburger': { 'burger bun': 1, 'beef burger patty': 1, 'cheese (1 slice)': 1 },
    'Little Bacon Burger': { 'burger bun': 1, 'beef burger patty': 1, 'bacon (2 pieces)': 1 },
    'Little Bacon Cheeseburger': { 'burger bun': 1, 'beef burger patty': 1, 'cheese (1 slice)': 1, 'bacon (2 pieces)': 1 },
    'Hotdog': { 'hot dog bun': 1, 'hot dog': 1 },
    'Little Fries': { 'little fries': 1 },
    'Regular Fries': { 'reg fries': 1 },
    'Large Fries': { 'large fries': 1 },
    'Veggie Sandwich': { 'veggie sandwich': 1 },
    'Cheese Veggie Sandwich': { 'cheese veggie sandwich': 1 },
    'Grilled Cheese': { 'grilled cheese': 1 },
    'BLT': { 'blt': 1 },
    'Milkshake (no mix-ins)': { 'five guys milkshake base': 1, 'whipped cream': 1 },
};

export async function fetchItems() {
    const page = await get(source);
    const urls = [...page.matchAll(/https?:\/\/[^"'\s]+?\.pdf/gi)].map(m => m[0]);
    const url = urls.find(u => /nutrition/i.test(u) && /euro|ire/i.test(u)) ?? urls.find(u => /nutrition/i.test(u));
    if (!url) throw new Error('nutrition PDF link not found on the page');
    const [text, bbox] = await Promise.all([pdfText(url), pdfBbox(url).catch(() => '')]);
    // Allergen guide page: a tick is "contains", a 1 is "not suitable for
    // allergy sufferers" (shared kitchen), which we show as may contain.
    const allergenRows = parseMatrix(bbox, { 'ü': 2, '✔': 2, '1': 1 });
    const allergensOf = part => {
        if (/fries$/.test(part)) return allergenRows.find(r => matchName(r.name).startsWith(' fries cooked '))?.allergens;
        const key = matchName(part.replace(/\(.*?\)/g, ''));
        return allergenRows.find(r => matchName(r.name) === key)?.allergens;
    };

    // Only the nutrition table: from its heading to the ingredients guide.
    const start = text.search(/NUTRITIONAL\s*\n/);
    const end = text.search(/INGREDIENTS GUIDE/);
    if (start < 0) throw new Error('nutrition table not found in the PDF');
    const parts = new Map();
    for (const line of text.slice(start, end > start ? end : undefined).split('\n')) {
        const row = splitRow(line);
        // kJ, kcal, fat, saturates, carbs, sugars, fibre, protein, salt, ...
        if (!row || !row.label || row.nums.length < 9) continue;
        const [, kcal, fat, , carbs, , fibre, protein] = row.nums.map(num);
        parts.set(row.label.toLowerCase(), { kcal, fat, carbs, fibre, protein });
    }

    const out = [];
    for (const [item, recipe] of Object.entries(RECIPES)) {
        const add = (r, bunless) => {
            const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
            const allergens = [];
            for (const [part, n] of Object.entries(r)) {
                if (bunless && /bun$/.test(part)) continue;
                allergens.push(allergensOf(part));
                const p = parts.get(part);
                if (!p) return; // part missing from this version of the PDF
                for (const k of Object.keys(sum)) sum[k] += (p[k] ?? 0) * n;
            }
            out.push({ item: bunless ? `${item} (bunless)` : item, ...sum, allergens: combineAllergens(allergens), url: itemPage(item) });
        };
        add(recipe, false);
        if (Object.keys(recipe).some(p => /bun$/.test(p))) add(recipe, true);
    }
    return out;
}
