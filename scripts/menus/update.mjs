#!/usr/bin/env node
// Nightly menu update: fetches each restaurant's current menu and nutrition
// from its own website and rewrites data.js.
//
//   node scripts/menus/update.mjs            # fetch and write data.js
//   node scripts/menus/update.mjs --dry-run  # fetch and report only
//   node scripts/menus/update.mjs --only=KFC # one chain
//
// A chain whose fetch fails, or returns too few sensible items, keeps the
// items it already has in data.js. Only chains with a fetcher are kept: the
// site lists only restaurants whose data can be read reliably every night.
// Writes a Markdown report to $GITHUB_STEP_SUMMARY when set.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { cleanName, num } from './lib.mjs';
import { ALLERGENS } from './allergens.mjs';

import * as burgerking from './sources/burgerking.mjs';
import * as dominos from './sources/dominos.mjs';
import * as fiveguys from './sources/fiveguys.mjs';
import * as kfc from './sources/kfc.mjs';
import * as leon from './sources/leon.mjs';
import * as nandos from './sources/nandos.mjs';
import * as supermacs from './sources/supermacs.mjs';

const SOURCES = [burgerking, kfc, nandos, supermacs, leon, fiveguys, dominos];
const MIN_ITEMS = 5;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataPath = path.join(root, 'data.js');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const only = args.find(a => a.startsWith('--only='))?.slice(7);

function loadData() {
    const ctx = {};
    vm.runInNewContext(fs.readFileSync(dataPath, 'utf8') + '\nthis.menuData = menuData;', ctx);
    return ctx.menuData;
}

const r1 = v => Math.round(v * 10) / 10;

// Keeps only our 14 keys with levels 0, 1 or 2, in a fixed order.
function cleanAllergens(a) {
    const out = {};
    for (const k of ALLERGENS) if ([0, 1, 2].includes(a?.[k])) out[k] = a[k];
    return out;
}

// Old hand-entered items only had glutenFree (from official allergen info).
function upgrade(item) {
    if (item.allergens) return item;
    const { glutenFree, ...rest } = item;
    return { ...rest, allergens: glutenFree ? { gluten: 0 } : {} };
}

