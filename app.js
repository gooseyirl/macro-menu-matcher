// app.js — the page: one restaurant at a time, its whole menu, narrowed by filters.

const chains = [...new Set(menuData.map(item => item.chain))].sort();
const STORE_KEY = 'mmm-state-v2';

const state = loadState();

function loadState() {
    try {
        const s = JSON.parse(localStorage.getItem(STORE_KEY));
        if (s && chains.includes(s.chain) && Array.isArray(s.filters)) return s;
    } catch { /* fresh start */ }
    return { chain: chains[0], filters: [] };
}

function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};
// URLs used by more than one item are a menu page, not the item's own page.
const sharedUrls = (() => {
    const seen = new Set(), shared = new Set();
    for (const i of menuData) { if (!i.url) continue; const k = i.chain + ' ' + i.url; if (seen.has(k)) shared.add(i.url); seen.add(k); }
    return shared;
})();
const list = keys => keys.map(k => ALLERGEN_NAMES[k]).join(', ');

// ── Restaurant picker ────────────────────────────────────────────────────────

const picker = document.getElementById('chain-picker');
chains.forEach(chain => {
    const label = el('label', 'chain-option');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'chain';
    input.value = chain;
    input.checked = chain === state.chain;
    input.addEventListener('change', () => {
        state.chain = chain;
        saveState();
        render();
    });
    label.append(input, el('span', '', chain));
    picker.appendChild(label);
});

// ── Filters ──────────────────────────────────────────────────────────────────

const filterList = document.getElementById('filter-list');
const addBtn = document.getElementById('add-btn');
const addMenu = document.getElementById('add-menu');

function setMenu(open) {
    addMenu.hidden = !open;
    addBtn.setAttribute('aria-expanded', String(open));
}

addBtn.addEventListener('click', () => {
    addMenu.querySelector('[data-add="allergens"]').hidden = state.filters.some(f => f.type === 'allergens');
    setMenu(addMenu.hidden);
    if (!addMenu.hidden) addMenu.querySelector('button:not([hidden])').focus();
});

addMenu.addEventListener('keydown', e => {
    if (e.key === 'Escape') { setMenu(false); addBtn.focus(); }
});

document.addEventListener('click', e => {
    if (!addMenu.hidden && !e.target.closest('.add-filter')) setMenu(false);
});

addMenu.querySelectorAll('[data-add]').forEach(btn => {
    btn.addEventListener('click', () => {
        const type = btn.dataset.add;
        state.filters.push(type === 'allergens'
            ? { type: 'allergens', avoid: [], strict: false }
            : { type: 'macro', macro: type, mode: 'max', value: null });
        setMenu(false);
        saveState();
        renderFilters();
        render();
        // put the cursor where the person types next
        const row = filterList.lastElementChild;
        (row.querySelector('input[type="number"]') || row.querySelector('.allergen-chip'))?.focus();
    });
});

document.getElementById('clear-btn').addEventListener('click', () => {
    state.filters = [];
    saveState();
    renderFilters();
    render();
    addBtn.focus();
});

function removeFilter(f) {
    state.filters.splice(state.filters.indexOf(f), 1);
    saveState();
    renderFilters();
    render();
    addBtn.focus();
}

function macroRow(f) {
    const { name, unit } = MACROS[f.macro];
    const row = el('div', 'filter-row macro-row');
    row.dataset.macro = f.macro;

    const mode = el('div', 'mode-toggle');
    mode.setAttribute('role', 'group');
    mode.setAttribute('aria-label', `${name}: max or min`);
    ['max', 'min'].forEach(m => {
        const b = el('button', 'mode-btn', m === 'max' ? 'Max' : 'Min');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(f.mode === m));
        b.addEventListener('click', () => {
            f.mode = m;
            mode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
            saveState();
            render();
        });
        mode.appendChild(b);
    });

    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.min = '0';
    input.step = 'any';
    input.className = 'amount';
    input.placeholder = f.macro === 'kcal' ? '600' : '30';
    input.setAttribute('aria-label', `${name} amount in ${unit === 'g' ? 'grams' : unit}`);
    if (f.value !== null) input.value = f.value;
    input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        f.value = Number.isFinite(v) && v >= 0 ? v : null;
        saveState();
        render();
    });

    row.append(el('span', 'filter-name', name), mode, input, el('span', 'unit', unit), removeButton(f, name));
    return row;
}

function allergenRow(f) {
    const row = el('div', 'filter-row allergen-row');
    const top = el('div', 'allergen-top');
    top.append(el('span', 'filter-name', 'Avoid'), removeButton(f, 'allergen'));
    row.appendChild(top);

    const chips = el('div', 'allergen-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Allergens to avoid');
    Object.entries(ALLERGEN_NAMES).forEach(([k, label]) => {
        const b = el('button', 'allergen-chip', label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(f.avoid.includes(k)));
        b.addEventListener('click', () => {
            const on = !f.avoid.includes(k);
            f.avoid = on ? [...f.avoid, k] : f.avoid.filter(x => x !== k);
            b.setAttribute('aria-pressed', String(on));
            saveState();
            render();
        });
        chips.appendChild(b);
    });
    row.appendChild(chips);

    const strict = el('label', 'strict');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = f.strict;
    box.addEventListener('change', () => { f.strict = box.checked; saveState(); render(); });
    strict.append(box, el('span', '', 'Also hide items that may contain them, or where we can\'t tell'));
    row.appendChild(strict);

    row.appendChild(el('p', 'allergen-warning',
        'Kitchens share fryers and surfaces, so no item is ever guaranteed free of an allergen. ' +
        'With a serious allergy, always check with the restaurant.'));
    return row;
}

