{
const D = window.ARCHIV;
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');

// In der Claude-Vorschau sind fremde iFrames/Bilder gesperrt -> Videos öffnen dann auf YouTube.
const PREVIEW = /claude|anthropic/.test(location.hostname);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MON = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const parse = d => { const [y,m,t] = d.split('-').map(Number); return new Date(y, m-1, t); };
const fmtLong = d => parse(d).toLocaleDateString('de-DE', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
const ytId = v => { if (!v) return ''; const m = String(v).match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(v) ? v : ''); };

// ---------- Index aufbauen ----------
const shows = [];
const byId = {};
for (const a of D.kuenstler) {
  byId['a-'+a.id] = {type:'a', a};
  for (const t of a.touren) {
    byId['t-'+t.id] = {type:'t', a, t};
    for (const k of t.konzerte) { const s = {a, t, k}; shows.push(s); byId['k-'+k.id] = {type:'k', ...s}; }
  }
}
shows.sort((x,y) => y.k.datum.localeCompare(x.k.datum));
// Fotos aus iCloud (von icloud-fotos.mjs geladen) haben Vorrang vor Beispielbildern
const IC = window.ICLOUD_FOTOS || {};
for (const s of shows) if (!Array.isArray(s.k.fotos) && IC[s.k.id]?.length) s.k.fotos = IC[s.k.id];
// Einträge: "pfad.jpg" = Foto, {video, poster} = Video aus dem iCloud-Album
const nFotos = k => Array.isArray(k.fotos) ? k.fotos.filter(f => typeof f === 'string').length : (k.fotos|0);
const nCloudVid = k => Array.isArray(k.fotos) ? k.fotos.filter(f => f && f.video).length : 0;
const nVids = k => k.videos.length + nCloudVid(k);

// ---------- Bühnen-Illustration als Platzhalterbild ----------
let uid = 0;
function stage(seed, hue, opts = {}) {
  let s = 0; for (const c of String(seed)) s = (s*31 + c.charCodeAt(0)) >>> 0;
  const r = () => (s = (s*1664525 + 1013904223) >>> 0) / 4294967296;
  const id = 'g' + (uid++);
  const h2 = (hue + 40 + r()*60) % 360;
  let beams = '';
  const nb = 3 + Math.floor(r()*4);
  for (let i = 0; i < nb; i++) {
    const x = 40 + r()*320, w = 30 + r()*60, tilt = (r()-.5)*220, hh = r() < .5 ? hue : h2;
    beams += `<polygon points="${x},-10 ${x+8},-10 ${x+w/2+tilt+w},200 ${x+tilt-w/2},200" fill="url(#${id}b${i})" />
      <defs><linearGradient id="${id}b${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hh} 95% 75%)" stop-opacity=".85"/><stop offset="1" stop-color="hsl(${hh} 95% 60%)" stop-opacity="0"/></linearGradient></defs>`;
  }
  let band = '';
  const np = 1 + Math.floor(r()*3);
  for (let i = 0; i < np; i++) {
    const x = 200 + (i - (np-1)/2) * 70 + (r()-.5)*20, sc = .9 + r()*.3;
    band += `<g transform="translate(${x} 150) scale(${sc})" fill="#0b0507"><circle cx="0" cy="-48" r="9"/><path d="M-11 -38 h22 l5 40 h-9 l-3 30 h-8 l-3 -30 h-9z"/>${i===0?'<rect x="10" y="-30" width="3" height="40" transform="rotate(25 10 -30)"/>':''}</g>`;
  }
  let crowd = '';
  for (let x = -10; x < 420; x += 14 + r()*10) {
    const y = 214 + r()*14, rr = 9 + r()*4;
    crowd += `<circle cx="${x}" cy="${y}" r="${rr}"/><rect x="${x-rr-2}" y="${y+rr-3}" width="${rr*2+4}" height="40" rx="8"/>`;
    if (r() < .18) { const px = x + (r()-.5)*10; crowd += `<rect x="${px-1.5}" y="${y-40}" width="4" height="34" rx="2"/><rect x="${px-7}" y="${y-56}" width="16" height="24" rx="2" fill="hsl(${hue} 40% 85%)" opacity=".9"/>`; }
  }
  return `<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(opts.label || 'Beispielbild Bühne')}">
    <defs><linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 60% 6%)"/><stop offset=".7" stop-color="hsl(${hue} 70% 22%)"/><stop offset="1" stop-color="hsl(${h2} 70% 30%)"/></linearGradient>
    <radialGradient id="${id}glow" cx=".5" cy=".62" r=".5"><stop offset="0" stop-color="hsl(${h2} 100% 70%)" stop-opacity=".55"/><stop offset="1" stop-color="hsl(${h2} 100% 50%)" stop-opacity="0"/></radialGradient></defs>
    <rect width="400" height="250" fill="url(#${id}bg)"/><rect width="400" height="250" fill="url(#${id}glow)"/>
    <g style="mix-blend-mode:screen">${beams}</g>
    <rect x="0" y="150" width="400" height="8" fill="#0b0507"/>${band}
    <g fill="#050203">${crowd}</g></svg>`;
}

// ---------- Bausteine ----------
const dateBox = d => { const x = parse(d); return `<div class="date">${x.getDate()}. ${MON[x.getMonth()]}<span>${x.getFullYear()}</span></div>`; };
const showRow = ({a, t, k}, withArtist = true) => `
  <a class="row" href="#k-${esc(k.id)}">${dateBox(k.datum)}
    <div><strong>${withArtist ? esc(a.name) + ' · ' : ''}${esc(k.stadt)}</strong><div class="meta">${esc(k.ort)} · ${esc(t.name)}</div></div>
    <span class="pill">${nVids(k)} Videos · ${nFotos(k)} Fotos</span></a>`;

function setCrumbs(parts) {
  crumbs.innerHTML = parts.map(([h, l]) => h ? `<a href="#${esc(h)}">${esc(l)}</a>` : `<span>${esc(l)}</span>`).join('<span>›</span>');
}

// ---------- Ansichten ----------
const state = { mode: 'kuenstler', q: '' };

function viewHome() {
  setCrumbs([]);
  const nV = shows.reduce((n, s) => n + nVids(s.k), 0);
  const nF = shows.reduce((n, s) => n + nFotos(s.k), 0);
  const last = shows[0];
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div>
      <h1>Jeder Abend,<br>noch mal von vorn.</h1>
      <p>Meine Mitschnitte und Fotos von Konzerten – sortiert nach Künstler, Tour und Abend. Zuletzt: <a href="#k-${esc(last.k.id)}">${esc(last.a.name)} in ${esc(last.k.stadt)}</a>.</p>
      <div class="stats">
        <div><b>${shows.length}</b>Konzerte</div><div><b>${D.kuenstler.length}</b>Künstler</div>
        <div><b>${nV}</b>Videos</div><div><b>${nF}</b>Fotos</div>
      </div>
    </div>
    <a class="art" href="#k-${esc(last.k.id)}" aria-label="Zum letzten Konzert">${stage(last.k.id, last.a.farbe, {label: last.a.name})}</a>
  </div></div>
  <div class="wrap">
    <div class="tools">
      <div class="seg" role="group" aria-label="Sortierung">
        <button id="m-k" aria-pressed="${state.mode==='kuenstler'}">Nach Künstler</button>
        <button id="m-c" aria-pressed="${state.mode==='chrono'}">Chronologisch</button>
      </div>
      <input type="search" id="q" placeholder="Künstler, Stadt, Song suchen …" value="${esc(state.q)}" aria-label="Suchen">
    </div>
    <div id="res"></div>
    <p class="note">Alle Künstler, Konzerte und Bilder hier sind Beispieldaten.</p>
  </div>`;
  document.getElementById('m-k').onclick = () => { state.mode = 'kuenstler'; viewHome(); };
  document.getElementById('m-c').onclick = () => { state.mode = 'chrono'; viewHome(); };
  const q = document.getElementById('q');
  q.oninput = () => { state.q = q.value; renderResults(); };
  renderResults();
}

function match(s, q) {
  const hay = [s.a.name, s.a.genre, s.t.name, s.k.stadt, s.k.ort, s.k.datum, ...s.k.videos.map(v => v.titel)].join(' ').toLowerCase();
  return q.split(/\s+/).every(w => hay.includes(w));
}

function renderResults() {
  const q = state.q.trim().toLowerCase();
  const list = q ? shows.filter(s => match(s, q)) : shows;
  const res = document.getElementById('res');
  if (!list.length) { res.innerHTML = '<p>Nichts gefunden.</p>'; return; }
  if (state.mode === 'chrono') {
    let html = '', year = '';
    for (const s of list) {
      const y = s.k.datum.slice(0, 4);
      if (y !== year) { html += `${year ? '</div>' : ''}<h2 style="margin:24px 0 12px">${y}</h2><div class="list">`; year = y; }
      html += showRow(s);
    }
    res.innerHTML = html + '</div>';
    return;
  }
  const artists = D.kuenstler.filter(a => list.some(s => s.a === a));
  res.innerHTML = `<div class="grid">${artists.map(a => {
    const own = shows.filter(s => s.a === a);
    const yrs = own.map(s => +s.k.datum.slice(0, 4));
    return `<a class="card" href="#a-${esc(a.id)}"><div class="thumb">${stage(a.id, a.farbe, {label: a.name})}</div>
      <div class="body"><h3>${esc(a.name)}</h3><small>${esc(a.genre)} · ${a.touren.length} ${a.touren.length === 1 ? 'Tour' : 'Touren'} · ${own.length} ${own.length === 1 ? 'Konzert' : 'Konzerte'} · ${Math.min(...yrs) === Math.max(...yrs) ? yrs[0] : Math.min(...yrs) + '–' + Math.max(...yrs)}</small></div></a>`;
  }).join('')}</div>`;
}

function viewArtist({a}) {
  setCrumbs([['', 'Start'], [null, a.name]]);
  const own = shows.filter(s => s.a === a);
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div><p class="meta">${esc(a.genre)}</p><h1>${esc(a.name)}</h1>
      <div class="stats"><div><b>${a.touren.length}</b>Touren</div><div><b>${own.length}</b>Konzerte</div>
      <div><b>${own.reduce((n, s) => n + nVids(s.k), 0)}</b>Videos</div></div></div>
    <div class="art">${stage(a.id + 'x', a.farbe, {label: a.name})}</div>
  </div></div>
  <div class="wrap">${[...a.touren].sort((x, y) => y.jahr - x.jahr).map(t => `
    <section class="tour"><h2><a href="#t-${esc(t.id)}" style="text-decoration:none">${esc(t.name)}</a> <span class="meta">${t.jahr}</span></h2>
      <div class="list" style="margin-top:14px">${shows.filter(s => s.t === t).map(s => showRow(s, false)).join('')}</div></section>`).join('')}
  </div>`;
}

function viewTour({a, t}) {
  setCrumbs([['', 'Start'], ['a-' + a.id, a.name], [null, t.name]]);
  const own = shows.filter(s => s.t === t);
  app.innerHTML = `
  <div class="wrap"><div class="head">
    <div><p class="meta"><a href="#a-${esc(a.id)}">${esc(a.name)}</a> · ${t.jahr}</p><h1>${esc(t.name)}</h1></div>
    <div class="stats" style="margin:0"><div><b>${own.length}</b>Konzerte besucht</div><div><b>${own.reduce((n, s) => n + nVids(s.k), 0)}</b>Videos</div></div>
  </div>
  <div class="grid">${own.map(({k}) => `<a class="card" href="#k-${esc(k.id)}"><div class="thumb">${stage(k.id, a.farbe)}</div>
    <div class="body"><h3>${esc(k.stadt)}</h3><small>${esc(fmtLong(k.datum))} · ${esc(k.ort)}</small></div></a>`).join('')}</div></div>`;
}

let photos = [], pi = 0;
function viewShow({a, t, k}) {
  setCrumbs([['', 'Start'], ['a-' + a.id, a.name], ['t-' + t.id, t.name], [null, k.stadt]]);
  const n = nFotos(k);
  photos = Array.isArray(k.fotos) ? k.fotos.map(f => typeof f === 'string' ? {src: f} : {video: f.video, poster: f.poster}) : Array.from({length: n}, (_, i) => ({seed: k.id + i}));
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div><p class="meta"><a href="#a-${esc(a.id)}">${esc(a.name)}</a> · <a href="#t-${esc(t.id)}">${esc(t.name)}</a></p>
      <h1>${esc(k.stadt)}</h1><p>${esc(fmtLong(k.datum))} · ${esc(k.ort)}${k.notiz ? '<br>' + esc(k.notiz) : ''}</p>
      <div class="stats"><div><b>${nVids(k)}</b>Videos</div><div><b>${n}</b>Fotos</div></div></div>
    <div class="art">${stage(k.id, a.farbe, {label: `${a.name} in ${k.stadt}`})}</div>
  </div></div>
  <div class="wrap">
    <section><h2 style="margin-bottom:16px">Mitschnitte</h2><div class="vids">${k.videos.map((v, i) => videoCard(v, i, k, a)).join('')}</div></section>
    <section><h2 style="margin-bottom:16px">${nCloudVid(k) ? 'Fotos &amp; Videos aus iCloud' : 'Fotos'}</h2>
      ${k.icloud ? `<div class="icloud">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#fff" d="M37 38H13a9 9 0 0 1-1.6-17.9A12 12 0 0 1 34.6 17 10.5 10.5 0 0 1 37 38z"/></svg>
        <div><strong>Geteiltes iCloud-Album</strong><div style="font-size:14px;opacity:.85">Alle Originale in voller Auflösung, direkt bei Apple.</div></div>
        <a class="btn" href="${esc(k.icloud)}" target="_blank" rel="noopener">Album öffnen ↗</a></div>` : ''}
      <div class="photos">${photos.map((p, i) => p.video
        ? `<button data-i="${i}" class="cv" aria-label="Video ${i + 1} abspielen">${p.poster ? `<img src="${esc(p.poster)}" alt="" loading="lazy">` : stage(k.id + 'cv' + i, a.farbe)}<i></i></button>`
        : `<button data-i="${i}" aria-label="Foto ${i + 1} groß anzeigen">${p.src ? `<img src="${esc(p.src)}" alt="" loading="lazy">` : stage(p.seed, a.farbe)}</button>`).join('')}</div>
      ${Array.isArray(k.fotos) ? '' : '<p class="note">Beispielbilder – ersetze sie in data.js durch deine eigenen Fotos.</p>'}
    </section>
  </div>`;
  app.querySelectorAll('.photos button').forEach(b => b.onclick = () => openLb(+b.dataset.i, a.farbe));
  app.querySelectorAll('.vid button.play').forEach(b => b.onclick = () => {
    const id = b.dataset.yt;
    b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${esc(b.dataset.t)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  });
}

function videoCard(v, i, k, a) {
  const id = ytId(v.youtube);
  const poster = id && !PREVIEW ? `<img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy">` : stage(k.id + 'v' + i, a.farbe);
  const inner = id
    ? (PREVIEW
      ? `${poster}<a class="play" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener" aria-label="${esc(v.titel)} auf YouTube ansehen"><i></i></a>`
      : `${poster}<button class="play" data-yt="${id}" data-t="${esc(v.titel)}" aria-label="${esc(v.titel)} abspielen"><i></i></button>`)
    : `${poster}<span class="tag">Beispiel – YouTube-ID in data.js eintragen</span>`;
  return `<div class="vid"><div class="frame">${inner}</div><p><strong>${i + 1}. ${esc(v.titel)}</strong><span class="meta">${esc(v.dauer || '')}</span></p></div>`;
}

// ---------- Lightbox ----------
const lb = document.getElementById('lb'), lbpic = document.getElementById('lbpic');
let lbHue = 0, lastFocus = null;
function showLb() {
  const p = photos[pi];
  lbpic.innerHTML = p.video
    ? `<video src="${esc(p.video)}"${p.poster ? ` poster="${esc(p.poster)}"` : ''} controls autoplay playsinline></video>`
    : p.src ? `<img src="${esc(p.src)}" alt="Foto ${pi + 1}">` : stage(p.seed, lbHue);
}
function openLb(i, hue) { pi = i; lbHue = hue; lastFocus = document.activeElement; showLb(); lb.classList.add('on'); document.getElementById('lbx').focus(); }
function closeLb() { lb.classList.remove('on'); lbpic.innerHTML = ''; lastFocus?.focus(); }
const step = d => { pi = (pi + d + photos.length) % photos.length; showLb(); };
document.getElementById('lbx').onclick = closeLb;
document.getElementById('lbp').onclick = () => step(-1);
document.getElementById('lbn').onclick = () => step(1);
lb.onclick = e => { if (e.target === lb) closeLb(); };
addEventListener('keydown', e => {
  if (!lb.classList.contains('on')) return;
  if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
});

// ---------- Routing über #hash ----------
function route() {
  if (lb.classList.contains('on')) closeLb();
  const r = byId[location.hash.slice(1)];
  if (!r) viewHome(); else if (r.type === 'a') viewArtist(r); else if (r.type === 't') viewTour(r); else viewShow(r);
  if (r) scrollTo(0, 0);
}
addEventListener('hashchange', route);

// Zustand (Suche/Sortierung) über Neuladen der Vorschau hinweg behalten
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({mode: state.mode, q: state.q}));
const start = d => { if (d?.mode) state.mode = d.mode; if (typeof d?.q === 'string') state.q = d.q; route(); };
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
