#!/usr/bin/env node
/*
  iCloud-Videos holen
  ===================
  Lädt die VIDEOS aus deinen geteilten iCloud-Alben (Link "icloud" je Konzert
  in data.js, jedes Konzert hat sein eigenes Album) in den Ordner
  videos/<konzert-id>/ und schreibt die Datei icloud-videos.js, die die Seite
  automatisch einliest. Fotos im Album werden NICHT übernommen.

  Voraussetzungen:
    - Node.js 18 oder neuer (keine weiteren Pakete nötig)
    - Das Album muss als "Öffentliche Website" freigegeben sein
      (Fotos-App → geteiltes Album → Personen-Symbol → "Öffentliche Website").
      Der Link sieht dann so aus: https://www.icloud.com/sharedalbum/#B0aG...

  Aufruf (im Ordner der Seite):
    node icloud-videos.mjs               alle Konzerte
    node icloud-videos.mjs <konzert-id>  nur ein Konzert
    node icloud-videos.mjs --video 720   maximale Qualität (Standard 1080p)
    node icloud-videos.mjs --pruefen <album-link>  nur anzeigen, was im Album ist

  Bereits geladene Videos werden übersprungen, du kannst es also beliebig oft
  laufen lassen. Was du aus dem Album löschst, verschwindet auch hier.
  Auf GitHub läuft das automatisch jede Nacht (.github/workflows/seite.yml).
*/
import { readFile, writeFile, mkdir, access, readdir, unlink, rename } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const VIDEO_DIR = join(ROOT, 'videos');
const MANIFEST = join(ROOT, 'icloud-videos.js');
// Nur für Tests: anderen Server statt iCloud verwenden
const HOST_OVERRIDE = process.env.ICLOUD_TEST_HOST;

const args = process.argv.slice(2);
let maxVideo = 1080;
const vi = args.indexOf('--video');
if (vi >= 0) { maxVideo = parseInt(args[vi + 1]) || maxVideo; args.splice(vi, 2); }
const only = args[0];

