import { get, sanity, UA } from './scripts/menus/lib.mjs';
const head = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'follow' }); const t = await r.text(); return `${r.status} ${r.url} len=${t.length} title=${(t.match(/<title[^>]*>([^<]*)/i)||[])[1]}`; } catch (e) { return 'ERR ' + e.message; } };
const hrefs = async (u, re) => { try { const h = await get(u); return [...new Set(h.match(re) || [])].slice(0, 25); } catch (e) { return 'ERR ' + e.message; } };
// Nando's
const data = await get('https://www.nandos.ie/food/menu/page-data/index/page-data.json', { json: true });
const s = data.result.data.nandos.menu.sections;
const it = s[1].items[0]; console.log('Nandos', s[1].id, it.id, it.slug, it.subsection);
for (const u of [`https://www.nandos.ie/food/menu/${it.slug}/`, `https://www.nandos.ie/food/menu/${s[1].id.replace('section:','')}/${it.slug}/`, `https://www.nandos.ie/food/menu/item/${it.slug}/`, `https://www.nandos.ie/food/menu/page-data/${it.slug}/page-data.json`])
  console.log(u, await head(u));
console.log(await hrefs('https://www.nandos.ie/food/menu/', /"path":"[^"]+"|href="\/food\/[^"]+"/g));
try { const sm = await get('https://www.nandos.ie/food/menu/sitemap/sitemap-0.xml'); console.log('sitemap', sm.match(/<loc>[^<]+/g)?.slice(0, 15)); } catch (e) { console.log('sm', e.message); }
try { const sm = await get('https://www.nandos.ie/sitemap.xml'); console.log('sitemap2', sm.slice(0, 1500)); } catch (e) { console.log('sm2', e.message); }
// Leon
const l = await sanity('m6cxd6zv', 'production', '*[_type=="menuItem" && mainInformation.slug.current=="sausage-muffin"][0]{mainInformation{slug, "menuType": menuType->{_type, slug, name, title}, "sub": submenuType->{slug, name, title}}}');
console.log('Leon', JSON.stringify(l));
for (const u of ['https://leon.co/menu/breakfast/sausage-muffin', 'https://leon.co/menu/breakfast/sausage-muffin/', 'https://leon.co/menu/sausage-muffin', 'https://leon.co/menu/item/sausage-muffin'])
  console.log(u, await head(u));
console.log(await hrefs('https://leon.co/menu/breakfast/', /href="[^"]*\/menu\/[^"]+"/g));
// Supermac's, KFC, Domino's
console.log(await hrefs('https://supermacs.ie/', /href="https:\/\/supermacs\.ie\/[^"]*"/g));
console.log(await hrefs('https://www.kfc.ie/', /href="\/[^"]*"/g));
try { const k = await get('https://www.kfc.ie/menu'); const m = k.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s); console.log('kfc menu next', m ? m[1].slice(0, 300) : 'none', (m?.[1].match(/"(slug|url|seo[A-Za-z]*)":"[^"]+"/g) || []).slice(0, 30)); } catch (e) { console.log('kfc', e.message); }
for (const u of ['https://www.kfc.ie/menu', 'https://www.dominos.ie/', 'https://www.dominos.ie/menu-pizza'])
  console.log(u, await head(u));
