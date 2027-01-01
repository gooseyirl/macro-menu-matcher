// Burger King Ireland: the site's public Sanity CMS. Walks the live "BK Menu"
// document so only items on the current menu are kept.
import { sanity } from '../lib.mjs';
import { allergensFrom } from '../allergens.mjs';

// BK's codes: 0 = no, 1 = may contain, 2 and 3 = contains. BK has no molluscs field.
const bkLevel = v => (v >= 2 ? 2 : v === 1 ? 1 : v === 0 ? 0 : null);

export const chain = 'Burger King';
export const source = 'https://www.burgerking.ie/menu';
export const menu = source;

export async function fetchItems() {
    const docs = await sanity(
        'czqk28jt',
        'prod_bk_ie',
        '*[_type in ["menu","section","picker","pickerAspect","combo","comboSlot","item"] && !(_id in path("drafts.**"))]'
    );
    const byId = new Map(docs.map(d => [d._id, d]));
    const menu = docs.find(d => d._type === 'menu' && /^BK Menu$/i.test(d.name?.en || ''))
        ?? docs.find(d => d._type === 'menu' && !/antarctica/i.test(d.name?.en || ''));
    if (!menu) throw new Error('BK menu document not found');

    const seen = new Set();
    const items = [];
    const walk = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) return o.forEach(walk);
        if (o._ref && byId.has(o._ref) && !seen.has(o._ref)) {
            seen.add(o._ref);
            const d = byId.get(o._ref);
            if (d._type === 'item') items.push(d);
            walk(d);
        }
        for (const [k, v] of Object.entries(o)) if (k !== '_ref') walk(v);
    };
    walk(menu);

    return items
        .filter(d => d.nutrition?.calories)
        .map(d => {
            const n = d.nutrition;
            return {
                item: d.name?.en,
                kcal: n.calories,
                protein: n.proteins,
                carbs: n.carbohydrates,
                fat: n.fat,
                fibre: n.fiber ?? null,
                url: `https://www.burgerking.ie/menu/item-${d._id}`,
                allergens: d.allergens
                    ? allergensFrom(Object.entries(d.allergens).filter(([k]) => k !== '_type').map(([k, v]) => [k, bkLevel(v)]))
                    : undefined,
            };
        });
}
