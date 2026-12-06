const { invoke, Channel } = window.__TAURI__.core;
const q = new URLSearchParams(location.search);
const kind = q.get('kind') || 'screen', label = q.get('label') || 'Screen', serial = q.get('serial');
const settings = { res: q.get('res') || 'native', fps: q.get('fps') === 'max' ? null : Number(q.get('fps')), bitrate: Number(q.get('bitrate') || 24), audio: q.get('audio') === '1', record: false };
const $ = (id) => document.getElementById(id);
const cv = $('cv'), box = $('box'), msg = $('msg'), stage = $('stage'), ctx = cv.getContext('2d', { desynchronized: true, alpha: false });
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 1600); }
let id = null, W = 0, H = 0, dec = null, cfg = null, keyed = false;
const win = window.__TAURI__.window.getCurrentWindow();

/* ---------- fit the phone into the window, keeping its shape (rotation-aware) ---------- */
function fit() {
  if (!W) return;
  const cw = stage.clientWidth - 12, ch = stage.clientHeight - 12;
  const s = Math.min(cw / W, ch / H);
  box.style.width = Math.floor(W * s) + 'px'; box.style.height = Math.floor(H * s) + 'px';
}
addEventListener('resize', fit);
new ResizeObserver(fit).observe(stage);

/* ---------- video ---------- */
const toBuf = (m) => (m instanceof ArrayBuffer ? m : m && m.buffer ? m.buffer.slice(m.byteOffset, m.byteOffset + m.byteLength) : new Uint8Array(m).buffer);
function findCodec(d) {
  for (let i = 0; i + 4 < d.length; i++) {
    if (d[i] === 0 && d[i + 1] === 0 && (d[i + 2] === 1 || (d[i + 2] === 0 && d[i + 3] === 1))) {
      const n = i + (d[i + 2] === 1 ? 3 : 4);
      if ((d[n] & 0x1f) === 7) return 'avc1.' + [d[n + 1], d[n + 2], d[n + 3]].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  }
  return 'avc1.42e01f';
}
/* When the phone rotates, the whole window rotates with it (wide for landscape, tall for portrait). */
let matching = false, curLand = false;
async function matchWindow() {
  if (!W) return;
  const land = W > H;
  if (matching || land === curLand) { fit(); return; }
  matching = true;
  try {
    const pad = 12, aw = screen.availWidth, ah = screen.availHeight;
    let sw, sh;
    if (land) { sw = Math.min(aw * 0.94 - pad, (ah * 0.9 - pad) * W / H); sh = sw * H / W; }
    else { sh = Math.min(ah * 0.92 - pad, 900); sw = sh * W / H; }
    const { LogicalSize, PhysicalPosition } = window.__TAURI__.dpi;
    // Rotate around the window's own center: remember the center, resize, then put the center back.
    // The window grows or shrinks equally on the left and right (and top and bottom), never from one corner.
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const pos0 = await win.outerPosition(), size0 = await win.outerSize();
    const cx = pos0.x + size0.width / 2, cy = pos0.y + size0.height / 2;
    await win.setSize(new LogicalSize(Math.max(300, Math.round(sw + pad)), Math.max(300, Math.round(sh + pad))));
    // wait until Windows has really applied the new size (two identical reads in a row)
    let last = null, stable = 0, size1 = size0;
    for (let i = 0; i < 25 && stable < 2; i++) {
      await sleep(40);
      size1 = await win.outerSize();
      stable = last && size1.width === last.width && size1.height === last.height ? stable + 1 : 0;
      last = size1;
    }
    let nx = Math.round(cx - size1.width / 2), ny = Math.round(cy - size1.height / 2);
    if (ny < 0 && (screen.availTop || 0) >= 0) ny = 0;   // never push the title bar off the top of the screen
    await win.setPosition(new PhysicalPosition(nx, ny));
    curLand = land;
  } catch (e) { console.error('resize', e); } finally { setTimeout(() => { matching = false; fit(); }, 300); }
}
function setSize(w, h) { W = w; H = h; cv.width = w; cv.height = h; fit(); matchWindow(); }
/* ---------- phone audio (raw 48 kHz stereo PCM) ---------- */
let actx = null, gain = null, nextT = 0, muted = false, gotAudio = false;
function playPcm(ab) {
  if (!actx) { actx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); gain = actx.createGain(); gain.connect(actx.destination); }
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  const pcm = new Int16Array(ab.slice(1)); const frames = Math.floor(pcm.length / 2); if (!frames) return;
  const buf = actx.createBuffer(2, frames, 48000); const l = buf.getChannelData(0), r = buf.getChannelData(1);
  for (let i = 0; i < frames; i++) { l[i] = pcm[2 * i] / 32768; r[i] = pcm[2 * i + 1] / 32768; }
  const src = actx.createBufferSource(); src.buffer = buf; src.connect(gain);
  const now = actx.currentTime; if (nextT < now + 0.03) nextT = now + 0.06; if (nextT > now + 0.5) nextT = now + 0.06; // stay live
  src.start(nextT); nextT += buf.duration;
  gotAudio = true;
}
function onPacket(ab) {
  const dv = new DataView(ab); const t = dv.getUint8(0);
  if (t === 4) return playPcm(ab);
  if (t === 0) { setSize(dv.getUint32(1), dv.getUint32(5)); keyed = false; return; }
  if (!dec) {
    dec = new VideoDecoder({
      // Always show the newest picture: if decoded frames pile up, drop the old ones instead of falling behind.
      output: (f) => { if (dec.decodeQueueSize > 2) { f.close(); return; } if (cv.width !== f.displayWidth || cv.height !== f.displayHeight) setSize(f.displayWidth, f.displayHeight); ctx.drawImage(f, 0, 0); f.close(); msg.style.display = 'none'; },
      error: (e) => console.error('decoder', e),
    });
  }
  const data = new Uint8Array(ab, 9);
  if (t === 1) { cfg = data.slice(); dec.configure({ codec: findCodec(data), optimizeForLatency: true }); return; }
  let chunk = data;
  if (!keyed) { if (t !== 2) return; keyed = true; if (cfg) { chunk = new Uint8Array(cfg.length + data.length); chunk.set(cfg); chunk.set(data, cfg.length); } }
  if (dec.decodeQueueSize > 4 && t !== 2) return;
  try { dec.decode(new EncodedVideoChunk({ type: t === 2 ? 'key' : 'delta', timestamp: Number(dv.getBigUint64(1)), data: chunk })); } catch (e) { console.error(e); }
}