// Turns raw fetched rows into clean items, dropping anything that doesn't add up.
export function normalise(rows, previous) {
    const out = [];
    const names = new Set();
    let dropped = 0;
    for (const row of rows) {
        if (!row?.item) { dropped++; continue; }
        const item = cleanName(row.item);
        const kcal = num(row.kcal);
        const protein = num(row.protein);
        const carbs = num(row.carbs);
        let fat = num(row.fat);
        const fibre = num(row.fibre);
        if (!item || [kcal, protein, carbs, fat].some(v => v === null || v < 0)) { dropped++; continue; }
        if (kcal < 10) continue; // water, diet drinks, black coffee
        // Some CMS entries hold "energy from fat" (kcal) in the fat field.
        if (fat * 9 > kcal * 1.3 && Math.abs(4 * protein + 4 * carbs + fat - kcal) < kcal * 0.25) fat /= 9;
        // Energy check: macros must roughly explain the calories.
        const est = 4 * protein + 4 * carbs + 9 * fat;
        if (kcal >= 50 && (est < kcal * 0.6 || est > kcal * 1.4)) { dropped++; continue; }
        const key = item.toLowerCase();
        if (names.has(key)) continue;
        names.add(key);
        out.push({
            item,
            kcal: Math.round(kcal),
            protein: r1(protein),
            carbs: r1(carbs),
            fat: r1(fat),
            fibre: fibre === null ? null : r1(fibre),
            allergens: cleanAllergens(row.allergens),
            url: /^https:\/\/[^\s"'<>]+$/.test(row.url || '') ? row.url : null,
        });
    }
    out.sort((a, b) => a.item.localeCompare(b.item));
    return { items: out, dropped };
}

function render(chains) {
    const lines = [
        '// Nutritional data for fast food menu items.',
        '// All values per serving, from each chain\'s own website.',
        '// Fields: kcal, protein (g), carbs (g), fat (g), fibre (g, null = not published)',
        '// allergens: the 14 declared allergens, 2 = contains, 1 = may contain (cross-contact),',
        '//            0 = not listed by the chain. A missing allergen = the chain\'s data doesn\'t say.',
        '//            Cross-contamination is always possible in fast food kitchens.',
        '// url: the item\'s page on the chain\'s website, or its menu page when items have none.',
        '//',
        '// Chains with a fetcher in scripts/menus/sources/ are rewritten every night by',
        '// the "Update menus" workflow (node scripts/menus/update.mjs). Edit the others by hand.',
        '',
        'const menuData = [',
    ];
    for (const { chain, note, items } of chains) {
        lines.push(`    // ── ${chain} ${'─'.repeat(Math.max(3, 70 - chain.length))}`);
        if (note) lines.push(`    // ${note}`);
        for (const it of items) {
            const f = k => (it[k] === null || it[k] === undefined ? 'null' : String(it[k]));
            lines.push(
                `    { chain: ${JSON.stringify(chain)}, item: ${JSON.stringify(it.item)}, ` +
                `kcal: ${f('kcal')}, protein: ${f('protein')}, carbs: ${f('carbs')}, ` +
                `fat: ${f('fat')}, fibre: ${f('fibre')}, allergens: { ${Object.entries(it.allergens || {}).map(([k, v]) => `${k}: ${v}`).join(', ')} }, url: ${JSON.stringify(it.url ?? null)} },`
            );
        }
        lines.push('');
    }
    if (lines.at(-1) === '') lines.pop();
    lines.push('];', '');
    return lines.join('\n');
}

async function main() {
    const data = loadData();
    const fetched = new Set(SOURCES.map(s => s.chain));
    const chainOrder = [...new Set(data.map(d => d.chain))].filter(c => fetched.has(c));
    const byChain = new Map(chainOrder.map(c => [c, data.filter(d => d.chain === c).map(upgrade)]));
    const notes = new Map();
    const report = [];
    let failures = 0;

    for (const src of SOURCES) {
        if (only && src.chain !== only) continue;
        const previous = byChain.get(src.chain) || [];
        try {
            const rows = await src.fetchItems();
            const { items, dropped } = normalise(rows, previous);
            if (items.length < MIN_ITEMS) throw new Error(`only ${items.length} usable items (of ${rows.length})`);
            const before = new Map(previous.map(p => [p.item, JSON.stringify(p)]));
            const changed = items.filter(i => before.get(i.item) !== JSON.stringify({ chain: src.chain, ...i })).length;
            const removed = previous.filter(p => !items.some(i => i.item === p.item)).length;
            // No page of its own: link the chain's menu.
            for (const i of items) i.url ??= src.menu ?? src.source;
            byChain.set(src.chain, items.map(i => ({ chain: src.chain, ...i })));
            if (!chainOrder.includes(src.chain)) chainOrder.push(src.chain);
            notes.set(src.chain, `Source: ${src.source} (updated automatically)`);
            report.push(`| ${src.chain} | ✅ ${items.length} items | ${changed} new or changed, ${removed} gone, ${dropped} skipped |`);
        } catch (err) {
            failures++;
            // Same note as on success, so a failed night doesn't make a commit.
            notes.set(src.chain, `Source: ${src.source} (updated automatically)`);
            report.push(`| ${src.chain} | ❌ kept ${previous.length} old items | ${String(err.message).replace(/\|/g, '/')} |`);
        }
    }


    const out = render(chainOrder.map(c => ({
        chain: c,
        note: notes.get(c) ?? `Source: ${SOURCES.find(s => s.chain === c).source} (updated automatically)`,
        items: byChain.get(c).map(({ chain, ...rest }) => rest),
    })));

    const summary = ['| Restaurant | Result | Details |', '|---|---|---|', ...report].join('\n');
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Menu update\n\n${summary}\n`);
    }
    if (!dryRun) fs.writeFileSync(dataPath, out);
    // Fail the run only when every fetcher failed (something is badly wrong).
    if (failures && failures === SOURCES.filter(s => !only || s.chain === only).length) process.exit(1);
}

main();
