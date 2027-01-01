// Leon: the site's public Sanity CMS. Only items linked from a current menu.
import { sanity } from '../lib.mjs';
import { allergensFrom } from '../allergens.mjs';

export const chain = 'Leon';
export const source = 'https://leon.co/menu/';
export const menu = source;

export async function fetchItems() {
    const menus = await sanity('m6cxd6zv', 'production',
        '*[_type=="menuType" && !(_id in path("drafts.**"))]');
    const refs = new Set();
    const walk = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) return o.forEach(walk);
        if (o.menuItem?._ref) refs.add(o.menuItem._ref);
        Object.values(o).forEach(walk);
    };
    walk(menus);
    if (refs.size === 0) throw new Error('no menu items linked from the menus');

    const items = await sanity('m6cxd6zv', 'production',
        `*[_type=="menuItem" && _id in ${JSON.stringify([...refs])} && defined(nutritionInfo.kcal)]` +
        '{"name":mainInformation.name, "slug":mainInformation.slug.current, nutritionInfo, "allergens":allergens[]->slug.current}');
    return items.map(d => ({
        item: d.name,
        kcal: d.nutritionInfo.kcal,
        protein: d.nutritionInfo.protein,
        carbs: d.nutritionInfo.carb,
        fat: d.nutritionInfo.fat,
        fibre: d.nutritionInfo.fibre ?? null,
        url: d.slug ? `https://leon.co/menu/${encodeURIComponent(d.slug)}/` : null,
        // Leon tags the allergens an item contains; the rest aren't in it.
        allergens: allergensFrom((d.allergens || []).filter(Boolean).map(a => [a, 2]), { allKnown: true }),
    }));
}
