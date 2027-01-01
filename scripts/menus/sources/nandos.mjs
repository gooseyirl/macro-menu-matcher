// Nando's Ireland: the menu site's Gatsby page data has nutrition and allergens.
import { get } from '../lib.mjs';
import { allergensFrom } from '../allergens.mjs';

// YES = contains, MAYBE_* (e.g. kitchen cross-contamination) = may contain, NO = no
const level = p => (p === 'YES' ? 2 : p === 'NO' ? 0 : p ? 1 : null);

export const chain = "Nando's";
export const source = 'https://www.nandos.ie/food/menu/';
export const menu = source; // one page, no page per item

const g = mg => (mg === null || mg === undefined ? null : mg / 1000);

export async function fetchItems() {
    const data = await get('https://www.nandos.ie/food/menu/page-data/index/page-data.json', { json: true });
    const sections = data?.result?.data?.nandos?.menu?.sections;
    if (!Array.isArray(sections)) throw new Error('menu sections not found');
    const out = [];
    for (const section of sections) {
        if (/drinks/i.test(section.id || '')) continue;
        for (const it of section.items || []) {
            const f = it.nutritionalInfo?.factsForPortionSizes?.[0];
            if (!f || f.energyKcal === null || f.energyKcal === undefined) continue;
            out.push({
                item: it.displayName,
                kcal: f.energyKcal,
                protein: g(f.proteinMg),
                carbs: g(f.totalCarbsMg),
                fat: g(f.fatMg),
                fibre: g(f.fibreMg),
                allergens: it.allergens?.length
                    ? allergensFrom(it.allergens.map(a => [a.name, level(a.present)]))
                    : undefined,
            });
        }
    }
    return out;
}
