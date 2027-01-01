import { get, sanity, UA } from './scripts/menus/lib.mjs';
const head = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'follow' }); const t = await r.text(); return `${r.status} ${r.url} len=${t.length} title=${(t.match(/<title[^>]*>([^<]*)/i)||[])[1]}`; } catch (e) { return 'ERR ' + e.message; } };
const show = (l, o) => console.log(l, JSON.stringify(o, null, 0).slice(0, 1500));
// BK
try {
  const d = await sanity('czqk28jt', 'prod_bk_ie', '*[_type=="item" && defined(nutrition.calories)][0..2]');
  for (const x of d) { show('BK keys', Object.keys(x)); show('BK', { id: x._id, name: x.name, slug: x.slug, internalName: x.internalName }); }
  const html = await get('https://www.burgerking.ie/menu');
  console.log('BK menu hrefs', [...new Set(html.match(/href="\/menu\/[^"]+"/g) || [])].slice(0, 15));
  console.log('BK item page', await head(`https://www.burgerking.ie/menu/item-${d[0]._id}`));
  const secs = await sanity('czqk28jt', 'prod_bk_ie', '*[_type=="section"][0..1]'); for (const s of secs) show('BK section', { id: s._id, name: s.name, keys: Object.keys(s) });
} catch (e) { console.log('BK err', e.message); }
// KFC
try {
  const html = await get('https://www.kfc.ie/nutrition-allergens');
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  const find = o => { if (!o || typeof o !== 'object') return null; if (o.id === 'nutrition_allergen_table') return o.data.children; for (const v of Object.values(o)) { const h = find(v); if (h) return h; } return null; };
  const t = find(JSON.parse(m[1]));
  show('KFC product keys', Object.keys(t.products[0])); show('KFC p0', { ...t.products[0], nutrition: undefined, allergens: undefined });
  const menu = await get('https://www.kfc.ie/menu');
  console.log('KFC menu hrefs', [...new Set(menu.match(/href="\/menu\/[^"]+"/g) || [])].slice(0, 20));
} catch (e) { console.log('KFC err', e.message); }
// Nando's
try {
  const data = await get('https://www.nandos.ie/food/menu/page-data/index/page-data.json', { json: true });
  const s = data.result.data.nandos.menu.sections;
  show('Nandos section keys', Object.keys(s[0])); show('Nandos section', { id: s[0].id, slug: s[0].slug, name: s[0].name, displayName: s[0].displayName });
  const it = s[0].items[0]; show('Nandos item keys', Object.keys(it)); show('Nandos item', { id: it.id, slug: it.slug, displayName: it.displayName, url: it.url, path: it.path });
  const html = await get('https://www.nandos.ie/food/menu/');
  console.log('Nandos hrefs', [...new Set(html.match(/href="\/food\/menu\/[^"]+"/g) || [])].slice(0, 20));
} catch (e) { console.log('Nandos err', e.message); }
// Leon
try {
  const d = await sanity('m6cxd6zv', 'production', '*[_type=="menuItem" && defined(nutritionInfo.kcal)][0..1]');
  for (const x of d) { show('Leon keys', Object.keys(x)); show('Leon', { id: x._id, slug: x.slug, main: x.mainInformation && Object.keys(x.mainInformation), mainSlug: x.mainInformation?.slug, name: x.mainInformation?.name }); }
  const html = await get('https://leon.co/menu/');
  console.log('Leon hrefs', [...new Set(html.match(/href="[^"]*\/menu\/[^"]+"/g) || [])].slice(0, 20));
} catch (e) { console.log('Leon err', e.message); }
// Supermac's, Domino's, Five Guys menus
for (const u of ['https://supermacs.ie/menu/', 'https://www.dominos.ie/menu', 'https://www.fiveguys.ie/menu', 'https://www.fiveguys.co.uk/menu/']) {
  console.log(u, await head(u));
  try { const h = await get(u); console.log(' hrefs', [...new Set(h.match(/href="[^"]*(menu|product)[^"]*"/gi) || [])].slice(0, 20)); } catch (e) { console.log(' err', e.message); }
}