/* ---------- touch / keys: click inside the phone to use it ---------- */
function pos(e) {
  const r = cv.getBoundingClientRect();
  return { x: Math.max(0, Math.min(W - 1, Math.round(((e.clientX - r.left) / r.width) * W))), y: Math.max(0, Math.min(H - 1, Math.round(((e.clientY - r.top) / r.height) * H))) };
}
let down = false;
const touch = (action, e) => { if (id == null) return; const p = pos(e); invoke('send_touch', { id, action, x: p.x, y: p.y, w: W, h: H }).catch(() => {}); };
cv.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; down = true; cv.setPointerCapture(e.pointerId); touch(0, e); });
cv.addEventListener('pointermove', (e) => { if (down) touch(2, e); });
cv.addEventListener('pointerup', (e) => { if (!down) return; down = false; touch(1, e); });
cv.addEventListener('pointercancel', (e) => { if (down) { down = false; touch(1, e); } });
cv.addEventListener('wheel', (e) => { e.preventDefault(); if (id == null) return; const p = pos(e); invoke('send_scroll', { id, x: p.x, y: p.y, w: W, h: H, hs: 0, vs: Math.max(-16000, Math.min(16000, Math.round(-e.deltaY * 20))) }).catch(() => {}); }, { passive: false });
const key = (code) => id != null && invoke('send_key', { id, keycode: code }).catch(() => {});
async function shot() { try { const p = await invoke('screenshot', { serial }); toast('Screenshot saved'); invoke('reveal', { path: p }); } catch (e) { toast(String(e)); } }
function mute() { muted = !muted; if (gain) gain.gain.value = muted ? 0 : 1; if (actx && actx.state === 'suspended') actx.resume(); toast(muted ? 'Sound off' : 'Sound on'); }
// No toolbar: the whole window is the phone. Shortcuts:
//   right-click = Back, middle-click = Home, Esc / Backspace = Back, Home key = Home,
//   Ctrl+R = Recent apps, Ctrl+S = Screenshot, M = mute. Closing the window stops mirroring.
cv.addEventListener('contextmenu', (e) => { e.preventDefault(); key(4); });
cv.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); key(3); } });
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); shot(); }
  else if (e.ctrlKey && e.key.toLowerCase() === 'r') { e.preventDefault(); key(187); }
  else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); key(4); }
  else if (e.key === 'Home') { e.preventDefault(); key(3); }
  else if (e.key.toLowerCase() === 'm' && !e.ctrlKey) mute();
});
addEventListener('pointerdown', () => { if (actx && actx.state === 'suspended') actx.resume(); }, true);

/* ---------- go ---------- */
(async () => {
  try {
    const ch = new Channel(); ch.onmessage = (m) => onPacket(toBuf(m));
    id = await invoke('start_stream', { kind, label, serial, s: settings, control: true, window: win.label, onData: ch });
  } catch (e) { msg.textContent = 'Could not start: ' + e; msg.style.color = '#d4d4d8'; }
})();