// ---------- data.js einlesen ----------
async function loadArchiv() {
  const code = await readFile(join(ROOT, 'data.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { filename: 'data.js' });
  return sandbox.window.ARCHIV;
}

async function loadManifest() {
  try {
    const sandbox = { window: {} };
    vm.runInNewContext(await readFile(MANIFEST, 'utf8'), sandbox);
    return sandbox.window.ICLOUD_VIDEOS || {};
  } catch { return {}; }
}

// ---------- iCloud-API für geteilte Alben ----------
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const b62 = s => [...s].reduce((n, c) => n * 62 + B62.indexOf(c), 0);

function tokenFrom(url) {
  // Neuere Links enthalten auch _ und -, z. B. #D1hv30QMEo_m2Bc_...
  const m = String(url || '').match(/#([\w-]+)/);
  return m ? m[1] : null;
}

function startHost(token) {
  if (HOST_OVERRIDE) return HOST_OVERRIDE;
  const part = token[0] === 'A' ? b62(token[1]) : b62(token.slice(1, 3));
  return `p${String(part).padStart(2, '0')}-sharedstreams.icloud.com`;
}

const FALLBACK_HOST = 'p23-sharedstreams.icloud.com';
const base = host => (HOST_OVERRIDE ? 'http://' : 'https://') + host;

async function post(host, token, endpoint, body) {
  for (let i = 0; i < 4; i++) {
    let res;
    try {
      res = await fetch(`${base(host)}/${token}/sharedstreams/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', Origin: 'https://www.icloud.com' },
        body: JSON.stringify(body),
      });
    } catch (e) {
      // Berechneter Server nicht erreichbar (z. B. bei neuen Link-Formaten):
      // über einen Standard-Server gehen, iCloud leitet dann weiter
      if (HOST_OVERRIDE || host === FALLBACK_HOST) throw e;
      host = FALLBACK_HOST;
      continue;
    }
    if (res.status === 330) {
      // iCloud sagt uns, auf welchem Server das Album liegt
      const j = await res.json().catch(() => ({}));
      host = res.headers.get('x-apple-mme-host') || j['X-Apple-MMe-Host'];
      if (!host) throw new Error('Umleitung ohne Zielserver');
      continue;
    }
    if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`);
    return { host, data: await res.json() };
  }
  throw new Error('zu viele Umleitungen');
}

const derivs = p => Object.entries(p.derivatives || {})
  .map(([key, d]) => ({ key, ...d, width: +d.width || 0, height: +d.height || 0 }))
  .filter(d => d.checksum);

// Beste Qualität bis maxVideo (z. B. 1080p), dazu das Vorschaubild
function pickVideo(p) {
  const all = derivs(p);
  const poster = all.find(d => /poster/i.test(d.key)) || null;
  const vs = all.filter(d => d !== poster).map(d => ({ ...d, h: Math.min(d.width, d.height) || parseInt(d.key) || 0 }));
  if (!vs.length) return null;
  const fit = vs.filter(d => d.h <= maxVideo * 1.05).sort((a, b) => b.h - a.h);
  return { video: fit[0] || vs.sort((a, b) => a.h - b.h)[0], poster };
}

async function fetchAlbum(token) {
  let { host, data: stream } = await post(startHost(token), token, 'webstream', { streamCtag: null });
  const all = stream.photos || [];
  const items = [];
  for (const p of all) {
    if (p.mediaAssetType !== 'video') continue; // Fotos werden nicht übernommen
    const v = pickVideo(p);
    if (v) items.push({ guid: p.photoGuid, date: p.dateCreated || p.batchDateCreated || '', d: v.video, poster: v.poster });
  }
  items.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // Download-Adressen holen (in Paketen, iCloud mag keine riesigen Anfragen)
  const urls = {};
  for (let i = 0; i < items.length; i += 25) {
    const r = await post(host, token, 'webasseturls', { photoGuids: items.slice(i, i + 25).map(p => p.guid) });
    host = r.host;
    for (const [checksum, it] of Object.entries(r.data.items || {})) {
      const scheme = r.data.locations?.[it.url_location]?.scheme || 'https';
      urls[checksum] = `${scheme}://${it.url_location}${it.url_path}`;
    }
  }
  for (const it of items) { it.url = urls[it.d.checksum]; it.posterUrl = it.poster && urls[it.poster.checksum]; }
  return { title: stream.streamName || '', skipped: all.length - items.length, items: items.filter(it => it.url) };
}

const exists = f => access(f).then(() => true, () => false);

// Erst in eine .part-Datei schreiben, dann umbenennen: abgebrochene Downloads bleiben nicht halb liegen
async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Download HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file + '.part'));
  await rename(file + '.part', file);
}

const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';

// ---------- Nur prüfen: node icloud-videos.mjs --pruefen <album-link> ----------
if (args[0] === '--pruefen') {
  const token = tokenFrom(args[1]);
  if (!token) { console.log('Kein gültiger Album-Link (er muss einen #Code enthalten).'); process.exit(1); }
  const { data } = await post(startHost(token), token, 'webstream', { streamCtag: null });
  const all = data.photos || [];
  const vids = all.filter(p => p.mediaAssetType === 'video');
  const dates = all.map(p => p.dateCreated || p.batchDateCreated).filter(Boolean).sort();
  console.log(`Album:   ${data.streamName || '(ohne Namen)'}`);
  console.log(`Von:     ${[data.userFirstName, data.userLastName].filter(Boolean).join(' ') || '–'}`);
  console.log(`Inhalt:  ${vids.length} Videos, ${all.length - vids.length} Fotos`);
  if (dates.length) console.log(`Datum:   ${dates[0].slice(0, 10)} bis ${dates.at(-1).slice(0, 10)}`);
  for (const [i, v] of vids.entries()) {
    const best = pickVideo(v);
    console.log(`  Video ${i + 1}: ${(v.dateCreated || '').replace('T', ' ').slice(0, 16)}  ${best ? best.video.key + ', ' + mb(+best.video.fileSize || 0) : '–'}`);
  }
  // Abspiel-Test: Link des ersten Videos holen und so abrufen, wie es die Seite täte
  if (vids.length && args.includes('--abspieltest')) {
    const best = pickVideo(vids[0]);
    const { data: u } = await post(startHost(token), token, 'webasseturls', { photoGuids: [vids[0].photoGuid] });
    const it = u.items?.[best.video.checksum];
    if (!it) { console.log('Abspieltest: kein Link erhalten'); process.exit(1); }
    const url = `https://${it.url_location}${it.url_path}`;
    const q = new URL(url).searchParams;
    console.log(`\nAbspieltest Video 1:`);
    console.log(`  Server:     ${it.url_location}`);
    console.log(`  Parameter:  ${[...q.keys()].join(', ')}`);
    const e = Number(q.get('e'));
    if (e) console.log(`  Gültig bis: ${new Date(e * 1000).toISOString()} (also ${((e * 1000 - Date.now()) / 3600000).toFixed(1)} Stunden)`);
    for (const ref of ['https://paetznik.github.io/', '']) {
      const r = await fetch(url, { headers: { Range: 'bytes=0-1023', ...(ref ? { Referer: ref, Origin: 'https://paetznik.github.io' } : {}) } });
      console.log(`  Abruf ${ref ? 'von der Seite' : 'ohne Herkunft'}: HTTP ${r.status}, ${r.headers.get('content-type')}, Bereiche: ${r.headers.get('accept-ranges') || r.headers.get('content-range') || '–'}`);
      await r.arrayBuffer();
    }
  }
  // Darf ein Browser auf einer fremden Seite die Links selbst holen? (CORS)
  if (args.includes('--abspieltest')) {
    console.log(`\nBrowser-Test (CORS):`);
    for (const origin of ['https://paetznik.github.io', 'https://www.icloud.com']) {
      const h = startHost(token);
      for (const [method, extra] of [['OPTIONS', { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' }], ['POST', {}]]) {
        try {
          const r = await fetch(`https://${h}/${token}/sharedstreams/webstream`, { method, headers: { Origin: origin, 'Content-Type': 'text/plain', ...extra }, body: method === 'POST' ? '{"streamCtag":null}' : undefined });
          console.log(`  ${origin} ${method}: HTTP ${r.status}, erlaubt für: ${r.headers.get('access-control-allow-origin') || '(niemanden)'}`);
          await r.arrayBuffer();
        } catch (e) { console.log(`  ${origin} ${method}: Fehler ${e.message}`); }
      }
    }
  }
  process.exit(0);
}

// ---------- Hauptprogramm ----------
const archiv = await loadArchiv();
const manifest = await loadManifest();
const konzerte = archiv.kuenstler.flatMap(a => a.touren.flatMap(t => t.konzerte.map(k => ({ a, k }))));
let ok = 0, fail = 0;

for (const { a, k } of konzerte) {
  if (only && k.id !== only) continue;
  const label = `${a.name} – ${k.stadt} (${k.datum})`;
  const token = tokenFrom(k.icloud);
  if (!token) { console.log(`· ${label}: kein Album-Link mit #Code, übersprungen`); continue; }

  try {
    const album = await fetchAlbum(token);
    const dir = join(VIDEO_DIR, k.id);
    const rel = name => `videos/${k.id}/${name}`;
    await mkdir(dir, { recursive: true });
    const list = [], keep = new Set();
    let neu = 0;
    const get = async (url, name, size) => {
      keep.add(name);
      if (await exists(join(dir, name))) return;
      if (size > 20 * 1048576) console.log(`  lade ${name} (${mb(size)}) …`);
      await download(url, join(dir, name)); neu++;
    };
    for (const it of album.items) {
      await get(it.url, `${it.guid}.mp4`, +it.d.fileSize || 0);
      if (it.posterUrl) await get(it.posterUrl, `${it.guid}-poster.jpg`, 0);
      list.push({ video: rel(`${it.guid}.mp4`), poster: it.posterUrl ? rel(`${it.guid}-poster.jpg`) : '' });
    }
    // Was aus dem Album gelöscht wurde, auch lokal entfernen
    for (const f of await readdir(dir)) if (/\.(jpg|mp4|part)$/.test(f) && !keep.has(f)) await unlink(join(dir, f));

    manifest[k.id] = list;
    ok++;
    console.log(`✓ ${label}: ${list.length} ${list.length === 1 ? 'Video' : 'Videos'} (${neu} Dateien neu, ${album.skipped} Fotos ausgelassen)${album.title ? ' – Album „' + album.title + '“' : ''}`);
  } catch (e) {
    fail++;
    console.log(`✗ ${label}: ${e.message}`);
  }
}

await writeFile(MANIFEST,
  '// Automatisch erzeugt von icloud-videos.mjs – nicht von Hand bearbeiten.\n' +
  'window.ICLOUD_VIDEOS = ' + JSON.stringify(manifest, null, 2) + ';\n');
console.log(`\nFertig: ${ok} Alben geladen, ${fail} Fehler. Liste gespeichert in icloud-videos.js`);
if (fail) process.exitCode = 1;
