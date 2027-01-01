// Domino's (Ireland and UK share one guide): two nutrition PDFs.
// Pizzas: per slice, standard mozzarella, Classic and Thin & Crispy crusts in
// Medium and Large, plus the gluten-free and Cheeky Little pizzas.
// Sides and desserts: per product as sold.
import { get, pdfText, pdfBbox, splitRow } from '../lib.mjs';
import { parseMatrix, matchName } from '../matrix.mjs';

export const chain = "Domino's";
export const source = 'https://corporate.dominos.ie/about-us/our-food/allergens-and-nutrition';
export const menu = 'https://www.dominos.ie/menu';
const PIZZAS = 'https://dominos.a.bigcontent.io/v1/static/nutrition_pizzas';
const SIDES = 'https://dominos.a.bigcontent.io/v1/static/nutrition_sides-and-desserts';
// The allergen guide is renamed each campaign, so look for the link first.
const ALLERGEN_GUIDE = 'https://dominos.a.bigcontent.io/v1/static/allergen_leafletdec26';


const SIZES = ['Personal', 'Small', 'Medium', 'Large'];
const CRUSTS = /^(Classic Crust|Italian Style Crust|Dou?o?ble Decadence|Stuffed Crust|Thin & Crispy Crust)$/;
const KEEP_CRUSTS = { 'Classic Crust': 'classic crust', 'Thin & Crispy Crust': 'thin & crispy' };

// 10 values per set: kcal, kJ, fat, sat, carb, sugars, fibre, protein, salt, sodium
const macros = n => ({ kcal: n[0], fat: n[2], carbs: n[4], fibre: n[6], protein: n[7] });
const title = s => s.replace(/\s+/g, ' ').trim();

function parsePizzas(text) {
    const out = [];
    for (const page of text.split('\f')) {
        // Simple tables (gluten free, Cheeky Little): name, size, values on one line.
        for (const line of page.split('\n')) {
            const m = line.match(/^\s*(.*?\S)\s{2,}(Personal|Small|Medium|Large)\s+(\d[\d.\s]*)$/);
            if (!m) continue;
            const nums = m[3].trim().split(/\s+/);
            if (nums.length < 20) continue;
            const name = title(m[1].replace(/\s{2,}.*$/, ''));
            if (/^GF /.test(name)) {
                out.push({ item: `${name.slice(3)} — GF base, ${m[2].toLowerCase()} (per slice)`, ...macros(nums.slice(10)), pizza: name.slice(3), gf: true });
            } else if (m[2] === 'Personal' && / - /.test(name)) {
                out.push({ item: `Cheeky Little ${name.replace(/ - (.*)$/, (_, c) => ` — ${c.toLowerCase()}`)} (whole pizza)`, ...macros(nums.slice(0, 10)) });
            }
        }

        // Main pizza pages: blocks that start with "Pizza name"; the pizza's name
        // sits in the left column, crust labels in the middle, rows on the right.
        const blocks = page.split(/^\s*Pizza name\b.*$/m).slice(1);
        for (const block of blocks) {
            const nameParts = [];
            const crusts = [];
            const rows = [];
            for (const line of block.split('\n')) {
                const lead = line.match(/^\s*/)[0].length;
                const first = line.trim().split(/\s{3,}/)[0] || '';
                const size = line.match(/(?:^|\s)(Personal|Small|Medium|Large)\s+(\d[\d.\s]*)$/);
                if (CRUSTS.test(first)) crusts.push(first);
                else if (first && first.length <= 40 && lead <= 10 && !SIZES.includes(first) && !/^\d/.test(first) &&
                    !/Mozzarella|^Crust Type|^\(|kcal|^Energy|^Per /i.test(first)) nameParts.push(first);
                if (size) {
                    const nums = size[2].trim().split(/\s+/);
                    if (nums.length >= 20) rows.push({ size: size[1], nums });
                }
            }
            // Rows come in crust groups that each start at the largest size.
            const groups = [];
            for (const r of rows) {
                if (!groups.length || r.size === 'Large') groups.push([]);
                groups.at(-1).push(r);
            }
            const name = title(nameParts.join(' '));
            if (!name || groups.length !== crusts.length) continue; // layout changed: skip
            // The first half of the groups is standard mozzarella.
            groups.slice(0, groups.length / 2).forEach((g, i) => {
                const crust = KEEP_CRUSTS[crusts[i]];
                if (!crust) return;
                for (const r of g) {
                    if (r.size !== 'Medium' && r.size !== 'Large') continue;
                    out.push({
                        item: `${name} — ${r.size.toLowerCase()} ${crust} (per slice)`,
                        ...macros(r.nums.slice(10)),
                        pizza: name, crust,
                    });
                }
            });
        }
    }
    return out;
}

function parseSides(text) {
    const out = [];
    for (const line of text.split('\n')) {
        const row = splitRow(line.replace(/\s+(Portion|Piece|Pot|Tub|Slice)\s+.*$/i, m => ' ' + m.replace(/[A-Za-z]+/g, ' ')));
        // serves, then 10 values per product
        if (!row || !row.label || row.nums.length < 11) continue;
        if (/^(product|per )|100g| x$/i.test(row.label)) continue;
        out.push({ item: title(row.label), ...macros(row.nums.slice(1, 11)) });
    }
    return out;
}

// Allergens from the guide's matrix. Pizzas list toppings only, so the
// crust's allergens are added; gluten-free pizzas include their base. An item
// the guide doesn't name is left unknown.
function addAllergens(items, rows) {
    const find = (name, section) => rows.find(r => section.test(r.section) && matchName(r.name) === matchName(name));
    const or = (a, b) => a && b && Object.fromEntries(Object.keys(a).map(k => [k, Math.max(a[k], b[k])]));
    const BASE = { 'classic crust': 'Classic Crust DOUGH', 'thin & crispy': 'Thin & Crispy' };
    return items.map(({ pizza, crust, gf, ...i }) => {
        let row;
        if (gf) row = find(`Gluten Free ${pizza}`, /gluten free/i)?.allergens;
        else if (pizza) row = or(find(pizza, /^(italianos )?pizzas$/i)?.allergens, find(BASE[crust], /bases/i)?.allergens);
        else row = find(i.item, /sides|dips|wraps|desserts/i)?.allergens;
        return { ...i, allergens: row ?? {} };
    });
}

async function allergenRows() {
    try {
        let url = ALLERGEN_GUIDE;
        try {
            const page = await get(source);
            url = page.match(/https:\/\/dominos\.a\.bigcontent\.io\/v1\/static\/allergen[\w-]*/i)?.[0] ?? url;
        } catch { /* use the last known guide */ }
        return parseMatrix(await pdfBbox(url));
    } catch (err) {
        console.warn(`Domino's allergen guide: ${err.message}`);
        return [];
    }
}

export async function fetchItems() {
    const [pizzas, sides, rows] = await Promise.all([pdfText(PIZZAS), pdfText(SIDES), allergenRows()]);
    const p = parsePizzas(pizzas);
    if (p.length < 20) throw new Error(`only ${p.length} pizzas read from the PDF`);
    const items = [...p, ...parseSides(sides).filter(s => !/ UK$/.test(s.item))]
        .map(i => ({ ...i, item: i.item.replace(/ IRL$/, '') }));
    return addAllergens(items, rows);
}

export { parsePizzas, parseSides, addAllergens };
