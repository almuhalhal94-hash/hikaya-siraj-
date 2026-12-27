// «سمّعني»: يسمع القارئ من المايك ويمرّر صوته أولًا بأول إلى عامل التسميع في الخلفية (worker.js).
// الصوت لا يغادر الجهاز ولا يُحفظ: يُمرَّر إلى النموذج ثم يُرمى.
const MODEL = new URL('../../assets/tajweed/model.onnx', import.meta.url).href;
const TOTAL = 23181366, CACHE = 'siraj-asr-2';
export const MODEL_MB = Math.round(TOTAL / 1048576);

export const supported = () => !!(navigator.mediaDevices?.getUserMedia && window.Worker && window.WebAssembly && window.caches && window.isSecureContext);

let worker = null, ready = null, progressFn = null, listenFn = null, seq = 0;
const flushes = new Map();

/** هل النموذج محفوظ في الجهاز من قبل؟ (فلا يُسأل الأهل عن التحميل مرة أخرى) */
export async function isCached() { try { return !!(await (await caches.open(CACHE)).match(MODEL)); } catch { return false; } }

/** يجهّز العامل والنموذج مرة واحدة في الجلسة كلها */
export function prepare(onProgress) {
  progressFn = onProgress;
  if (ready) return ready;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  ready = new Promise((res, rej) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') progressFn?.(data.done / data.total, data.stage);
      else if (data.type === 'ready') res();
      else if (data.type === 'words') listenFn?.(data);
      else if (data.type === 'flushed') { flushes.get(data.id)?.(); flushes.delete(data.id); }
      else if (data.type === 'error') { if (data.load) rej(new Error(data.message)); else listenFn?.(data); }
    };
    worker.onerror = e => rej(new Error(e.message || 'worker'));
  });
  ready.catch(() => { worker?.terminate(); worker = null; ready = null; });
  worker.postMessage({ type: 'load', url: MODEL, total: TOTAL });
  return ready;
}

/** يبدأ متابعة سورة: words [{d, k, u}]، at أول كلمة، before كلمات البسملة، on(نتيجة) */
export function begin(words, at, before, pages, on) { listenFn = on; worker.postMessage({ type: 'begin', words, at, before, pages }); }
export const seek = at => worker?.postMessage({ type: 'seek', at });
export function end() { listenFn = null; }
const feed = x => worker?.postMessage({ type: 'pcm', x }, [x.buffer]);
const breath = () => worker?.postMessage({ type: 'end' });
/** ينتظر حتى يُحكم على كل ما وصل */
export const flush = () => new Promise(res => { if (!worker) { res(); return; } const id = ++seq; flushes.set(id, res); worker.postMessage({ type: 'end', id }); setTimeout(res, 6000); });

// ——— المايك وكشف الكلام والوقفات ———
const RATE = 16000, FRAME = 320, PAUSE = 25, LEAD = 15; // الإطار 20 مللي ثانية، والوقفة نصف ثانية
export class Listener {
  constructor({ onLevel, onSpeech }) { Object.assign(this, { onLevel, onSpeech }); }
  async start() {
    // كتم الضوضاء يأكل أواخر المدود والغنن، فيُطلب الصوت كما هو
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
    let ctx; try { ctx = new AudioContext({ sampleRate: RATE }); } catch { ctx = new AudioContext(); }
    this.ctx = ctx; await ctx.resume();
    let src; try { src = ctx.createMediaStreamSource(this.stream); } catch { ctx.close(); ctx = this.ctx = new AudioContext(); await ctx.resume(); src = ctx.createMediaStreamSource(this.stream); } // فايرفوكس لا يقبل معدّلًا غير معدّل المايك
    const ratio = ctx.sampleRate / RATE, proc = ctx.createScriptProcessor(ratio > 1.5 ? 4096 : 2048, 1, 1), mute = ctx.createGain();
    mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    this.nodes = [src, proc, mute];
    let carry = new Float32Array(0), raw = new Float32Array(0), floor = 0.003, voiced = 0, silent = 0, pre = [], out = [];
    this.talking = false;
    const send = () => { if (!out.length) return; const x = new Float32Array(out.length * FRAME); out.forEach((f, i) => x.set(f, i * FRAME)); out = []; feed(x); };
    const frame = f => {
      let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i];
      const rms = Math.sqrt(e / f.length), thr = Math.max(floor * 2.6, 0.006), loud = rms > (this.talking ? thr * 0.6 : thr);
      this.onLevel?.(Math.min(1, rms / (thr * 4)));
      if (!this.talking) {
        if (!loud) floor = floor * 0.97 + rms * 0.03;
        pre.push(f); if (pre.length > LEAD) pre.shift();
        if (!loud) voiced = 0;
        else if (++voiced >= 3) { this.talking = true; silent = 0; out = pre; pre = []; this.onSpeech?.(true); }
        return;
      }
      out.push(f);
      if (loud) silent = 0;
      else if (++silent >= PAUSE) { send(); breath(); this.talking = false; voiced = 0; this.onSpeech?.(false); }
    };
    proc.onaudioprocess = e => {
      const inp = e.inputBuffer.getChannelData(0);
      let samples = inp;
      if (ratio !== 1) { // تحويل بسيط إلى 16 كيلوهرتز بمتوسط كل نافذة
        const r = new Float32Array(raw.length + inp.length); r.set(raw); r.set(inp, raw.length);
        const n = Math.floor(r.length / ratio); samples = new Float32Array(n);
        for (let i = 0; i < n; i++) { const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio)); let s = 0; for (let k = a; k < b; k++) s += r[k]; samples[i] = s / (b - a); }
        raw = r.slice(Math.floor(n * ratio));
      }
      const all = new Float32Array(carry.length + samples.length); all.set(carry); all.set(samples, carry.length);
      let o = 0; for (; o + FRAME <= all.length; o += FRAME) frame(all.slice(o, o + FRAME));
      carry = all.slice(o); send();
    };
  }
  stop() {
    this.nodes?.forEach(n => { try { n.disconnect(); } catch { /* */ } });
    if (this.nodes) this.nodes[1].onaudioprocess = null;
    if (this.talking) { this.talking = false; breath(); }
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx?.close().catch(() => {});
    this.nodes = this.stream = this.ctx = null;
  }
}
