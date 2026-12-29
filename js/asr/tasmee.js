// «سمّعني»: يسمع القارئ من المايك ويمرّر صوته أولًا بأول إلى عامل التسميع في الخلفية (worker.js).
// الصوت لا يغادر الجهاز ولا يُحفظ: يُمرَّر إلى النموذج ثم يُرمى.
// محركات السمع الثلاثة في نسخة التجربة: لكلٍّ عامله وذاكرته، والواجهة واحدة
const at = p => new URL(p, import.meta.url).href;
const ENGINES = {
  tilawa: { bytes: 41697156, cache: 'tilawa-models-v6', files: 3 },
  muaalem: { bytes: 121379668, cache: 'siraj-asr-muaalem-1', files: 2 },
  siraj: { bytes: 23182696, cache: 'siraj-asr-5', files: 1, url: at('../../assets/tajweed/stream3.onnx') },
};
export const engines = Object.keys(ENGINES);
export const sizeOf = id => Math.round(ENGINES[id].bytes / 1048576);

export const supported = () => !!(navigator.mediaDevices?.getUserMedia && window.Worker && window.WebAssembly && window.caches && window.isSecureContext);

let worker = null, ready = null, using = null, progressFn = null, listenFn = null, seq = 0;
const flushes = new Map();

/** هل النموذج محفوظ في الجهاز من قبل؟ (فلا يُسأل الأهل عن التحميل مرة أخرى) */
export async function isCached(id) { try { const e = ENGINES[id]; return (await (await caches.open(e.cache)).keys()).length >= e.files; } catch { return false; } }

/** يجهّز عامل المحرك المختار ونموذجه مرة واحدة؛ وتغيير المحرك يغلق الأول فلا يبقى نموذجان في الذاكرة */
export function prepare(id, onProgress) {
  if (using === id) progressFn = onProgress || progressFn;
  if (ready && using === id) return ready;
  worker?.terminate(); flushes.forEach(f => f()); flushes.clear();
  progressFn = onProgress; using = id; const e = ENGINES[id];
  const w = worker = id === 'muaalem' ? new Worker(new URL('./muaalem-worker.js', import.meta.url)) : id === 'tilawa' ? new Worker(new URL('./tilawa-worker.js', import.meta.url), { type: 'module' }) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const mine = ready = new Promise((res, rej) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') progressFn?.(data.done / data.total, data.stage);
      else if (data.type === 'ready') res();
      else if (data.type === 'words' || data.type === 'seeking' || data.type === 'hearing') listenFn?.(data);
      else if (data.type === 'flushed') { flushes.get(data.id)?.(); flushes.delete(data.id); }
      else if (data.type === 'error') { if (data.load) rej(new Error(data.message)); else listenFn?.(data); }
    };
    worker.onerror = e => rej(new Error(e.message || 'worker'));
  });
  mine.catch(() => { w.terminate(); if (worker === w) worker = ready = using = null; });
  w.postMessage({ type: 'load', url: e.url, total: e.bytes });
  return mine;
}

/** يبدأ متابعة سورة: words [{d, k, u}]، at أول كلمة، before كلمات البسملة، on(نتيجة) */
export function begin(words, at, before, pages, chosen, on) { listenFn = on; worker.postMessage({ type: 'begin', words, at, before, pages, chosen }); }
export const seek = (at, chosen) => worker?.postMessage({ type: 'seek', at, chosen });
export function end() { listenFn = null; if (using === 'tilawa') worker?.postMessage({ type: 'stop' }); }
const feed = x => worker?.postMessage({ type: 'pcm', x }, [x.buffer]);
/** cut: قُطع الاستماع والقارئ يتكلم (لمس الشاشة)، فليس وقفًا منه على الكلمة */
const breath = (cut = false) => worker?.postMessage({ type: 'end', cut });
/** ينتظر حتى يُحكم على كل ما وصل */
export const flush = () => new Promise(res => { if (!worker) { res(); return; } const id = ++seq; flushes.set(id, res); worker.postMessage({ type: 'end', id }); setTimeout(res, 6000); });

// ——— المايك وكشف الكلام والوقفات ———
const RATE = 16000, FRAME = 320, PAUSE = 25, LEAD = 15; // الإطار 20 مللي ثانية، والوقفة نصف ثانية

/** يفصل الكلام عن السكوت. هدوء المكان يُقاس من أهدأ لحظات آخر ثوانٍ، فلا يُحسب الصوت الخافت ضوضاء ولا يرتفع الحد مع القارئ حتى يصمّ عنه */
export class Gate {
  constructor() { this.win = []; this.floor = 0.002; this.n = 0; this.talking = false; this.voiced = this.silent = 0; this.pre = []; this.peak = 0; }
  /** يعيد {level, out: إطارات تُرسل، start، stop} */
  push(f) {
    let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i];
    const rms = Math.sqrt(e / f.length), r = { level: 0, out: null, start: false, stop: false };
    this.win.push(rms); if (this.win.length > 200) this.win.shift();
    if (++this.n % 10 === 0) { const s = [...this.win].sort((a, b) => a - b); this.floor = Math.min(0.02, s[Math.floor(s.length * 0.1)]); this.peak = s[Math.floor(s.length * 0.9)]; }
    const thr = Math.min(Math.max(this.floor * 2.4, 0.0035), 0.03), loud = rms > (this.talking ? thr * 0.7 : thr);
    r.level = Math.min(1, rms / (thr * 4));
    if (!this.talking) {
      this.pre.push(f); if (this.pre.length > LEAD) this.pre.shift();
      if (!loud) this.voiced = 0;
      else if (++this.voiced >= 3) { this.talking = r.start = true; this.silent = 0; r.out = this.pre; this.pre = []; }
      return r;
    }
    r.out = [f];
    if (loud) this.silent = 0;
    else if (++this.silent >= PAUSE) { this.talking = false; this.voiced = 0; r.stop = true; }
    return r;
  }
}

