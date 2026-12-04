// «سمّعني»: يسمع الطفل من المايك، يقطع قراءته عند كل وقفة، ويرسل كل مقطع إلى عامل التسميع في الخلفية.
// الصوت لا يغادر الجهاز، ولا يُحفظ: يُمرَّر إلى النموذج ثم يُرمى.
// النموذج: tarteel-ai/whisper-base-ar-quran (رخصة Apache-2.0)، محوَّلًا بـ tools/asr_build.py ومستضافًا مع الموقع
const MODEL = new URL('../../assets/asr/', import.meta.url).href;
const FILES = ['encoder.onnx', 'cross_kv.onnx', 'decoder.onnx', 'vocab.json'];
const TOTAL = 18733052 + 3164445 + 23048451 + 10156;
export const MODEL_MB = Math.round(TOTAL / 1048576);

export const supported = () => !!(navigator.mediaDevices?.getUserMedia && window.Worker && window.WebAssembly && window.caches && window.isSecureContext);

let worker = null, ready = null, seq = 0;
const waiting = new Map();
let progressFn = null;

/** هل النموذج محفوظ في الجهاز من قبل؟ (فلا يُسأل الأهل عن التحميل مرة أخرى) */
export async function isCached() {
  try { const c = await caches.open('siraj-asr-1'); const hits = await Promise.all(FILES.map(f => c.match(MODEL + f))); return hits.every(Boolean); } catch { return false; }
}

/** يجهّز العامل والنموذج مرة واحدة في الجلسة كلها */
export function prepare(onProgress) {
  progressFn = onProgress;
  if (ready) return ready;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  ready = new Promise((res, rej) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') progressFn?.(data.done / data.total, data.stage);
      else if (data.type === 'ready') res();
      else if (data.type === 'result' || data.type === 'error') { const w = waiting.get(data.id); waiting.delete(data.id); data.type === 'error' ? w?.rej(new Error(data.message)) : w?.res(data); }
      if (data.type === 'error' && data.id === undefined) rej(new Error(data.message));
    };
    worker.onerror = e => rej(new Error(e.message || 'worker'));
  });
  ready.catch(() => { worker?.terminate(); worker = null; ready = null; });
  worker.postMessage({ type: 'load', base: MODEL, files: FILES, total: TOTAL });
  return ready;
}

/** يتعرّف على مقطع صوتي (16 كيلوهرتز) ويطابقه بكلمات النص (رموز كل كلمة) */
export function recognize(audio, target, before = [], back = 0) {
  const id = ++seq;
  return new Promise((res, rej) => { waiting.set(id, { res, rej }); worker.postMessage({ type: 'run', id, audio, target, before, back }, [audio.buffer]); });
}

// ——— المايك وكشف الكلام والوقفات ———
const RATE = 16000, FRAME = 320; // 20 مللي ثانية
export class Listener {
  constructor({ onSegment, onLevel, onSpeech }) { Object.assign(this, { onSegment, onLevel, onSpeech }); }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    let ctx; try { ctx = new AudioContext({ sampleRate: RATE }); } catch { ctx = new AudioContext(); }
    this.ctx = ctx; await ctx.resume();
    const src = ctx.createMediaStreamSource(this.stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
    mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    this.nodes = [src, proc, mute];
    const ratio = ctx.sampleRate / RATE;
    let carry = new Float32Array(0), raw = new Float32Array(0);
    // حالة الكشف
    let floor = 0.003, speaking = false, voiced = 0, silent = 0, seg = [], pre = [];
    const flush = () => {
      if (voiced >= 15) { // 300 مللي ثانية كلام على الأقل
        const n = seg.reduce((a, f) => a + f.length, 0), out = new Float32Array(n); let o = 0;
        for (const f of seg) { out.set(f, o); o += f.length; }
        this.onSegment(out);
      }
      seg = []; voiced = 0; silent = 0; speaking = false; this.onSpeech?.(false);
    };
    this.flush = flush;
    const frame = f => {
      let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i];
      const rms = Math.sqrt(e / f.length), thr = Math.max(floor * 2.6, 0.006);
      this.onLevel?.(Math.min(1, rms / (thr * 4)));
      const loud = rms > thr;
      if (!speaking) {
        if (!loud) floor = floor * 0.97 + rms * 0.03;
        pre.push(f); if (pre.length > 15) pre.shift(); // 300 مللي ثانية قبل بدء الكلام
        if (loud && ++voiced >= 4) { speaking = true; seg = pre.slice(); pre = []; this.onSpeech?.(true); } else if (!loud) voiced = 0;
        return;
      }
      seg.push(f);
      if (loud) { voiced++; silent = 0; } else silent++;
      const len = seg.length;
      if (silent >= 40) flush(); // وقفة 0.8 ثانية
      else if (len >= 1200) { // 24 ثانية: يُقطع عند أهدأ لحظة في آخر 4 ثوانٍ
        let best = len - 1, bv = Infinity;
        for (let i = len - 200; i < len; i++) { let s = 0; const g = seg[i]; for (let k = 0; k < g.length; k++) s += g[k] * g[k]; if (s < bv) { bv = s; best = i; } }
        const rest = seg.slice(best + 1); seg = seg.slice(0, best + 1); flush(); seg = rest; speaking = true; voiced = 15; this.onSpeech?.(true);
      }
    };
    proc.onaudioprocess = e => {
      const inp = e.inputBuffer.getChannelData(0);
      let samples;
      if (ratio === 1) samples = inp;
      else { // تحويل بسيط إلى 16 كيلوهرتز بمتوسط كل نافذة
        const r = new Float32Array(raw.length + inp.length); r.set(raw); r.set(inp, raw.length);
        const n = Math.floor(r.length / ratio); samples = new Float32Array(n);
        for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.floor((i + 1) * ratio); let s = 0; for (let k = a; k < b; k++) s += r[k]; samples[i] = s / Math.max(1, b - a); }
        raw = r.slice(Math.floor(n * ratio));
      }
      const all = new Float32Array(carry.length + samples.length); all.set(carry); all.set(samples, carry.length);
      let o = 0; for (; o + FRAME <= all.length; o += FRAME) frame(all.slice(o, o + FRAME));
      carry = all.slice(o);
    };
  }
  stop(final = true) {
    if (final && this.flush) this.flush();
    this.nodes?.forEach(n => { try { n.disconnect(); } catch {} });
    if (this.nodes) this.nodes[1].onaudioprocess = null;
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx?.close().catch(() => {});
    this.nodes = this.stream = this.ctx = this.flush = null;
  }
}
