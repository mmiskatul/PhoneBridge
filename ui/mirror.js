const { invoke, Channel } = window.__TAURI__.core;
const q = new URLSearchParams(location.search);
const kind = q.get('kind') || 'screen', label = q.get('label') || 'Screen', serial = q.get('serial');
const settings = { res: q.get('res') || 'native', fps: q.get('fps') === 'max' ? null : Number(q.get('fps')), bitrate: Number(q.get('bitrate') || 24), audio: q.get('audio') === '1', record: false };
const $ = (id) => document.getElementById(id);
const cv = $('cv'), box = $('box'), msg = $('msg'), stage = $('stage'), ctx = cv.getContext('2d');
const MUTE_ON = document.getElementById('mute').innerHTML;
const MUTE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
let id = null, W = 0, H = 0, dec = null, cfg = null, keyed = false;
const win = window.__TAURI__.window.getCurrentWindow();

/* ---------- fit the phone into the window, keeping its shape (rotation-aware) ---------- */
function fit() {
  if (!W) return;
  const cw = stage.clientWidth - 16, ch = stage.clientHeight - 16;
  const s = Math.min(cw / W, ch / H);
  box.style.width = Math.floor(W * s) + 'px'; box.style.height = Math.floor(H * s) + 'px';
  $('info').textContent = `${W}×${H} · ${W > H ? 'landscape' : 'portrait'}`;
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
function setSize(w, h) { W = w; H = h; cv.width = w; cv.height = h; fit(); }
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
  if (!gotAudio) { gotAudio = true; $('mute').classList.add('on'); }
}
function onPacket(ab) {
  const dv = new DataView(ab); const t = dv.getUint8(0);
  if (t === 4) return playPcm(ab);
  if (t === 0) { setSize(dv.getUint32(1), dv.getUint32(5)); keyed = false; return; }
  if (!dec) {
    dec = new VideoDecoder({
      output: (f) => { if (cv.width !== f.displayWidth || cv.height !== f.displayHeight) setSize(f.displayWidth, f.displayHeight); ctx.drawImage(f, 0, 0); f.close(); msg.style.display = 'none'; },
      error: (e) => console.error('decoder', e),
    });
  }
  const data = new Uint8Array(ab, 9);
  if (t === 1) { cfg = data.slice(); dec.configure({ codec: findCodec(data), optimizeForLatency: true }); return; }
  let chunk = data;
  if (!keyed) { if (t !== 2) return; keyed = true; if (cfg) { chunk = new Uint8Array(cfg.length + data.length); chunk.set(cfg); chunk.set(data, cfg.length); } }
  if (dec.decodeQueueSize > 8 && t !== 2) return;
  try { dec.decode(new EncodedVideoChunk({ type: t === 2 ? 'key' : 'delta', timestamp: Number(dv.getBigUint64(1)), data: chunk })); } catch (e) { console.error(e); }
}

/* ---------- touch / keys: click inside the phone to use it ---------- */
function pos(e) {
  const r = cv.getBoundingClientRect();
  return { x: Math.max(0, Math.min(W - 1, Math.round(((e.clientX - r.left) / r.width) * W))), y: Math.max(0, Math.min(H - 1, Math.round(((e.clientY - r.top) / r.height) * H))) };
}
let down = false;
const touch = (action, e) => { if (id == null) return; const p = pos(e); invoke('send_touch', { id, action, x: p.x, y: p.y, w: W, h: H }).catch(() => {}); };
cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); touch(0, e); });
cv.addEventListener('pointermove', (e) => { if (down) touch(2, e); });
cv.addEventListener('pointerup', (e) => { if (!down) return; down = false; touch(1, e); });
cv.addEventListener('pointercancel', (e) => { if (down) { down = false; touch(1, e); } });
cv.addEventListener('wheel', (e) => { e.preventDefault(); if (id == null) return; const p = pos(e); invoke('send_scroll', { id, x: p.x, y: p.y, w: W, h: H, hs: 0, vs: Math.max(-16000, Math.min(16000, Math.round(-e.deltaY * 20))) }).catch(() => {}); }, { passive: false });
const key = (code) => id != null && invoke('send_key', { id, keycode: code }).catch(() => {});
$('back').onclick = () => key(4); $('home').onclick = () => key(3); $('recents').onclick = () => key(187);
addEventListener('keydown', (e) => { if (e.key === 'Escape') key(4); if (e.key === 'Home') key(3); });
$('shot').onclick = async () => { try { const p = await invoke('screenshot', { serial }); $('info').textContent = 'Screenshot saved'; invoke('reveal', { path: p }); } catch (e) { $('info').textContent = String(e); } };
$('mute').onclick = () => { muted = !muted; if (gain) gain.gain.value = muted ? 0 : 1; if (actx && actx.state === 'suspended') actx.resume(); $('mute').innerHTML = muted ? MUTE_OFF : MUTE_ON; };
addEventListener('pointerdown', () => { if (actx && actx.state === 'suspended') actx.resume(); }, true);
$('stop').onclick = async () => { if (id != null) await invoke('stop_source', { id }); win.close(); };

/* ---------- go ---------- */
(async () => {
  try {
    const ch = new Channel(); ch.onmessage = (m) => onPacket(toBuf(m));
    id = await invoke('start_stream', { kind, label, serial, s: settings, control: true, window: win.label, onData: ch });
  } catch (e) { msg.textContent = 'Could not start: ' + e; msg.style.color = '#d4d4d8'; }
})();