/** onTrouble(نوع): dead المايك لا يرسل صوتًا، back عاد، gone انقطع ولم يرجع */
export class Listener {
  constructor({ onLevel, onSpeech, onTrouble }) { Object.assign(this, { onLevel, onSpeech, onTrouble }); }
  async start() {
    this.live = true; this.gate = new Gate(); this.beat = Date.now(); this.dead = false;
    await this.open();
    if (!this.live) { this.close(); return; }
    this.wake = () => { if (document.visibilityState === 'visible' && this.ctx?.state !== 'running') this.ctx?.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', this.wake);
    this.timer = setInterval(() => this.check(), 1000);
  }
  /** حارس المايك: إن انقطع الصوت (سماعة فُصلت، أو جهاز نام) يُفتح من جديد وحده */
  async check() {
    const still = Date.now() - this.beat;
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    if (still < 3000 || this.opening || document.visibilityState !== 'visible') return;
    if (!this.dead) { this.dead = true; this.tries = 0; this.onTrouble?.('dead'); }
    if (this.tries++ > 3) { this.onTrouble?.('gone'); return; }
    if (this.gate.talking) { this.gate.talking = false; breath(true); this.onSpeech?.(false); }
    this.opening = true; this.beat = Date.now(); this.close();
    try { await this.open(); if (!this.live) this.close(); } catch { /* يُعاد بعد ثوانٍ */ } finally { this.opening = false; }
  }
  async open() {
    // كتم الضوضاء يأكل أواخر المدود والغنن، فيُطلب الصوت كما هو
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    let ctx; try { ctx = new AudioContext({ sampleRate: RATE }); } catch { ctx = new AudioContext(); }
    this.ctx = ctx; await ctx.resume();
    let src; try { src = ctx.createMediaStreamSource(this.stream); } catch { ctx.close(); ctx = this.ctx = new AudioContext(); await ctx.resume(); src = ctx.createMediaStreamSource(this.stream); } // فايرفوكس لا يقبل معدّلًا غير معدّل المايك
    const ratio = ctx.sampleRate / RATE, mute = ctx.createGain(), take = this.feeder(ratio); let tap = null;
    mute.gain.value = 0;
    try { await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url).href); tap = new AudioWorkletNode(ctx, 'siraj-tap'); tap.port.onmessage = e => take(e.data); }
    catch { tap = ctx.createScriptProcessor(ratio > 1.5 ? 4096 : 2048, 1, 1); tap.onaudioprocess = e => take(e.inputBuffer.getChannelData(0)); } // متصفح قديم
    src.connect(tap); tap.connect(mute); mute.connect(ctx.destination);
    this.nodes = [src, tap, mute]; this.sound = false;
  }
  /** يحوّل ما يصل إلى إطارات ١٦ كيلوهرتز ويمرّر الكلام منها إلى العامل */
  feeder(ratio) {
    let carry = new Float32Array(0), raw = new Float32Array(0), out = [];
    const send = () => { if (!out.length) return; const x = new Float32Array(out.length * FRAME); out.forEach((f, i) => x.set(f, i * FRAME)); out = []; feed(x); };
    return inp => {
      if (!this.live) return;
      this.sound ||= inp.some(v => v !== 0); // أصفار تامة منذ فتحه، أو كتمه النظام: مايك لا يعمل (والسكوت العادي ليس كذلك)
      if (this.sound && !this.stream?.getTracks()[0]?.muted) { this.beat = Date.now(); if (this.dead) { this.dead = false; this.onTrouble?.('back'); } }
      let samples = inp;
      if (ratio !== 1) { // تحويل بسيط إلى 16 كيلوهرتز بمتوسط كل نافذة
        const r = new Float32Array(raw.length + inp.length); r.set(raw); r.set(inp, raw.length);
        const n = Math.floor(r.length / ratio); samples = new Float32Array(n);
        for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio)); let s = 0; for (let k = a; k < b; k++) s += r[k]; samples[i] = s / (b - a); }
        raw = r.slice(Math.floor(n * ratio));
      }
      const all = new Float32Array(carry.length + samples.length); all.set(carry); all.set(samples, carry.length);
      let o = 0;
      for (; o + FRAME <= all.length; o += FRAME) {
        const g = this.gate.push(all.slice(o, o + FRAME)); this.onLevel?.(g.level);
        if (g.out) out.push(...g.out);
        if (g.start) this.onSpeech?.(true);
        if (g.stop) { send(); breath(); this.onSpeech?.(false); }
      }
      carry = all.slice(o); send();
    };
  }
  close() {
    this.nodes?.forEach(n => { try { n.disconnect(); } catch { /* */ } });
    if (this.nodes) { this.nodes[1].onaudioprocess = null; if (this.nodes[1].port) this.nodes[1].port.onmessage = null; }
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx?.close().catch(() => {});
    this.nodes = this.stream = this.ctx = null;
  }
  stop() {
    this.live = false; clearInterval(this.timer); document.removeEventListener('visibilitychange', this.wake);
    if (this.gate?.talking) { this.gate.talking = false; breath(true); }
    this.close();
  }
}
