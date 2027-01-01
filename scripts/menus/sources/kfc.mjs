// KFC Ireland: the nutrition page embeds the whole table (nutrition + allergens)
// in its Next.js page data.
import { get } from '../lib.mjs';
import { allergensFrom } from '../allergens.mjs';

const LEVEL = { primary: 2, secondary: 1 };

export const chain = 'KFC';
export const source = 'https://www.kfc.ie/nutrition-allergens';

function findTable(o) {
    if (!o || typeof o !== 'object') return null;
    if (o.id === 'nutrition_allergen_table' && o.data?.children?.products) return o.data.children;
    for (const v of Object.values(o)) {
        const hit = findTable(v);
        if (hit) return hit;
    }
    return null;
}

export async function fetchItems() {
    const html = await get(source);
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
    if (!m) throw new Error('no __NEXT_DATA__ on the page');
    const table = findTable(JSON.parse(m[1]));
    if (!table) throw new Error('nutrition table not found in page data');
    return table.products.map(p => ({
        item: p.name,
        kcal: p.nutrition?.kcal,
        protein: p.nutrition?.protein,
        carbs: p.nutrition?.carbohydrates,
        fat: p.nutrition?.fat,
        fibre: p.nutrition?.fibre ?? null, // KFC does not publish fibre
        // KFC: "primary" = contains, "secondary" = may contain, false = no.
        allergens: p.allergens
            ? allergensFrom(Object.entries(p.allergens).map(([k, v]) => [k, LEVEL[v?.type] ?? 0]), { allKnown: true })
            : undefined,
    }));
}
