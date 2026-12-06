const { invoke } = window.__TAURI__.core;

/* ---------- state ---------- */
const DEFAULTS = { autoMirror: true, preset: 'quality', res: 'native', fps: 60, bitrate: 60, audio: true, calls: true, ipH: 1080, ipF: 60 };
const PRESETS = {
  gaming:   { name: 'Low latency',   desc: 'Fastest response', res: '1080', fps: 60,    bitrate: 12 },
  balanced: { name: 'Balanced',      desc: 'Sharp + smooth', res: '1080',   fps: 'max', bitrate: 20 },
  quality:  { name: 'Maximum quality', desc: 'Native, 60 fps, 60 Mbps', res: 'native', fps: 60, bitrate: 60 },
  battery:  { name: 'Battery saver', desc: 'Light on phone', res: '720',    fps: 30,    bitrate: 6 },
};
const S = {
  st: null, mode: 'android', preview: null, snapDims: '', previewing: false, apps: null, filter: '', downloading: false,
  manualMode: false,
  cfg: Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('pb.cfg.v5') || '{}')),
};
const save = () => localStorage.setItem('pb.cfg.v5', JSON.stringify(S.cfg));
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
function settings() {
  const c = S.cfg;
  return { res: c.res, fps: c.fps === 'max' ? null : Number(c.fps), bitrate: Number(c.bitrate), audio: !!c.audio, record: false };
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
  const maxf = d ? d.max_fps : 60;
  p.innerHTML = `
    <div class="sec"><h3>Quality</h3><div class="presets">${Object.entries(PRESETS).map(([k, x]) => `<button class="preset ${c.preset === k ? 'sel' : ''}" data-preset="${k}"><b>${x.name}</b><span>${x.desc}</span></button>`).join('')}</div></div>
    <details><summary>Advanced</summary><div class="body">
      <div class="f"><label>Resolution</label><select data-sel="res">${opt('native', 'Native (max)', c.res)}${opt('1080', '1080p', c.res)}${opt('720', '720p', c.res)}</select></div>
      <div class="f"><label>Frame rate</label><select data-sel="fps">${opt('max', 'Max (' + maxf + ' fps)', c.fps)}${opt(60, '60 fps', c.fps)}${opt(30, '30 fps', c.fps)}</select></div>
      <div class="f"><label>Bitrate <b id="brv">${c.bitrate}</b> M</label><input type="range" id="br" min="4" max="100" value="${c.bitrate}"></div></div></details>
    <div class="row"><div class="n">Mirror automatically<span>Start as soon as the phone connects</span></div>${sw('autoMirror', c.autoMirror)}</div>
    <div class="row"><div class="n">Phone sound<span>Play the phone's audio on this PC</span></div>${sw('audio', c.audio)}</div>
    <div class="grow"></div>
    ${lives.length ? `<div class="chips">${lives.map((r) => `<span class="chip">${esc(r.label)}<button data-stop="${r.id}">Stop</button></span>`).join('')}</div>` : ''}
    ${runningBy('Screen') ? '<button class="btn stop" id="stopall">Stop mirroring</button>' : `<button class="btn go" id="go" ${d ? '' : 'disabled'}>Start mirroring</button>`}
    <button class="btn" id="shot" ${d ? '' : 'disabled'}>Take screenshot</button>
    <details><summary>More sources</summary><div class="body">
      <button class="btn" data-src="camera_back:Back camera" ${d ? '' : 'disabled'}>Back camera</button>
      <button class="btn" data-src="camera_front:Front camera" ${d ? '' : 'disabled'}>Front camera</button>
      <button class="btn" id="addapp" ${d ? '' : 'disabled'}>Open a single app…</button></div></details>`;
  bindPanel();
}
function bindPanel() {
  const p = $('#panel'); const one = (id, fn) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  p.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => applyPreset(b.dataset.preset)));
  p.querySelectorAll('[data-stop]').forEach((b) => (b.onclick = () => stop(Number(b.dataset.stop))));
  p.querySelectorAll('[data-src]').forEach((b) => (b.onclick = () => { const [k, l] = b.dataset.src.split(':'); startLive(k, l); }));
  p.querySelectorAll('[data-sel]').forEach((e) => (e.onchange = () => {
    const k = e.dataset.sel, v = e.value; S.cfg[k] = ['ipH', 'ipF'].includes(k) || (k === 'fps' && v !== 'max') ? Number(v) : v;
    if (['res', 'fps'].includes(k)) S.cfg.preset = 'custom'; save(); renderPanel();
  }));
  p.querySelectorAll('[data-sw]').forEach((e) => (e.onchange = async () => {
    S.cfg[e.dataset.sw] = e.checked; save();
  }));
  const br = document.getElementById('br');
  if (br) { br.oninput = () => (document.getElementById('brv').textContent = br.value); br.onchange = () => { S.cfg.bitrate = Number(br.value); S.cfg.preset = 'custom'; save(); }; }
  one('go', () => startLive('screen', 'Screen')); one('stopall', stopAll); one('shot', shot);
  one('ipstart', () => iphone(true)); one('ipstop', () => iphone(false)); one('addapp', openAddApp);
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
      if (S.cfg.autoMirror && st.tools_ready && !isLive()) { toast('Phone connected, starting mirror…'); startLive('screen', 'Screen'); }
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

/* Scale the whole UI up when the window is larger so text stays comfortable. */
function fit() { document.body.style.zoom = String(Math.min(1.5, Math.max(1, Math.min(innerWidth / 1100, innerHeight / 720)))); }
addEventListener('resize', fit); fit();