function removeButton(f, name) {
    const b = el('button', 'remove-btn', '×');
    b.type = 'button';
    b.setAttribute('aria-label', `Remove ${name} filter`);
    b.addEventListener('click', () => removeFilter(f));
    return b;
}

function renderFilters() {
    filterList.replaceChildren(...state.filters.map(f => f.type === 'allergens' ? allergenRow(f) : macroRow(f)));
    document.getElementById('no-filters').hidden = state.filters.length > 0;
    document.getElementById('clear-btn').hidden = state.filters.length === 0;
}

// ── Results ──────────────────────────────────────────────────────────────────

function render() {
    const items = menuData.filter(i => i.chain === state.chain);
    const { clear, check } = applyFilters(items, state.filters);
    const shown = clear.length + check.length;
    const narrowed = state.filters.some(f => f.type === 'allergens' ? f.avoid.length : f.value !== null);

    document.getElementById('results-heading').textContent = narrowed
        ? `${state.chain}: ${shown} of ${items.length} items`
        : `${state.chain}: all ${items.length} items`;

    const withInfo = items.filter(hasAllergenInfo).length;
    const note = document.getElementById('chain-note');
    note.classList.toggle('none', withInfo === 0);
    note.textContent = withInfo === 0
        ? `⚠ We have no allergen information from ${state.chain}. Ask the restaurant before you order.`
        : withInfo < items.length
            ? `Allergens are from the restaurant's own information, for ${withInfo} of ${items.length} items. The rest say "No allergen info".`
            : `Allergens are from the restaurant's own information.`;

    const highlighted = new Set(state.filters.filter(f => f.type === 'macro' && f.value !== null).map(f => f.macro));
    const listEl = document.getElementById('results-list');
    listEl.replaceChildren();

    if (!shown) {
        listEl.appendChild(el('p', 'no-results', 'Nothing on this menu fits. Try changing a filter.'));
        return;
    }
    const group = (title, intro, rows) => {
        const g = el('div', 'item-group');
        if (title) g.appendChild(el('h3', '', title));
        if (intro) g.appendChild(el('p', 'group-intro', intro));
        rows.forEach(r => g.appendChild(itemCard(r, highlighted)));
        listEl.appendChild(g);
    };
    if (check.length) {
        if (clear.length) group(`Nothing you're avoiding listed (${clear.length})`, '', clear);
        group(`Check with staff first (${check.length})`,
            'These might have something you\'re avoiding: the restaurant says "may contain", or we can\'t tell from its information.', check);
    } else {
        group('', '', clear);
    }
}

function itemCard({ item, flags }, highlighted) {
    const card = el('article', 'result-item');
    card.appendChild(el('h4', 'item-name', item.item)); // names come from chain websites

    const macroRow = el('div', 'macros');
    Object.entries(MACROS).forEach(([key, { unit }]) => {
        const pill = el('div', 'macro-pill' + (highlighted.has(key) ? ' highlighted' : ''));
        const v = item[key];
        pill.append(el('span', 'value', v === null || v === undefined ? '–' : key === 'kcal' ? String(v) : v + unit), el('span', 'label', key));
        macroRow.appendChild(pill);
    });
    card.appendChild(macroRow);

    // Flags for what the person is avoiding come first, in words, not just colour.
    if (flags.may.length) card.appendChild(el('p', 'flag may', `⚠ May contain: ${list(flags.may)}`));
    if (flags.unknown.length) card.appendChild(el('p', 'flag unknown', `? Can't tell: ${list(flags.unknown)}. ${item.chain} doesn't say.`));

    const a = allergensOf(item);
    const keys = Object.keys(ALLERGEN_NAMES);
    const info = el('p', 'allergen-info');
    if (!hasAllergenInfo(item)) {
        info.classList.add('none');
        info.textContent = `No allergen info from ${item.chain} for this item.`;
    } else {
        const contains = keys.filter(k => a[k] === 2);
        const may = keys.filter(k => a[k] === 1);
        const unknown = keys.filter(k => a[k] === undefined);
        const none = keys.filter(k => a[k] === 0);
        const parts = [contains.length ? `Contains: ${list(contains)}.`
            : unknown.length ? `No ${list(none).toLowerCase()} listed.` : 'No allergens listed.'];
        if (may.length) parts.push(`May contain: ${list(may)}.`);
        if (unknown.length) parts.push(unknown.length > 6 ? `${item.chain} doesn't say about the other allergens.` : `Not stated: ${list(unknown)}.`);
        info.textContent = parts.join(' ');
    }
    card.appendChild(info);

    // Link to the item on the restaurant's site (or its menu when items have no page).
    if (/^https:\/\//.test(item.url || '')) {
        const shared = sharedUrls.has(item.url);
        const link = el('a', 'item-link', shared ? `See the menu on ${item.chain}'s website` : `View on ${item.chain}'s website`);
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.append(el('span', 'visually-hidden', ' (opens in a new tab)'));
        card.appendChild(link);
    }
    return card;
}

renderFilters();
render();
