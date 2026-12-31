// McDonald's Ireland: the nutrition calculator's own API. The site sits behind
// bot protection, so this runs inside a real (headless) Chrome via
// playwright-core and fetches from the page, like scripts/fetch-mcdonalds.js.
export const chain = "McDonald's";
export const source = 'https://www.mcdonalds.com/ie/en-ie/good-to-know/nutrition-calculator.html';

export async function fetchItems() {
    let chromium;
    try {
        ({ chromium } = await import('playwright-core'));
    } catch {
        throw new Error('playwright-core is not installed');
    }
    const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
        headless: true,
    });
    try {
        const page = await browser.newPage({ locale: 'en-IE' });
        const res = await page.goto(source, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        if (!res || res.status() >= 400) throw new Error(`HTTP ${res?.status()} for ${source}`);
        await page.waitForSelector('[data-product-collection-api]', { timeout: 30_000 });
        return await page.evaluate(async () => {
            const el = document.querySelector('[data-product-collection-api]');
            const d = el.dataset;
            const ids = [...new Set(JSON.parse(d.productData).categoryList.flatMap(c => c.productId))];
            const out = [];
            for (const id of ids) {
                const url = `${d.productApiUrl || '/dnaapp/itemDetails'}?country=${d.country || 'ie'}` +
                    `&language=${d.siteLanguage || 'en'}&showLiveData=true&item=${id}`;
                const r = await fetch(url);
                if (!r.ok) continue;
                const item = (await r.json()).item;
                if (!item || /^(1|yes|true)$/i.test(String(item.do_not_show ?? ''))) continue;
                const allergen = typeof item.item_allergen === 'string' ? item.item_allergen : '';
                const nut = item?.nutrient_facts?.nutrient || [];
                const v = key => {
                    const n = nut.find(x => x.nutrient_name_id === key);
                    return n ? n.value : null;
                };
                out.push({
                    item: item?.item_marketing_name || item?.item_name,
                    kcal: v('energy_kcal'),
                    protein: v('protein'),
                    carbs: v('carbohydrate'),
                    fat: v('fat'),
                    fibre: v('fibre'),
                    glutenFree: allergen
                        ? !/gluten|wheat|barley|rye|oat|spelt/i.test(allergen)
                        : undefined,
                });
            }
            return out;
        });
    } finally {
        await browser.close();
    }
}
