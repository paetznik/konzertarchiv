#!/usr/bin/env node
/*
  iCloud-Fotos holen
  ==================
  Lädt Fotos UND Videos aus deinen geteilten iCloud-Alben (Link "icloud" je
  Konzert in data.js) in den Ordner fotos/<konzert-id>/ und schreibt die Datei
  fotos-icloud.js, die die Seite automatisch einliest. Videos kommen als .mp4
  mit Vorschaubild und erscheinen in der Galerie zwischen den Fotos, in der
  Reihenfolge, in der sie aufgenommen wurden.

  Voraussetzungen:
    - Node.js 18 oder neuer (keine weiteren Pakete nötig)
    - Das Album muss als "Öffentliche Website" freigegeben sein
      (Fotos-App → geteiltes Album → Personen-Symbol → "Öffentliche Website").
      Der Link sieht dann so aus: https://www.icloud.com/sharedalbum/#B0aG...

  Aufruf (im Ordner der Seite):
    node icloud-fotos.mjs              alle Konzerte
    node icloud-fotos.mjs <konzert-id> nur ein Konzert
    node icloud-fotos.mjs --max 1600   maximale Bildbreite (Standard 2048)
    node icloud-fotos.mjs --video 720  maximale Videoqualität (Standard 1080p)
    node icloud-fotos.mjs --ohne-videos  keine neuen Videos laden (schnell)

  Bereits geladene Dateien werden übersprungen, du kannst es also beliebig oft
  laufen lassen. Was du aus dem Album löschst, verschwindet auch hier.
*/
import { readFile, writeFile, mkdir, access, readdir, unlink, rename } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));
const FOTO_DIR = join(ROOT, 'fotos');
const MANIFEST = join(ROOT, 'fotos-icloud.js');
// Nur für Tests: anderen Server statt iCloud verwenden
const HOST_OVERRIDE = process.env.ICLOUD_TEST_HOST;

const args = process.argv.slice(2);
let maxWidth = 2048, maxVideo = 1080, withVideos = true;
const opt = name => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
maxWidth = Number(opt('--max')) || maxWidth;
maxVideo = parseInt(opt('--video') || '') || maxVideo;
const nv = args.indexOf('--ohne-videos');
if (nv >= 0) { withVideos = false; args.splice(nv, 1); }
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
    return sandbox.window.ICLOUD_FOTOS || {};
  } catch { return {}; }
}

// ---------- iCloud-API für geteilte Alben ----------
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const b62 = s => [...s].reduce((n, c) => n * 62 + B62.indexOf(c), 0);

function tokenFrom(url) {
  const m = String(url || '').match(/#([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}

function startHost(token) {
  if (HOST_OVERRIDE) return HOST_OVERRIDE;
  const part = token[0] === 'A' ? b62(token[1]) : b62(token.slice(1, 3));
  return `p${String(part).padStart(2, '0')}-sharedstreams.icloud.com`;
}

const base = host => (HOST_OVERRIDE ? 'http://' : 'https://') + host;

async function post(host, token, endpoint, body) {
  for (let i = 0; i < 3; i++) {
    const res = await fetch(`${base(host)}/${token}/sharedstreams/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Origin: 'https://www.icloud.com' },
      body: JSON.stringify(body),
    });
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

// Foto: größte Version bis maxWidth (5 % Spielraum, weil iCloud oft 2049 px liefert)
function pickPhoto(p) {
  const ds = derivs(p).filter(d => d.width);
  if (!ds.length) return null;
  const fit = ds.filter(d => d.width <= maxWidth * 1.05).sort((a, b) => b.width - a.width);
  return fit[0] || ds.sort((a, b) => a.width - b.width)[0];
}

// Video: beste Qualität bis maxVideo (z. B. 1080p), dazu das Vorschaubild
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
  const items = [];
  for (const p of stream.photos || []) {
    const date = p.dateCreated || p.batchDateCreated || '';
    if (p.mediaAssetType === 'video') {
      const v = pickVideo(p);
      if (v) items.push({ guid: p.photoGuid, date, type: 'video', d: v.video, poster: v.poster });
    } else {
      const d = pickPhoto(p);
      if (d) items.push({ guid: p.photoGuid, date, type: 'foto', d });
    }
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
  return { title: stream.streamName || '', items: items.filter(it => it.url) };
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
    const dir = join(FOTO_DIR, k.id);
    const rel = name => `fotos/${k.id}/${name}`;
    await mkdir(dir, { recursive: true });
    const list = [], keep = new Set();
    let neu = 0, nF = 0, nV = 0;
    const get = async (url, name, size) => {
      keep.add(name);
      if (await exists(join(dir, name))) return;
      if (size > 20 * 1048576) console.log(`  lade ${name} (${mb(size)}) …`);
      await download(url, join(dir, name)); neu++;
    };
    for (const it of album.items) {
      if (it.type === 'video') {
        // --ohne-videos: keine neuen Videos laden, schon geladene aber behalten
        if (!withVideos && !(await exists(join(dir, `${it.guid}.mp4`)))) continue;
        await get(it.url, `${it.guid}.mp4`, +it.d.fileSize || 0);
        if (it.posterUrl) await get(it.posterUrl, `${it.guid}-poster.jpg`, 0);
        list.push({ video: rel(`${it.guid}.mp4`), poster: it.posterUrl ? rel(`${it.guid}-poster.jpg`) : '' });
        nV++;
      } else {
        await get(it.url, `${it.guid}.jpg`, 0);
        list.push(rel(`${it.guid}.jpg`));
        nF++;
      }
    }
    // Was aus dem Album gelöscht wurde, auch lokal entfernen
    for (const f of await readdir(dir)) if (/\.(jpg|mp4|part)$/.test(f) && !keep.has(f)) await unlink(join(dir, f));

    manifest[k.id] = list;
    ok++;
    console.log(`✓ ${label}: ${nF} Fotos, ${nV} Videos (${neu} Dateien neu)${album.title ? ' – Album „' + album.title + '“' : ''}`);
  } catch (e) {
    fail++;
    console.log(`✗ ${label}: ${e.message}`);
  }
}

await writeFile(MANIFEST,
  '// Automatisch erzeugt von icloud-fotos.mjs – nicht von Hand bearbeiten.\n' +
  'window.ICLOUD_FOTOS = ' + JSON.stringify(manifest, null, 2) + ';\n');
console.log(`\nFertig: ${ok} Alben geladen, ${fail} Fehler. Liste gespeichert in fotos-icloud.js`);
if (fail) process.exitCode = 1;
