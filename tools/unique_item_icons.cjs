/* Fetch 5 candidate 16x16 sprites per unique item from cfahlgren1/pixel-search,
 * generate an interactive confirmation preview (new_texture/unique-items/preview.html),
 * and write/apply selected icons to js/data/unique-item-icons.js & js/data/unique-items.js.
 *
 * Usage:
 *   node tools/unique_item_icons.cjs fetch [--top 5] [--offline]
 *   node tools/unique_item_icons.cjs preview
 *   node tools/unique_item_icons.cjs apply --selection <path/to/unique-item-icon-selection.json>
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const REV = '9687c39d60881ba80208e671ba12ac216019b1d0';
const SPACE = 'https://huggingface.co/spaces/cfahlgren1/pixel-search';
const BASE = SPACE + '/resolve/' + REV + '/';
const ENGINE_SHA = '8ef6247b353f69d2f633491ffc1ca79b640e7e2a5b30e5d95a22287e5a652126';
const DEFAULT_OUT = path.join(ROOT, 'new_texture', 'unique-items');
const DEFAULT_CACHE = path.join(ROOT, 'tools', 'cache', 'pixel-search-data', REV);
const ITEMS_FILE = path.join(ROOT, 'js', 'data', 'unique-items.js');
const ICONS_OUT = path.join(ROOT, 'js', 'data', 'unique-item-icons.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const writeJson = (file, obj) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n'); };
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function safeFile(base, relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) {
    throw Error('Unsafe relative path: ' + relative);
  }
  const full = path.resolve(base, relative);
  if (!full.startsWith(path.resolve(base) + path.sep)) throw Error('Path escapes base: ' + relative);
  return full;
}

function crc32(b) {
  let c = 0xffffffff;
  for (const n of b) {
    c ^= n;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(name, data) {
  const tag = Buffer.from(name), size = Buffer.alloc(4), crc = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])));
  return Buffer.concat([size, tag, data, crc]);
}
function png(rgba) {
  if (rgba.length !== 1024) throw Error('Expected 16x16 RGBA');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(16, 0);
  header.writeUInt32BE(16, 4);
  header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc(16 * 65);
  for (let y = 0; y < 16; y++) rgba.copy(rows, y * 65 + 1, y * 64, (y + 1) * 64);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
function rowsOf(rgba) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,-/:;<=>?@[]^_`{|}~';
  const colors = new Map(), pal = {}, rows = [];
  for (let y = 0; y < 16; y++) {
    let row = '';
    for (let x = 0; x < 16; x++) {
      const i = (y * 16 + x) * 4;
      if (!rgba[i + 3]) { row += '.'; continue; }
      const color = '#' + rgba.subarray(i, i + 3).toString('hex');
      if (!colors.has(color)) {
        const c = alphabet[colors.size];
        if (!c) return null;
        colors.set(color, c);
        pal[c] = color;
      }
      row += colors.get(color);
    }
    rows.push(row);
  }
  return { pal, rows };
}

function loadUniqueItems() {
  const G = {};
  const ctx = vm.createContext({ G, Object, Array, Map, Set, Math });
  vm.runInContext(fs.readFileSync(ITEMS_FILE, 'utf8'), ctx, { filename: 'unique-items.js' });
  return { items: G.UNIQUE_ITEMS, tags: G.UNIQUE_ITEM_TAGS };
}

function loadExistingPixelSprites() {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'ui', 'icons.js'), 'utf8');
  const set = new Set();
  for (const m of src.matchAll(/"pixel:(\d+)"/g)) set.add(Number(m[1]));
  return set;
}

async function download(relative, o, expectedHash) {
  const target = safeFile(o.cache, relative);
  const metadata = target + '.sha256';
  if (fs.existsSync(target)) {
    const bytes = fs.readFileSync(target), digest = hash(bytes);
    if (expectedHash ? digest === expectedHash : fs.existsSync(metadata) && fs.readFileSync(metadata, 'utf8').trim() === digest) {
      return bytes;
    }
    if (o.offline) throw Error('Cache checksum mismatch: ' + relative);
  }
  if (o.offline) throw Error('Offline cache missing: ' + relative);
  let failure;
  for (let retry = 0; retry < 3; retry++) {
    try {
      const res = await fetch(BASE + relative, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw Error('HTTP ' + res.status);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length > 64 * 1024 * 1024) throw Error('File exceeds 64 MiB');
      const digest = hash(bytes);
      if (expectedHash && digest !== expectedHash) throw Error('Pinned source checksum mismatch');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
      fs.writeFileSync(metadata, digest + '\n');
      return bytes;
    } catch (e) {
      failure = e;
      if (retry < 2) await sleep(750 * (retry + 1));
    }
  }
  throw Error(relative + ': ' + failure.message);
}

async function openIndex(o) {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Requires Node.js 24+');
  await download('src/lib/search/engine.ts', o, ENGINE_SHA);
  const { SearchEngine } = await import(pathToFileURL(safeFile(o.cache, 'src/lib/search/engine.ts')).href);
  const names = ['manifest.json', 'subjects.txt.z', 'terms-a.txt.z', 'freq-a.bin.z', 'vec-s.bin', 'vec-a.bin', 'catalog-subjects.bin.z', 'catalog-captions.bin.z', 'terms-b.txt.z', 'vec-b.bin', 'palette.bin.z'];
  const entries = await Promise.all(names.map(async name => {
    const bytes = await download('static/data/' + name, o);
    return [name, name.endsWith('.z') ? zlib.gunzipSync(bytes) : bytes];
  }));
  const data = Object.fromEntries(entries);
  const manifest = JSON.parse(data['manifest.json']);
  const lines = name => data[name].toString('utf8').split('\n');
  const i8 = name => new Int8Array(Uint8Array.from(data[name]).buffer);
  const u32 = name => { const b = data[name]; return Uint32Array.from({ length: b.length / 4 }, (_, i) => b.readUInt32LE(i * 4)); };
  const engine = new SearchEngine({
    dims: manifest.dims,
    subjects: lines('subjects.txt.z'),
    termsA: lines('terms-a.txt.z'),
    freqA: Uint8Array.from(data['freq-a.bin.z']),
    vecA: i8('vec-a.bin'),
    vecS: i8('vec-s.bin')
  });
  engine.setCatalog(u32('catalog-subjects.bin.z'));
  engine.setCaptions(Uint8Array.from(data['catalog-captions.bin.z']));
  engine.setGeneralVocabulary(lines('terms-b.txt.z'), i8('vec-b.bin'));
  const palette = data['palette.bin.z'];
  const pageCache = new Map();
  async function rgba(sprite) {
    const page = Math.floor(sprite / manifest.page_sprites);
    const count = Math.min(manifest.page_sprites, manifest.catalog_sprites - page * manifest.page_sprites);
    const local = sprite % manifest.page_sprites;
    if (!pageCache.has(page)) {
      const bytes = zlib.gunzipSync(await download('static/data/pages/' + page + '.bin.z', o));
      const starts = [count];
      for (let i = 0; i < count; i++) starts.push(starts[i] + bytes[i] * 2);
      pageCache.set(page, { bytes, starts });
      if (pageCache.size > 128) pageCache.delete(pageCache.keys().next().value);
    }
    const { bytes, starts } = pageCache.get(page);
    const out = Buffer.alloc(1024);
    for (let i = 0; i < 256; i++) {
      const color = bytes[starts[count] + local * 256 + i];
      const token = bytes.readUInt16LE(starts[local] + color * 2);
      if (!token) continue;
      out[i * 4] = palette[token * 3];
      out[i * 4 + 1] = palette[token * 3 + 1];
      out[i * 4 + 2] = palette[token * 3 + 2];
      out[i * 4 + 3] = 255;
    }
    if (!out.some((v, i) => i % 4 === 3 && v)) return null;
    return out;
  }
  return { engine, rgba, manifest };
}

function writePreview(o, m, tagDefs) {
  const sections = m.entries.map(e => {
    const tagChips = (e.tags || []).map(k => `<span class="tag">${esc(tagDefs[k]?.zh || k)}</span>`).join('');
    const cards = e.candidates.map((c, idx) => `
      <label>
        <input type="radio" name="${esc(e.id)}" value="${c.sprite}" ${c.sprite === e.proposed ? 'checked' : ''}>
        <img src="${esc(c.file)}" alt="${esc(c.subject)}">
        <b>#${idx + 1} · ${c.sprite}</b>
        <span class="subj">${esc(c.subject)}</span>
        <span class="cap">${esc(c.caption)}</span>
        <a target="_blank" rel="noreferrer" href="${esc(SPACE + '?q=' + encodeURIComponent(c.subject))}">Pixel Search</a>
      </label>`).join('');
    return `
      <section data-id="${esc(e.id)}" data-tags="${esc((e.tags || []).join(','))}">
        <div class="head">
          <h2><code>${esc(e.code)}</code> ${esc(e.zh)} <small>${esc(e.en)} · ${esc(e.id)}</small></h2>
          <div class="tags">${tagChips}</div>
        </div>
        <p class="desc">${esc(e.descZh)} <span class="q">检索词：<code>${esc(e.query)}</code></span></p>
        <div class="choices">${cards}</div>
      </section>`;
  }).join('\n');

  const tagOptions = Object.entries(tagDefs).map(([k, v]) => `<option value="${esc(k)}">${esc(v.zh)} (${esc(v.en)})</option>`).join('');
  const data = JSON.stringify({ schema: 1, revision: REV, entries: m.entries.map(e => ({ id: e.id, code: e.code, proposed: e.proposed })) }).replaceAll('<', '\\u003c');
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>98 件唯一道具 · 候选像素贴图确认（每件 5 选 1）</title>
<style>
  body{margin:20px;background:#11192a;color:#e3eeff;font:14px/1.55 system-ui}
  header{position:sticky;top:0;z-index:5;background:#11192af6;border:1px solid #355078;border-radius:12px;padding:14px 18px;margin-bottom:16px}
  header h1{margin:0 0 6px;font-size:20px}
  .bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}
  input[type=search],select{padding:8px 12px;background:#1e2c45;color:#fff;border:1px solid #52739e;border-radius:8px;font:inherit}
  input[type=search]{min-width:260px;flex:1}
  button{padding:9px 14px;background:#6fd5e8;color:#0e1d30;font-weight:700;border:0;border-radius:8px;cursor:pointer}
  button:hover{filter:brightness(1.08)}
  section{border-bottom:1px solid #2a3c58;padding:16px 0}
  .head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
  h2{margin:0;font-size:16px}
  h2 code{background:#223859;color:#8ee7ff;padding:2px 6px;border-radius:5px;margin-right:4px}
  small{color:#92abc9;font-size:12px;font-weight:400}
  .tags{display:flex;gap:6px;flex-wrap:wrap}
  .tag{font-size:11px;padding:2px 8px;border-radius:999px;background:#1d3550;border:1px solid #4875a3;color:#c9e8ff}
  .desc{margin:6px 0 10px;color:#c7dbf0}
  .q{margin-left:10px;color:#8aa4c4;font-size:12px}
  .choices{display:grid;grid-template-columns:repeat(5,minmax(140px,1fr));gap:10px}
  @media(max-width:860px){.choices{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}}
  label{background:#1b2840;border:2px solid transparent;border-radius:10px;padding:10px;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;text-align:center}
  label:has(input:checked){border-color:#6de6d8;background:#1e364f;box-shadow:0 0 14px #6de6d833}
  label img{width:64px;height:64px;image-rendering:pixelated;background:repeating-conic-gradient(#121a2a 0% 25%,#26344d 0% 50%) 0/16px 16px;border-radius:6px}
  .subj{font-size:12px;color:#d6e9ff;font-weight:600}
  .cap{font-size:11px;color:#93adc9;line-height:1.35}
  a{font-size:11px;color:#8cd8ff}
  [hidden]{display:none}
</style></head><body>
<header>
  <h1>98 件唯一道具 · 候选像素贴图确认（每件 5 选 1）</h1>
  <p style="margin:0;color:#9db8d6">数据来源：<code>cfahlgren1/pixel-search</code>（CC0-1.0）。当前默认选中第 1 张唯一候选并已自动写入游戏；如需替换，点选心仪贴图后导出 JSON，再运行 <code>node tools/unique_item_icons.cjs apply --selection unique-item-icon-selection.json</code> 即可一键同步。</p>
  <div class="bar">
    <input id="filter" type="search" placeholder="按编号、中文名、英文名、效果、检索词筛选…">
    <select id="tag"><option value="">全部标签</option>${tagOptions}</select>
    <button id="export">导出选择 JSON</button>
    <output id="count">${m.entries.length} / ${m.entries.length} 项</output>
  </div>
</header>
${sections}
<script>
const meta=${data};
const filterEl=document.getElementById('filter'),tagEl=document.getElementById('tag'),countEl=document.getElementById('count');
function applyFilter(){
  const q=filterEl.value.trim().toLowerCase(),t=tagEl.value;
  let n=0;
  for(const s of document.querySelectorAll('section')){
    const tags=(s.dataset.tags||'').split(',');
    const show=(!t||tags.includes(t))&&(!q||s.textContent.toLowerCase().includes(q));
    s.hidden=!show;if(show)n++;
  }
  countEl.textContent=n+' / '+meta.entries.length+' 项';
}
filterEl.oninput=applyFilter;tagEl.onchange=applyFilter;
document.getElementById('export').onclick=()=>{
  const out={schema:1,revision:meta.revision,selections:{}};
  for(const s of document.querySelectorAll('section')){
    const r=s.querySelector('input:checked');
    if(r)out.selections[s.dataset.id]=Number(r.value);
  }
  const blob=new Blob([JSON.stringify(out,null,2)+'\\n'],{type:'application/json'});
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download='unique-item-icon-selection.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(u),1000);
};
</script></body></html>`;
  fs.writeFileSync(path.join(o.out, 'preview.html'), html);
}

async function writeGameIcons(o, m, selections) {
  const { rgba } = await openIndex(o);
  const defs = {};
  const spriteById = {};
  for (const e of m.entries) {
    const chosen = selections[e.id] ?? e.proposed;
    if (!Number.isSafeInteger(chosen)) throw Error('Missing sprite selection for ' + e.id);
    const pixels = await rgba(chosen);
    if (!pixels) throw Error('Empty sprite #' + chosen + ' for ' + e.id);
    const def = rowsOf(pixels);
    if (!def) throw Error('Too many colors in sprite #' + chosen + ' for ' + e.id);
    defs['pixel:' + chosen] = def;
    spriteById[e.id] = 'pixel:' + chosen;
  }
  // Write js/data/unique-item-icons.js
  const iconJs = `/* Generated by tools/unique_item_icons.cjs from cfahlgren1/pixel-search (CC0-1.0). */\n`
    + `G.UNIQUE_ITEM_ICONS = ${JSON.stringify(defs)};\n`
    + `if (G.Icons && G.Icons.UI) { for (const [k, v] of Object.entries(G.UNIQUE_ITEM_ICONS)) if (!G.Icons.UI[k]) G.Icons.UI[k] = v; }\n`;
  fs.writeFileSync(ICONS_OUT, iconJs);

  // Update icon strings in js/data/unique-items.js (matching after the tags [...] array and query string)
  let src = fs.readFileSync(ITEMS_FILE, 'utf8');
  for (const [id, iconKey] of Object.entries(spriteById)) {
    const re = new RegExp(`(\\['[AS]\\d+','${id}'[\\s\\S]*?\\[[^\\]]*\\],'[^']*',)'([^']+)'(\\]\\s*,?)`);
    if (!re.test(src)) throw Error('Could not patch icon for ' + id + ' in unique-items.js');
    src = src.replace(re, `$1'${iconKey}'$3`);
  }
  fs.writeFileSync(ITEMS_FILE, src);
  console.log(`Applied ${Object.keys(spriteById).length} unique item pixel icons -> js/data/unique-item-icons.js & js/data/unique-items.js`);
}

async function cmdFetch(o) {
  const { items, tags } = loadUniqueItems();
  const existingSprites = loadExistingPixelSprites();
  const { engine, rgba } = await openIndex(o);
  const usedSpriteIds = new Set(existingSprites);
  const usedRgba = new Set();
  const entries = [];

  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const queries = [it.query, ...it.query.split(/\s+/).filter(w => w.length > 2).reverse(), 'gem', 'item'];
    const candidates = [];
    const localSeen = new Set();

    for (const q of queries) {
      if (candidates.length >= o.top) break;
      const res = engine.search(q, 160, false);
      for (const sprite of res.sprites) {
        if (candidates.length >= o.top) break;
        const pixels = await rgba(sprite);
        if (!pixels) continue;
        const def = rowsOf(pixels);
        if (!def) continue;
        const digest = hash(pixels);
        if (localSeen.has(digest)) continue;
        // Guarantee the #1 proposed candidate is globally unique across all existing + new items.
        if (candidates.length === 0 && (usedSpriteIds.has(sprite) || usedRgba.has(digest))) continue;
        localSeen.add(digest);
        const file = `candidates/${it.id}/${sprite}.png`;
        const full = safeFile(o.out, file);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        const bytes = png(pixels);
        fs.writeFileSync(full, bytes);
        candidates.push({
          sprite,
          subject: engine.subjectOf(sprite),
          caption: engine.caption(sprite),
          file,
          sha256: hash(bytes),
          rgbaSha256: digest,
          queryUsed: q
        });
      }
    }
    if (candidates.length < o.top) throw Error(`Only found ${candidates.length}/${o.top} candidates for ${it.id} (${it.query})`);
    const proposed = candidates[0].sprite;
    usedSpriteIds.add(proposed);
    usedRgba.add(candidates[0].rgbaSha256);
    entries.push({
      code: it.code, id: it.id, zh: it.zh, en: it.en, descZh: it.descZh,
      tags: it.tags, query: it.query, proposed, candidates
    });
    if ((idx + 1) % 10 === 0 || idx + 1 === items.length) {
      console.log(`[${idx + 1}/${items.length}] ${it.code} ${it.id}: #${proposed} (${candidates[0].subject})`);
    }
  }

  const manifest = { schema: 1, source: SPACE, dataset: 'Angais/pixel-art-atlas-1.4m', license: 'CC0-1.0', revision: REV, entries };
  writeJson(path.join(o.out, 'manifest.json'), manifest);
  const selections = Object.fromEntries(entries.map(e => [e.id, e.proposed]));
  writeJson(path.join(o.out, 'proposed-selection.json'), { schema: 1, revision: REV, selections });
  writePreview(o, manifest, tags);
  await writeGameIcons(o, manifest, selections);
  console.log(`Done! Interactive 5-pick confirmation page: ${path.join(o.out, 'preview.html')}`);
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args.shift() || 'fetch';
  const o = { out: DEFAULT_OUT, cache: DEFAULT_CACHE, top: 5, offline: false, selection: null };
  while (args.length) {
    const k = args.shift();
    if (k === '--offline') o.offline = true;
    else if (k === '--top') o.top = Number(args.shift());
    else if (k === '--out') o.out = path.resolve(args.shift());
    else if (k === '--cache') o.cache = path.resolve(args.shift());
    else if (k === '--selection') o.selection = path.resolve(args.shift());
    else throw Error('Unknown arg: ' + k);
  }
  if (cmd === 'fetch') {
    await cmdFetch(o);
  } else if (cmd === 'preview') {
    const { tags } = loadUniqueItems();
    writePreview(o, readJson(path.join(o.out, 'manifest.json')), tags);
    console.log('Preview written:', path.join(o.out, 'preview.html'));
  } else if (cmd === 'apply') {
    if (!o.selection) throw Error('apply requires --selection <json>');
    const m = readJson(path.join(o.out, 'manifest.json'));
    const sel = readJson(o.selection);
    await writeGameIcons(o, m, sel.selections || sel);
  } else {
    console.log('Usage: node tools/unique_item_icons.cjs fetch|preview|apply [--top 5] [--selection PATH]');
  }
}

if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
