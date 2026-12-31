// Nando's Ireland: the menu site's Gatsby page data has nutrition and allergens.
import { get } from '../lib.mjs';

export const chain = "Nando's";
export const source = 'https://www.nandos.ie/food/menu/';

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
            const gluten = (it.allergens || []).find(a => a.name === 'GLUTEN');
            out.push({
                item: it.displayName,
                kcal: f.energyKcal,
                protein: g(f.proteinMg),
                carbs: g(f.totalCarbsMg),
                fat: g(f.fatMg),
                fibre: g(f.fibreMg),
                glutenFree: gluten ? gluten.present !== 'YES' : undefined,
            });
        }
    }
    return out;
}
