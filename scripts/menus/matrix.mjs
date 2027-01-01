// Reads an allergen matrix (item rows, one rotated header per allergen,
// a tick where an item contains it) from pdftotext -bbox output. The layout
// text squeezes the ticks together, so they are matched to a column by x
// position and to a row by y position instead.
import { ALLERGENS, allergenKey } from './allergens.mjs';
import { decodeHtml } from './lib.mjs';

const WORD = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g;

// marks: text of a tick -> level (2 contains, 1 may contain). Letters in the
// gluten column (W wheat, B barley, O oats...) count as contains.
export function parseMatrix(html, marks = { '✔': 2, '✓': 2, 'ü': 2 }) {
    const rows = [];
    for (const page of html.split(/<page /).slice(1)) {
        const words = [...page.matchAll(WORD)].map(m => ({
            x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], t: decodeHtml(m[5]),
        }));
        // Headers are rotated: at least as tall as wide ("EGG" is nearly square).
        const cols = {};
        for (const w of words) {
            if (w.y1 - w.y0 < (w.x1 - w.x0) * 0.9 || w.y1 - w.y0 < 12) continue;
            const key = allergenKey(w.t);
            if (key) (cols[key] ??= []).push((w.x0 + w.x1) / 2);
        }
        const colX = Object.entries(cols).map(([k, xs]) => [k, xs.reduce((a, b) => a + b) / xs.length]);
        if (colX.length < 10) continue; // not a matrix page
        const left = Math.min(...colX.map(c => c[1])) - 8;
        const colOf = w => {
            const cx = (w.x0 + w.x1) / 2;
            let best = null;
            for (const [k, x] of colX) if (Math.abs(x - cx) < 7 && (!best || Math.abs(x - cx) < Math.abs(best[1] - cx))) best = [k, x];
            return best?.[0] ?? null;
        };

        // Item names: flat words left of the grid, grouped into lines by y.
        const lines = [];
        for (const w of words.filter(w => w.x1 < left && w.y1 - w.y0 < (w.x1 - w.x0) * 3 + 8).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
            const line = lines.find(l => Math.abs(l.y0 - w.y0) < 2.5);
            if (line) { line.words.push(w); line.y1 = Math.max(line.y1, w.y1); line.big ||= w.y1 - w.y0 > 22; }
            else lines.push({ y0: w.y0, y1: w.y1, words: [w], big: w.y1 - w.y0 > 22 });
        }
        lines.sort((a, b) => a.y0 - b.y0);
        let section = '';
        const items = [];
        for (const l of lines) {
            const text = l.words.sort((a, b) => a.x0 - b.x0).map(w => w.t).join(' ').replace(/\s+/g, ' ').trim();
            if (l.big) { section = text; continue; }
            const prev = items.at(-1);
            // "Twisted Dough Balls® -" carries on to the next line
            if (prev && /-$/.test(prev.name) && l.y0 - prev.y1 < 25) {
                prev.name += ' ' + text; prev.y1 = l.y1; prev.ys.push((l.y0 + l.y1) / 2);
            } else items.push({ section, name: text, y0: l.y0, y1: l.y1, ys: [(l.y0 + l.y1) / 2] });
        }
        if (!items.length) continue;
        const found = items.map(() => ({}));
        for (const w of words) {
            if (w.x1 < left) continue;
            const key = colOf(w);
            if (!key) continue;
            // "Y(W)" = yes (wheat); letters or "(W/B)" in the gluten column name the cereal.
            let level = marks[w.t] ?? marks[w.t.replace(/\(.*\)$/, '')];
            if (level === undefined && key === 'gluten' && /^\(?[A-Z](\/[A-Z])*\)?$/.test(w.t)) level = 2;
            if (level === undefined) continue;
            const cy = (w.y0 + w.y1) / 2;
            let bi = -1, bd = 9;
            items.forEach((it, i) => {
                const d = Math.min(...it.ys.map(y => Math.abs(y - cy)), cy >= it.y0 && cy <= it.y1 ? 0 : 99);
                if (d < bd) { bd = d; bi = i; }
            });
            if (bi >= 0) found[bi][key] = Math.max(found[bi][key] ?? 0, level);
        }
        items.forEach((it, i) => rows.push({
            section: it.section, name: it.name,
            allergens: Object.fromEntries(ALLERGENS.map(k => [k, found[i][k] ?? 0])),
        }));
    }
    return rows;
}

// "Pepperoni Passion®" -> " pepperoni passion ", "Garlic and Herb Dip 25g" -> " garlic and herb dip ",
// so names written slightly differently in two PDFs still match.
export const matchName = s => ' ' + ` ${s} `.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[®™]/g, '').replace(/&/g, ' and ').replace(/\b\d+\s?g\b|\(\d+\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, '  ').replace(/ (the|with|original|dominos|pizza) /g, ' ')
    .replace(/ no /g, ' without ').replace(/ chocolate /g, ' choc ').replace(/ red hot /g, ' redhot ')
    .replace(/\s+/g, ' ').trim() + ' ';
