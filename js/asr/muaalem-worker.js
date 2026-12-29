// عامل التسميع بمحرك «المعلّم القرآني» (obadx/muaalem-fastconformer-base-v1)، لنسخة التجربة.
// تشغيل النموذج مأخوذ من web/inference.js في https://github.com/obadx/quran-muaalem (Copyright (c) 2025 obadx، رخصة QML 1.1 في assets/muaalem)
// وعُدّل لسراج في 29 ديسمبر 2026: يعمل في الخلفية بخيط واحد، ويمرّر الاحتمالات إلى جلسة سراج نفسها.
// عامل عادي لا وحدة: محرك LiteRT يُحمَّل بـ importScripts.
const CACHE = 'siraj-asr-muaalem-1', HF = 'https://huggingface.co/obadx/muaalem-fastconformer-base-v1/resolve/main/'; // CACHE: الاسم نفسه في tasmee.js
const FILES = ['fastconformer_streaming_processor_f32.tflite', 'fastconformer_streaming_int8.tflite'];
const PH = 4, TF = 9, CACHES = 12; // مواضع الأصوات والتفخيم والذاكرة في مخارج النموذج
let session = null;

async function grab(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); onBytes(b.byteLength); return b; } } catch { /* */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error('http ' + res.status);
  const size = Number(res.headers.get('content-length')) || 0, reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.byteLength; onBytes(value.byteLength); }
  if (size && got < size) throw new Error('cut'); // انقطع التحميل
  const buf = new Uint8Array(got); let o = 0; while (parts.length) { const p = parts.shift(); buf.set(p, o); o += p.byteLength; }
  try { await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* */ }
  return buf;
}

async function load({ total }) {
  const [core, { Session }, { Pcm, MuaalemEar }, { tune, MUAALEM }] = await Promise.all([import('../../assets/vendor/litert/core.js'), import('./session.js'), import('./muaalem-ear.js'), import('./tajweed.js')]);
  let done = 0, last = 0;
  const tick = n => { done += n; const now = Date.now(); if (now - last > 120) { last = now; postMessage({ type: 'progress', done: Math.min(done, total), total }); } };
  const home = new URL('../../assets/vendor/litert/', self.location.href).href;
  self.Module = { locateFile: f => home + f, print() {}, printErr() {} }; // وإلا بحث عن ملفه بجوار هذا العامل
  await core.loadLiteRt(home, { threads: false });
  const make = async f => core.loadAndCompile(await grab(HF + f, tick), { accelerator: 'wasm', cpuOptions: { numThreads: 1 } });
  const processor = await make(FILES[0]), model = await make(FILES[1]);
  postMessage({ type: 'progress', done: total, total, stage: 'init' });
  const zero = model.getInputDetails().slice(1).map(d => ({ shape: [...d.shape], make: () => new (d.dtype === 'int32' ? Int32Array : Float32Array)(d.shape.reduce((a, b) => a * b, 1)) }));
  let mem = null;
  const wipe = () => { mem?.forEach(t => t.delete()); mem = null; };
  const net = {
    reset: wipe,
    async mel(x) {
      const a = new core.Tensor(x, [1, x.length]), n = new core.Tensor(new Int32Array([x.length]), [1]);
      try { const out = await processor.run([a, n]), d = (await out[0].data()).slice(); out.forEach(t => t.delete()); return d; } finally { a.delete(); n.delete(); }
    },
    async step(x) {
      mem ||= zero.map(z => new core.Tensor(z.make(), z.shape));
      const a = new core.Tensor(x, [1, 80, 57]), was = mem; mem = null;
      try {
        const out = await model.run([a, ...was]), ph = (await out[PH].data()).slice(), tf = (await out[TF].data()).slice();
        out.forEach((t, i) => { if (i < CACHES) t.delete(); });
        mem = out.slice(CACHES); return { ph: soft(ph, 44), tf: soft(tf, 5) };
      } finally { a.delete(); was.forEach(t => t.delete()); }
    },
  };
  tune(MUAALEM);
  await net.mel(new Float32Array(8680)); await net.step(new Float32Array(80 * 57)); wipe(); // تسخين: أول قراءة أبطأ من غيرها
  session = new Session(null, m => postMessage(m), { mel: new Pcm(), ear: new MuaalemEar(net) });
}
/** المخارج إلى لوغاريتم الاحتمال */
function soft(x, w) {
  for (let i = 0; i < x.length; i += w) { let m = -Infinity, s = 0; for (let j = 0; j < w; j++) m = Math.max(m, x[i + j]); for (let j = 0; j < w; j++) s += Math.exp(x[i + j] - m); s = m + Math.log(s); for (let j = 0; j < w; j++) x[i + j] -= s; }
  return x;
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') { await load(data); postMessage({ type: 'ready' }); }
    else if (data.type === 'begin') session.begin(data.words, data.at, data.before, data.pages, data.chosen);
    else if (data.type === 'seek') session.seek(data.at, data.chosen);
    else if (data.type === 'pcm') await session.push(data.x);
    else if (data.type === 'end') { await session.end(data.cut); if (data.id) postMessage({ type: 'flushed', id: data.id }); }
  } catch (err) { postMessage({ type: 'error', load: data.type === 'load', message: String(err?.message || err) }); }
};
