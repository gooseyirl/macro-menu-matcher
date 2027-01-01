// Supermac's: plain HTML tables on the nutrition page.
import { get, decodeHtml } from '../lib.mjs';

export const chain = "Supermac's";
export const source = 'https://supermacs.ie/nutritional-information/';
export const menu = 'https://supermacs.ie/supermacs-food/';

export async function fetchItems() {
    const html = await get(source);
    const out = [];
    for (const table of html.match(/<table[\s\S]*?<\/table>/g) || []) {
        const rows = (table.match(/<tr[\s\S]*?<\/tr>/g) || []).map(r =>
            (r.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).map(c => decodeHtml(c))
        );
        const hi = rows.findIndex(r => r.some(c => /calories/i.test(c)));
        if (hi < 0) continue;
        const col = re => rows[hi].findIndex(c => re.test(c.replace(/\s/g, '')));
        const c = {
            kcal: col(/calories/i), fat: col(/^fat/i), carbs: col(/^carb/i),
            protein: col(/^protein/i), fibre: col(/^fibre/i),
        };
        if (Object.values(c).some(i => i < 0)) continue;
        for (const r of rows.slice(hi + 1)) {
            if (!r[0]) continue;
            out.push({
                item: r[0], kcal: r[c.kcal], protein: r[c.protein],
                carbs: r[c.carbs], fat: r[c.fat], fibre: r[c.fibre],
            });
        }
    }
    return out;
}
