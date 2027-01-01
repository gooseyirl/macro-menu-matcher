// Shared helpers for the nightly menu update.

export const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

// fetch with 3 tries (a site's brief 5xx or a network blip shouldn't cost a night)
export async function fetchRetry(url, options = {}, tries = 3) {
    for (let i = 1; ; i++) {
        try {
            const res = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeout ?? 60_000) });
            if (res.status >= 500 && i < tries) throw new Error(`HTTP ${res.status}`);
            if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
            return res;
        } catch (err) {
            if (i >= tries || /for http/.test(err.message)) throw err;
            await new Promise(r => setTimeout(r, 10_000 * i));
        }
    }
}

export async function get(url, { json = false, headers = {} } = {}) {
    const res = await fetchRetry(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'en-IE,en;q=0.9', ...headers },
    });
    return json ? res.json() : res.text();
}

// Public Sanity CMS query (used by Burger King and Leon).
export async function sanity(project, dataset, query) {
    const url = `https://${project}.apicdn.sanity.io/v1/data/query/${dataset}?query=${encodeURIComponent(query)}`;
    const body = await get(url, { json: true });
    if (body.error) throw new Error(`Sanity error: ${JSON.stringify(body.error)}`);
    return body.result;
}

// "12.30" / "49.7 0" / "Trace" / "<0.5" -> number (Trace and blanks -> 0)
export function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const s = String(v).replace(/\s+/g, '').replace(',', '.');
    if (/^(trace|tr|-|–|)$/i.test(s)) return 0;
    const n = parseFloat(s.replace(/^</, ''));
    return Number.isFinite(n) ? n : null;
}

export function cleanName(name) {
    return String(name)
        .replace(/[®™]/g, '')
        .replace(/\u200b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export function decodeHtml(s) {
    return s
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&#0?38;/g, '&')
        .replace(/&#8217;|&rsquo;|&#x27;|&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
}

// Downloads a PDF and returns its text laid out like the page (needs
// pdftotext from poppler-utils). Pages are separated by "\f".
export async function pdfText(url) {
    const { execFileSync } = await import('node:child_process');
    const res = await fetchRetry(url, { headers: { 'User-Agent': UA }, timeout: 120_000 });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error(`not a PDF: ${url}`);
    return execFileSync('pdftotext', ['-layout', '-', '-'], { input: buf, maxBuffer: 64 << 20 }).toString();
}

// Numbers at the end of a text line: "Reg FRIES  4670 1122 66 ..." -> { label, nums }
const NUM = String.raw`(?:<\s?)?\d+(?:\.\d+)?`;
export function splitRow(line) {
    const m = line.match(new RegExp(String.raw`^\s*(.*?\S)?\s+((?:${NUM}\s+)*${NUM})\s*$`));
    if (!m) return null;
    const nums = m[2].replace(/<\s+/g, '<').trim().split(/\s+/);
    return { label: (m[1] || '').trim(), nums };
}

// Downloads a PDF and returns pdftotext's -bbox HTML (every word with its box).
export async function pdfBbox(url) {
    const { execFileSync } = await import('node:child_process');
    const res = await fetchRetry(url, { headers: { 'User-Agent': UA }, timeout: 120_000 });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.subarray(0, 5).toString() !== '%PDF-') throw new Error(`not a PDF: ${url}`);
    return execFileSync('pdftotext', ['-bbox', '-', '-'], { input: buf, maxBuffer: 64 << 20 }).toString();
}
