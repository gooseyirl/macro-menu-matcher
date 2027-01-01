// Supermac's: plain HTML tables on the nutrition page.
import { get, decodeHtml, pdfBbox } from '../lib.mjs';
import { parseMatrix, matchName } from '../matrix.mjs';
import { combineAllergens } from '../allergens.mjs';

export const chain = "Supermac's";
export const source = 'https://supermacs.ie/nutritional-information/';
export const menu = 'https://supermacs.ie/supermacs-food/';

// The allergen guide (a PDF linked from the food page) names items its own
// way, so each nutrition item is matched by hand to its row(s). Items not
// listed here stay unknown. Two rows = both apply (e.g. we don't know which
// ketchup), so the item gets everything either has.
const ALLERGEN_ROWS = {
    '5 oz Burger': ['FRESH 5oz BURGER'],
    '5 oz Burger (Bacon & Cheese)': ['FRESH 5oz BURGER (BACON & CHEESE)'],
    '7.5oz Burger': ['FRESH 7.5oz BURGER'],
    '99 Cone': ['99 CONE WITH FLAKE'],
    'Cheese Burger': ['CHEESEBURGER / DOUBLE CHEESEBURGER'],
    'Double Cheese Burger': ['CHEESEBURGER / DOUBLE CHEESEBURGER'],
    'Chicken Breast Sandwich': ['CHICKEN BREAST SANDWICH / CHICKEN'],
    'Chicken Burger': ['CHICKEN BREAST SANDWICH / CHICKEN'],
    'Chicken Nugget Portion (6)': ['CHICKEN NUGGETS'],
    'Chicken Tender Portion (3)': ['CHICKEN TENDERS'],
    'Cod & Chips': ['BATTERED FISH', 'SEASONED FRIES'],
    'Coleslaw Portion': ['COLESLAW'],
    'Curry Sauce Portion': ['CURRY SAUCE (MCDONNELLS)'],
    'Deluxe Breakfast Roll': ['BREAKFAST ROLL / DELUXE BREAKFAST ROLL'],
    'Regular Breakfast Roll': ['BREAKFAST ROLL / DELUXE BREAKFAST ROLL'],
    'Grilled Chicken Breast Sandwich': ['GRILLED CHICKEN BREAST SANDWICH (NO SAUCE)'],
    'Ice Cream Portion': ['PLAIN ICE CREAM'],
    'Ketchup Portion': ['KETCHUP (BLENDERS)', 'KETCHUP (HEINZ)'],
    'Medium Milkshake (straw)': ['VANILLA / STRAWBERRY MILKSHAKE'],
    'Mighty Mac': ['MIGHTY MAC'],
    'Mun & Ice Cream (Blue)': ['BLUEBERRY MUFFIN & ICE CREAM'],
    'Mun & Ice Cream (Choc)': ['CHOCOLATE MUFFIN & ICE CREAM'],
    'Onion Ring Portion (6)': ['ONION RINGS'],
    'Regular Burger': ['REGULAR BURGER WITH BURGER SAUCE'],
    'Regular Coke': ['COKE / DIET-COKE / COKE-ZERO / FANTA /'],
    'Regular Fanta': ['COKE / DIET-COKE / COKE-ZERO / FANTA /'],
    'Regular Curry Cheese Fries': ['CURRY CHEESE FRIES'],
    'Regular Curry Fries': ['CURRY FRIES'],
    'Regular Fries': ['SEASONED FRIES'],
    'Regular Garlic & Cheese Fries': ['GARLIC CHEESE FRIES'],
    'Regular Taco Fries': ['TACO FRIES'],
    'Sausage Portion (3)': ['SAUSAGES'],
    'Smokey Bacon Burger': ['SMOKEY BACON BURGER'],
    'Snack Box (Fries/Drumstick & Thigh)': ['CHICKEN PIECES', 'SEASONED FRIES'],
    'Veggi Burger': ['VEGGIE BURGER (CHIPOTLE MAYO)'],
};

// "Y" = contains, "T" = may contain traces.
async function allergenRows() {
    try {
        const page = await get(menu);
        const url = page.match(/https:\/\/supermacs\.ie\/wp-content\/uploads\/[^"']*Supermacs-Allergens[^"']*\.pdf/i)?.[0];
        if (!url) throw new Error('allergen PDF link not found');
        const rows = parseMatrix(await pdfBbox(url), { Y: 2, T: 1 });
        if (rows.length < 40) throw new Error(`only ${rows.length} allergen rows`); // layout changed
        return rows;
    } catch (err) {
        console.warn(`Supermac's allergens: ${err.message}`);
        return [];
    }
}

function allergensFor(item, rows) {
    const key = Object.keys(ALLERGEN_ROWS).find(k => matchName(k) === matchName(item));
    const names = ALLERGEN_ROWS[key];
    if (!names || !rows.length) return {};
    const found = names.map(n => rows.find(r => matchName(r.name) === matchName(n))?.allergens);
    return found.every(Boolean) ? combineAllergens(found) : {};
}

export async function fetchItems() {
    const [html, rows] = await Promise.all([get(source), allergenRows()]);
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
                allergens: allergensFor(decodeHtml(r[0]).trim(), rows),
            });
        }
    }
    const known = out.filter(i => Object.keys(i.allergens).length).length;
    console.log(`Supermac's: ${rows.length} allergen rows, ${known} of ${out.length} items matched`);
    if (!known) console.log(JSON.stringify(out.slice(0, 4).map(i => i.item)), JSON.stringify(rows.slice(12, 14).map(r => r.name)));
    return out;
}
