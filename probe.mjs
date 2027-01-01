import { get, UA } from './scripts/menus/lib.mjs';
const head = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'follow' }); const t = await r.text(); return `${r.status} ${r.url} len=${t.length} title=${(t.match(/<title[^>]*>([^<]*)/i)||[])[1]}`; } catch (e) { return 'ERR ' + e.message; } };
try { const sm = await get('https://www.nandos.ie/IE/rp-sitemap.xml'); const locs = sm.match(/<loc>[^<]+/g) || []; console.log('nandos locs', locs.length, locs.filter(l => /menu|food/.test(l)).slice(0, 40)); } catch (e) { console.log(e.message); }
const k = await get('https://www.kfc.ie/our-menu');
console.log('kfc', [...new Set(k.match(/href="\/our-menu\/[^"]+"/g) || [])]);
const k2 = await get('https://www.kfc.ie/our-menu/burgers');
console.log('kfc burgers', [...new Set(k2.match(/href="\/[^"]*"/g) || [])].filter(h => /menu|product|burger/.test(h)).slice(0, 30));
const sf = await get('https://supermacs.ie/supermacs-food/');
console.log('supermacs', [...new Set(sf.match(/href="https:\/\/supermacs\.ie\/[^"]*"/g) || [])].slice(10, 60));
const fg = await get('https://www.fiveguys.ie/menu/burgers/');
console.log('fg', [...new Set(fg.match(/href="https:\/\/www\.fiveguys\.ie\/menu\/[^"]*"/g) || [])]);
