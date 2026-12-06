const { invoke } = window.__TAURI__.core;

/* ---------- state ---------- */
const DEFAULTS = { preset: 'quality', res: 'native', fps: 'max', bitrate: 'max', audio: true, calls: true, ipH: 1080, ipF: 60 };
const PRESETS = {
  quality:  { name: 'Best picture',  desc: 'Sharpest and smoothest',       res: 'native', fps: 'max', bitrate: 'max' },
  balanced: { name: 'Balanced',      desc: 'Good picture, runs smoothly',   res: '1920',   fps: 'max', bitrate: 24 },
  gaming:   { name: 'Fast response', desc: 'Quickest. For games and typing', res: '1920',  fps: 60,    bitrate: 12 },
  battery:  { name: 'Battery saver', desc: 'Light on your phone',           res: '1280',    fps: 30,    bitrate: 6 },
};
const S = {
  st: null, mode: 'android', preview: null, snapDims: '', previewing: false, apps: null, filter: '', downloading: false,
  manualMode: false,
  cfg: Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('pb.cfg.v6') || '{}')),
};
const save = () => localStorage.setItem('pb.cfg.v6', JSON.stringify(S.cfg));
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dev = () => (S.st && S.st.devices[0]) || null;
const running = () => (S.st ? S.st.running : []);
const runningBy = (label) => running().find((r) => r.label === label);
const run = async (fn) => { try { return await fn(); } catch (e) { toast(String(e), true); } };
function toast(msg, err = false, action) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  if (action) { const a = document.createElement('a'); a.textContent = action.label; a.onclick = action.fn; t.appendChild(a); }
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), err ? 7000 : 4500);
}
/* What this phone and cable can really do */
function sizeOf(d) { const m = d && d.size && /(\d+)x(\d+)/.exec(d.size); return m ? [Number(m[1]), Number(m[2])] : [1080, 2400]; }
function maxBitrate(d) { return d && d.link_mbps ? Math.max(6, Math.min(100, Math.floor((d.link_mbps * 0.6) / 5) * 5)) : 100; }
function resOptions(d) {
  const [w, h] = sizeOf(d); const long = Math.max(w, h), short = Math.min(w, h); const land = w > h;
  const dims = (target) => { const s = Math.round(((short * target) / long) / 2) * 2; return land ? target + '×' + s : s + '×' + target; };
  const opts = [['native', `Max · ${land ? long + '×' + short : short + '×' + long}`]];
  for (const [t, name] of [[2560, 'QHD'], [1920, 'Full HD'], [1600, 'HD+'], [1280, 'HD'], [960, 'Low']]) if (t < long) opts.push([String(t), `${name} · ${dims(t)}`]);
  return opts;
}
function settings() {
  const c = S.cfg;
  return { res: c.res, fps: c.fps === 'max' ? null : Number(c.fps), bitrate: Math.min(c.bitrate === 'max' ? 100 : Number(c.bitrate), maxBitrate(dev())), audio: !!c.audio, record: false };
}
const opt = (v, l, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`;

/* Live video plays in its own interactive window (mirror.html). */
const isLive = () => running().some((r) => r.live);

/* ---------- actions ---------- */
async function startLive(kind, label) {
  const d = dev(); if (!d) return;
  await run(() => invoke('open_mirror', { kind, label, serial: d.serial, s: settings() }));
  setTimeout(() => refresh(true), 1500);
}
async function stop(id) { await run(() => invoke('stop_source', { id })); S.preview = null; renderStage(); refresh(true); setTimeout(loadPreview, 1500); }
async function stopAll() { for (const r of running().filter((r) => r.live)) await run(() => invoke('stop_source', { id: r.id })); S.preview = null; renderStage(); refresh(true); setTimeout(loadPreview, 1500); }
async function shot() {
  const d = dev(); if (!d) return;
  const p = await run(() => invoke('screenshot', { serial: d.serial }));
  if (p) toast('Screenshot saved', false, { label: 'Show', fn: () => invoke('reveal', { path: p }) });
}
async function loadPreview() { /* snapshot preview removed: nothing is captured until you press Start */ }
async function iphone(on) { await run(() => invoke(on ? 'start_iphone' : 'stop_iphone', { height: S.cfg.ipH, fps: S.cfg.ipF })); refresh(true); }
async function installTools() { S.downloading = true; render(); await run(() => invoke('install_tools')); S.downloading = false; refresh(true); }
function applyPreset(k) { const p = PRESETS[k]; Object.assign(S.cfg, { preset: k, res: p.res, fps: p.fps, bitrate: p.bitrate }); save(); renderPanel(); }

/* ---------- header ---------- */
function renderTop() {
  const st = S.st; const d = dev(); const showSwitch = true;
  let dot = '', text = 'Looking for your phone…';
  if (st) {
    if (S.mode === 'iphone') { dot = st.iphone ? 'on' : ''; text = st.iphone ? 'iPhone receiver on' : st.iphone_usb ? 'iPhone detected' : 'iPhone · wireless (AirPlay)'; }
    else if (d) { dot = 'on'; text = `${esc(d.model)} · ${d.size ? esc(d.size) + ' · ' : ''}up to ${d.max_fps} fps`; }
    else if (st.blocked === 'unauthorized') { dot = 'warn'; text = 'Tap “Allow” on your phone'; }
    else { dot = 'warn'; text = 'No phone connected'; }
  }
  $('#top').innerHTML = `<div class="brand"><div class="logo">B</div>PhoneBridge</div>
    ${showSwitch ? `<div class="seg"><button data-mode="android" class="${S.mode === 'android' ? 'sel' : ''}">Android</button><button data-mode="iphone" class="${S.mode === 'iphone' ? 'sel' : ''}">iPhone</button></div>` : ''}
    <div class="status"><span class="dot ${dot}"></span><span>${text}</span></div>`;
  document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { S.mode = b.dataset.mode; S.manualMode = true; render(); }));
}

/* ---------- stage (center) ---------- */
function renderStage() {
  const c = $('#cover'); const st = S.st; if (!c) return;
  const d = dev();
  const cover = (h, p, extra = '') => (c.innerHTML = `<div class="cover"><h2>${h}</h2><p>${p}</p>${extra}</div>`);
  if (!st) return cover('Starting…', 'Looking for your phone.');
  if (!st.tools_ready) {
    cover('One-time setup', 'Download the phone connection tools (about 40 MB).', `<button class="btn go" id="dl" style="max-width:260px;margin:auto" ${S.downloading ? 'disabled' : ''}>${S.downloading ? 'Downloading…' : 'Download and set up'}</button>`);
    const b = $('#dl'); if (b) b.onclick = installTools; return;
  }
  if (S.mode === 'iphone') {
    const on = st.iphone;
    cover(on ? 'Receiver is on' : 'Mirror your iPhone', on ? 'On your iPhone: Control Center › Screen Mirroring › PhoneBridge.' : 'Press Start. No cable and nothing to install on the iPhone. Both devices need the same Wi-Fi.',
      st.uxplay ? '' : `<p style="color:var(--warn)">Needs the free UxPlay receiver. ${st.os === 'macos' ? 'Run: brew install uxplay' : st.os === 'linux' ? 'Run: sudo apt install uxplay' : 'Install UxPlay for Windows + Apple Bonjour.'}</p>`);
    return;
  }
  if (!d) {
    if (st.blocked === 'unauthorized') return cover('Allow this computer', 'Your phone is waiting for permission.',
      '<div class="steps"><div><b>1</b>Unlock your phone</div><div><b>2</b>Find “Allow USB debugging?”</div><div><b>3</b>Tick “Always allow”, tap Allow</div></div>');
    if (st.blocked === 'offline') return cover('Reconnecting…', 'The connection dropped. If it stays stuck, unplug and replug the cable.');
    return cover('Connect your Android phone', 'Plug it in with a USB cable. It connects by itself.',
      '<div class="steps"><div><b>1</b>Settings › About phone › tap Build number 7 times</div><div><b>2</b>Developer options › turn on USB debugging</div><div><b>3</b>Plug in USB and tap Allow</div></div><br><button class="link" id="to-iphone">Using an iPhone instead?</button>');
    return;
  }
  if (isLive()) {
    const r = running().find((x) => x.live);
    return cover('Mirroring is live', 'It is open in its own window. Click inside that window to use your phone.', `<button class="btn" id="stopnow" style="max-width:200px;margin:auto">Stop mirroring</button>`), ($('#stopnow').onclick = () => stop(r.id));
  }
  cover(`<div class="phoneico"></div>${esc(d.model)}`, 'Ready. Press <b>Start mirroring</b> and your phone appears in its own window.');
}

/* ---------- right panel ---------- */
const sw = (key, on) => `<label class="switch"><input type="checkbox" data-sw="${key}" ${on ? 'checked' : ''}><i></i></label>`;
function renderPanel() {
  const p = $('#panel'); const st = S.st; if (!p) return;
  if (!st || !st.tools_ready) { p.innerHTML = ''; return; }
  const c = S.cfg; const d = dev();
  if (S.mode === 'iphone') {
    p.innerHTML = `<div class="sec"><h3>Quality</h3><div class="f"><label>Resolution</label><select data-sel="ipH">${opt(720, '720p', c.ipH)}${opt(1080, '1080p', c.ipH)}${opt(1440, '1440p', c.ipH)}</select></div>
      <div class="f" style="margin-top:8px"><label>Frame rate</label><select data-sel="ipF">${opt(30, '30 fps', c.ipF)}${opt(60, '60 fps', c.ipF)}</select></div></div>
      <div class="grow"></div>
      ${st.iphone ? '<button class="btn stop" id="ipstop">Stop receiver</button>' : `<button class="btn go" id="ipstart" ${st.uxplay ? '' : 'disabled'}>Start receiver</button>`}
      <div class="note">Needs UxPlay (free). Quality changes apply the next time you start.</div>`;
    bindPanel(); return;
  }
  const lives = running().filter((r) => r.live);
  const maxf = d ? d.max_fps : 60; const mb = maxBitrate(d);
  const resLbl = ((resOptions(d).find(([v]) => String(v) === String(c.res)) || ['', String(c.res)])[1]).replace('Max · ', '');
  const fpsLbl = (c.fps === 'max' ? maxf : c.fps) + '/s';
  const shLbl = Math.min(c.bitrate === 'max' ? mb : Number(c.bitrate), mb) + ' Mbps';
  const presetName = c.preset === 'custom' ? 'Custom' : (PRESETS[c.preset] || PRESETS.quality).name;
  p.innerHTML = `
    <div class="devcard"><div class="devname">${d ? esc(d.model) : 'No phone'}</div>
      <div class="chips2">${d ? `<span>${esc(d.size || '')}</span><span>up to ${d.max_fps} fps</span>${d.link_mbps ? `<span>USB ~${d.link_mbps} Mbps</span>` : ''}` : ''}</div></div>
    <div class="grow"></div>
    <div class="row"><div class="n">Phone sound<span>Play the phone's audio on this PC</span></div>${sw('audio', c.audio)}</div>
    <button class="dd" data-pop="preset"><span class="ddl">How should it look?</span><span class="ddv">${esc(presetName)}</span><i class="chev"></i></button>
    <button class="dd" data-pop="more"><span class="ddl">More options</span><span class="ddv small">${esc(resLbl)} · ${esc(fpsLbl)} · ${esc(shLbl)}</span><i class="chev"></i></button>
    ${lives.length ? `<div class="chips">${lives.map((r) => `<span class="chip">${esc(r.label)}<button data-stop="${r.id}">Stop</button></span>`).join('')}</div>` : ''}
    ${runningBy('Screen') ? '<button class="btn stop" id="stopall">Stop mirroring</button>' : `<button class="btn go" id="go" ${d ? '' : 'disabled'}>Start mirroring</button>`}
    <button class="btn" id="shot" ${d ? '' : 'disabled'}>Take screenshot</button>
    <button class="dd flat" data-pop="sources" ${d ? '' : 'disabled'}><span class="ddv">More sources</span><i class="chev"></i></button>`;
  bindPanel();
}

/* ---------- pop-ups: open above their button, in front of everything ---------- */
let pop = null;
function closePop() { if (pop) { pop.el.remove(); pop = null; } }
const POPS = {
  preset: () => `<div class="pop-title">How should it look?</div>` + Object.entries(PRESETS).map(([k, x]) =>
    `<button class="pitem ${S.cfg.preset === k ? 'sel' : ''}" data-pk="${k}"><span><b>${x.name}</b><small>${x.desc}</small></span><i class="tick"></i></button>`).join(''),
  more: () => {
    const d = dev(), c = S.cfg, maxf = d ? d.max_fps : 60, mb = maxBitrate(d);
    return `<div class="pop-title">More options</div>
      <div class="pgrp"><div class="plab">Picture size<small>Smaller is faster</small></div><select data-sel="res">${resOptions(d).map(([v, l]) => opt(v, l, c.res)).join('')}</select></div>
      <div class="pgrp"><div class="plab">Smoothness<small>Pictures per second</small></div><select data-sel="fps">${opt(30, 'Standard · 30', c.fps)}${opt(60, 'Smooth · 60', c.fps)}${opt('max', 'Max · ' + maxf, c.fps)}</select></div>
      <div class="pgrp"><div class="plab">Sharpness<small>How much detail is sent</small></div><select data-sel="bitrate">${[[12, 'Standard'], [24, 'Good'], [40, 'High'], [60, 'Very high']].filter(([v]) => v < mb).map(([v, l]) => opt(v, l + ' · ' + v + ' Mbps', c.bitrate)).join('')}${opt('max', 'Max · ' + mb + ' Mbps', c.bitrate)}</select></div>
      <div class="pnote">${d && d.link_mbps ? 'Your USB cable moves about ' + d.link_mbps + ' Mbps, so the sharpest setting for it is ' + mb + ' Mbps. A faster cable or port allows more.' : 'Checking your USB speed…'}</div>`;
  },
  sources: () => `<div class="pop-title">More sources</div>
    <button class="pitem" data-src="camera_back:Back camera"><span><b>Back camera</b><small>Use the rear camera as a webcam</small></span></button>
    <button class="pitem" data-src="camera_front:Front camera"><span><b>Front camera</b><small>Use the selfie camera as a webcam</small></span></button>
    <button class="pitem" id="addapp"><span><b>Open a single app…</b><small>Show just one app in its own window</small></span></button>`,
};
function openPop(key, anchor) {
  if (pop && pop.key === key) { closePop(); return; }
  closePop();
  const el = document.createElement('div'); el.className = 'popover'; el.innerHTML = POPS[key](); document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  el.style.left = r.left + 'px'; el.style.width = r.width + 'px';
  el.style.bottom = (innerHeight - r.top + 8) + 'px'; el.style.maxHeight = Math.max(180, r.top - 20) + 'px';
  pop = { el, key };
  el.querySelectorAll('[data-pk]').forEach((b) => (b.onclick = () => { closePop(); applyPreset(b.dataset.pk); }));
  el.querySelectorAll('[data-src]').forEach((b) => (b.onclick = () => { closePop(); const [k, l] = b.dataset.src.split(':'); startLive(k, l); }));
  const add = el.querySelector('#addapp'); if (add) add.onclick = () => { closePop(); openAddApp(); };
  el.querySelectorAll('[data-sel]').forEach((e) => (e.onchange = () => onSelChange(e)));
}
document.addEventListener('mousedown', (e) => { if (pop && !pop.el.contains(e.target) && !e.target.closest('[data-pop]')) closePop(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });
addEventListener('resize', closePop);
function onSelChange(e) {
  const k = e.dataset.sel, v = e.value;
  S.cfg[k] = ['ipH', 'ipF'].includes(k) || ((k === 'fps' || k === 'bitrate') && v !== 'max') ? Number(v) : v;
  if (['res', 'fps', 'bitrate'].includes(k)) S.cfg.preset = 'custom';
  save(); renderPanel();
}
function bindPanel() {
  const p = $('#panel'); const one = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  p.querySelectorAll('[data-pop]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); openPop(b.dataset.pop, b); }));
  p.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = () => stop(Number(b.dataset.stop))));
  p.querySelectorAll('[data-sel]').forEach((e) => (e.onchange = () => onSelChange(e)));
  p.querySelectorAll('[data-sw]').forEach((e) => (e.onchange = async () => { S.cfg[e.dataset.sw] = e.checked; save(); }));
  one('go', () => startLive('screen', 'Screen')); one('stopall', stopAll); one('shot', shot);
  one('ipstart', () => iphone(true)); one('ipstop', () => iphone(false));
}
async function openAddApp() {
  if (!dev()) return;
  const root = $('#modal-root');
  root.innerHTML = `<div class="overlay" id="ov"><div class="modal"><div class="mt">Open a single app<button id="mx">✕</button></div><div class="mb"><div id="appbox">Loading apps from your phone…</div></div></div></div>`;
  const close = () => (root.innerHTML = ''); $('#mx').onclick = close; $('#ov').onclick = (e) => { if (e.target.id === 'ov') close(); };
  if (!S.apps) S.apps = (await run(() => invoke('list_apps', { serial: dev().serial }))) || [];
  const box = $('#appbox'); if (!box) return;
  box.innerHTML = `<input class="search" id="q" placeholder="Search ${S.apps.length} apps" value="${esc(S.filter)}"><div id="apps"></div>`;
  const draw = () => {
    const f = S.filter.toLowerCase();
    $('#apps').innerHTML = S.apps.filter((a) => !f || a.name.toLowerCase().includes(f) || a.package.toLowerCase().includes(f)).slice(0, 150)
      .map((a) => `<div class="approw" data-pk="${esc(a.package)}" data-nm="${esc(a.name)}">${esc(a.name)}<small>${esc(a.package)}</small></div>`).join('') || '<div class="note">No apps match.</div>';
    document.querySelectorAll('.approw').forEach((r) => (r.onclick = () => { close(); startLive('app:' + r.dataset.pk, r.dataset.nm); }));
  };
  $('#q').oninput = (e) => { S.filter = e.target.value; draw(); }; draw();
}

/* ---------- render + polling ---------- */
function render() { renderTop(); renderStage(); renderPanel(); const t = $('#to-iphone'); if (t) t.onclick = () => { S.mode = 'iphone'; S.manualMode = true; render(); }; }
let busy = false, lastSerial = null, lastKey = '', wasLive = false;
async function refresh(force) {
  if (busy) return; busy = true;
  try {
    const st = await invoke('status'); const key = JSON.stringify(st); const first = !S.st; S.st = st;
    const d = st.devices[0];
    if (d && d.serial !== lastSerial) {
      lastSerial = d.serial; S.apps = null; S.preview = null; if (S.cfg.calls) invoke('set_calls', { serial: d.serial, on: true }); setTimeout(loadPreview, 300);
    }
    if (!d) { lastSerial = null; S.preview = null; }
    const live = isLive(); if (wasLive && !live) { S.preview = null; setTimeout(loadPreview, 1500); } if (live && !wasLive) S.preview = null; wasLive = live;
    // pick the mode automatically unless the user chose one
    if (!S.manualMode) S.mode = d ? 'android' : (st.iphone_usb || st.iphone) ? 'iphone' : 'android';
    if (force || first || key !== lastKey) { lastKey = key; if (!document.querySelector('#modal-root .overlay')) render(); }
  } catch (e) { console.error(e); } finally { busy = false; }
}
render();
refresh(true);
setInterval(refresh, 2500);
setInterval(() => { if (dev() && S.mode === 'android' && !isLive() && document.hasFocus() && !document.querySelector('#modal-root .overlay')) loadPreview(); }, 15000);

