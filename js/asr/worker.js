// عامل التسميع: يعمل في الخلفية فلا تتجمد الواجهة، وداخل الجهاز فلا يُرسل صوت القارئ إلى أي مكان.
// النموذج: HisnLabs/tajweed-v2 (رخصة Apache-2.0) معدَّلًا بـ tools/tajweed_model.py، يسمع الأصوات نفسها
// (الحرف والحركة وطول المد والغنة والقلقلة والتفخيم) في قراءة واحدة سريعة، فيُعرف منه الحرف والحكم معًا.
import * as ort from '../../assets/vendor/ort/ort.wasm.min.mjs';
import { Session } from './session.js';

ort.env.wasm.wasmPaths = new URL('../../assets/vendor/ort/', import.meta.url).href;
ort.env.wasm.numThreads = 1;

const CACHE = 'siraj-asr-2'; // الاسم نفسه في tasmee.js
let model = null, session = null;

// التحميل مع نسبة التقدّم، ومن ذاكرة المتصفح إن سبق
async function grab(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; } } catch { /* */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error('http ' + res.status);
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.byteLength; onBytes(value.byteLength); }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.byteLength; }
  try { await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* */ }
  return buf.buffer;
}

const riwaya = () => new ort.Tensor('int64', BigInt64Array.from([0n]), [1]); // حفص عن عاصم
async function run(mel, F) {
  const r = await model.run({ mel: new ort.Tensor('float32', mel, [1, 80, F]), riwaya: riwaya() });
  return { lp: r.logprobs.data, tf: r.tafkhim.data, T: r.logprobs.dims[1] };
}

async function load({ url, total }) {
  let done = 0, last = 0;
  const buf = await grab(url, n => { done += n; const now = Date.now(); if (now - last > 120) { last = now; postMessage({ type: 'progress', done, total }); } });
  postMessage({ type: 'progress', done: total, total, stage: 'init' });
  model = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  await run(new Float32Array(80 * 100).fill(-1), 100); // تسخين: أول قراءة أبطأ من غيرها
  session = new Session(run, m => postMessage(m));
  caches.delete('siraj-asr-1').catch(() => {}); // النموذج القديم
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') { await load(data); postMessage({ type: 'ready' }); }
    else if (data.type === 'begin') session.begin(data.words, data.at, data.before, data.pages);
    else if (data.type === 'seek') session.seek(data.at);
    else if (data.type === 'pcm') await session.push(data.x);
    else if (data.type === 'end') { await session.end(); if (data.id) postMessage({ type: 'flushed', id: data.id }); }
  } catch (err) { postMessage({ type: 'error', load: data.type === 'load', message: String(err?.message || err) }); }
};
