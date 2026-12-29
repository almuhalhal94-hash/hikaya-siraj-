// عامل التسميع بمحرك «تلاوة» (Tilawa، ‏@tilawa/core 3.0.0، رخصة MIT في assets/vendor/tilawa)، لنسخة التجربة.
// المحرك يتابع القارئ ويحكم بنفسه، وهذا الملف يترجم أحكامه إلى رسائل سراج. الصوت لا يخرج من الجهاز، والإحصاء المجهول مطفأ لأن المستخدمين أطفال.
import { createTilawa } from '../../assets/vendor/tilawa/tilawa.js';
import { explain } from './tilawa-map.js';

const RATE = 16000, TAIL = 0.5, SETTLE = 2; // SETTLE: تثبت الكلمة صحيحةً بعد أن يتجاوزها القارئ بكلمتين بلا اعتراض من المحرك
const NEED = ['short_vowel', 'consonant_other']; // بلا هذين لا يكشف المحرك اللحن الجلي
let engine = null, desk = null;

async function load({ total }) {
  const part = {}; let last = 0;
  engine = await createTilawa({
    telemetry: false, threads: 1, wasmPaths: new URL('../../assets/vendor/ort/', import.meta.url).href,
    onProgress: p => {
      if (p.stage === 'warmup') { postMessage({ type: 'progress', done: total, total, stage: 'init' }); return; }
      part[p.stage] = p.loaded; const now = Date.now();
      if (now - last > 120) { last = now; postMessage({ type: 'progress', done: Math.min(total, Object.values(part).reduce((a, b) => a + b, 0)), total }); }
    },
  });
  desk = new Desk(engine, m => postMessage(m));
}

export class Desk {
  constructor(engine, emit) { Object.assign(this, { engine, emit, S: null, line: Promise.resolve() }); }
  begin(words, at, before, pages, chosen) {
    Object.assign(this, { W: words, pages }); this.ix = new Map(); this.ref = [];
    let key = -1, n = 0;
    words.forEach((w, i) => {
      if (w.pre) { this.ref.push(null); return; }
      if (w.k !== key) { key = w.k; n = 0; }
      const s = Math.floor(w.k / 1000), a = w.k % 1000 + 1;
      this.ref.push({ s, a }); this.ix.set(`${s}:${a}:${++n}`, i);
      if (JOINED[`${s}:${a}`] === n) this.ix.set(`${s}:${a}:${++n}`, i);
    });
    this.seek(at, chosen);
  }
  seek(at, chosen = true) { this.drop(); this.at = at; this.chosen = chosen; }
  drop() { this.S?.dispose(); this.S = null; }
  /** المقطع المعلن: من موضع القارئ (أو أول الصفحة إن لم يختر) إلى آخر الصفحة التالية */
  open() {
    let p = 0; while (p + 1 < this.pages.length && this.pages[p + 1] <= this.at) p++;
    let a = this.chosen ? this.at : this.pages[p], b = (this.pages[p + 2] ?? this.W.length) - 1;
    while (a < b && !this.ref[a]) a++; while (b > a && !this.ref[b]) b--;
    const from = this.ref[a], to = this.ref[b], one = from.s === to.s;
    const S = this.engine.startMemorization(one ? { surah: from.s, fromAyah: from.a, toAyah: to.a } : { from: { surah: from.s, ayah: from.a }, to: { surah: to.s, ayah: to.a } }, { pronunciation: true, confirm: { after: 'next-word' } });
    Object.assign(this, { S, end: b, tip: -1, start: 0, last: 0, hinted: 0, heard: new Set(), told: new Map(), doubt: new Map() });
    S.subscribe(e => { if (this.S === S) this.hear(e); });
  }
  hear(e) {
    if (e.type === 'capabilities') { if (!NEED.every(c => e.supported.includes(c))) this.emit({ type: 'error', message: 'no pronunciation classes' }); return; }
    if (e.type === 'position') this.position(e); else if (e.type === 'checker') this.verdict(e);
  }
  position(e) {
    const o = e.observed[0], r = o && [o.span.start, o.span.end].map(w => this.ix.get(`${w.surah}:${w.ayah}:${w.word}`));
    if (e.state !== 'locked' || !o || r[0] === undefined || r[1] === undefined) {
      if (e.state === 'lost' && e.timeMs - this.last > 5000 && e.timeMs - this.hinted > 5000) { this.hinted = e.timeMs; this.emit({ type: 'seeking', times: 2, at: this.at }); }
      return;
    }
    this.last = e.timeMs; const [a, b] = r;
    if (b < this.tip - 1) for (const i of [...this.told.keys(), ...this.heard]) if (i >= Math.min(a, b)) { this.told.delete(i); this.heard.delete(i); } // رجع ليعيد: يُحكم عليها من جديد (والتزحزح بكلمة ليس رجوعًا)
    for (let i = a; i <= b; i++) this.heard.add(i);
    const live = []; for (let i = this.tip >= 0 && b > this.tip && a <= this.tip + 1 ? this.tip + 1 : a; i <= b; i++) if (!this.W[i].pre) live.push(i);
    this.tip = b; this.at = Math.min(b + 1, this.W.length); this.start = a;
    this.settle(b - SETTLE); this.send({ live });
  }
  /** ما تجاوزه القارئ ولم يعترض عليه المحرك: صحيح */
  settle(upto) {
    const ok = [];
    const doubt = new Set(this.doubt.values()); // عنده فيها شك لم يحسمه
    for (const i of this.heard) {
      if (i > upto || this.W[i].pre || this.told.has(i) || doubt.has(i)) continue;
      this.told.set(i, 'ok'); ok.push({ w: i, ok: true, near: true, notes: [] });
    }
    if (ok.length) this.send({ words: ok });
  }
  verdict(e) {
    const { surah: s, ayah: a, word: w } = e.location, i = this.ix.get(`${s}:${a}:${w}`); if (i === undefined) return;
    const gone = e.errorClass === 'omitted_word' || e.errorClass === 'skipped_passage';
    if (e.state === 'suspected' && !e.due) { this.doubt.set(e.id, i); return; }
    if (e.state !== 'suspected') this.doubt.delete(e.id);
    if (gone) {
      if (e.state === 'uncertain' || e.state === 'resolved') return;
      const miss = []; let j = i; do { if (!this.W[j].pre && this.told.get(j) !== 'ok') { miss.push(j); this.told.set(j, 'miss'); } j++; } while (e.errorClass === 'skipped_passage' && j < this.start && j < this.W.length);
      if (miss.length) this.send({ miss }); return;
    }
    if (e.state === 'resolved' || e.state === 'suspected') return;
    const x = explain(e, this.W[i].d), was = this.told.get(i); if (!x || was === 'err' || (was === 'ask' && x.ask)) return;
    if (x.note) { const n = [{ ...x.note, w: i }]; this.told.set(i, 'ok'); this.send({ words: [{ w: i, ok: true, near: true, notes: n }] }); return; }
    if (was === 'miss') return;
    this.told.set(i, x.ask ? 'ask' : 'err');
    this.send({ words: [x.ask ? { w: i, ok: true, near: true, ask: x.ask, notes: [] } : { w: i, ok: false, near: true, fix: x.fix, tell: true, notes: [] }] });
  }
  send(m) { this.emit({ type: 'words', words: [], quick: [], miss: [], live: [], now: -1, at: this.at, final: false, ms: 0, ...m }); }

  run(f) { return this.line = this.line.then(f, f); }
  push(x) { return this.run(async () => { if (!this.W) return; if (!this.S) this.open(); await this.S.pushAudio(x, RATE).catch(ended); }); }
  /** سكت القارئ. تبقى الجلسة ليعود فيكمل، إلا إذا أتمّ السورة أو الصفحات أو ضغط «انتهيت»، فيُحسم كل ما بقي */
  pause(cut, close) {
    return this.run(async () => {
      const S = this.S; if (!S) return;
      if (!cut) await S.pushAudio(hush(TAIL), RATE).catch(ended);
      const n = this.tip + 1, over = this.tip >= 0 && (this.tip >= this.end || n >= this.W.length || this.ref[n]?.s !== this.ref[this.tip]?.s);
      if (!close && (!over || cut)) return;
      await S.end().catch(ended); if (this.S !== S) return;
      this.doubt.clear(); if (this.tip >= 0) this.settle(this.tip);
      this.send({ final: true, lost: this.tip < 0 }); this.drop(); this.chosen = this.chosen || this.tip >= 0;
    });
  }
}
/** «بعد ما» كلمة واحدة في ترقيم سراج واثنتان عندهم */
const JOINED = { '2:181': 3, '8:6': 4, '13:37': 8 };
const ended = e => { if (e?.name !== 'SessionEndedError') throw e; };
/** سكوت فيه همس خفيف كهدوء الغرفة: يدفع آخر ما قيل إلى النموذج */
const hush = s => Float32Array.from({ length: s * RATE }, () => (Math.random() - 0.5) * 0.002);

if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') { await load(data); postMessage({ type: 'ready' }); }
    else if (data.type === 'begin') desk.begin(data.words, data.at, data.before, data.pages, data.chosen);
    else if (data.type === 'seek') desk.seek(data.at, data.chosen);
    else if (data.type === 'pcm') await desk.push(data.x);
    else if (data.type === 'end') { await desk.pause(data.cut, !!data.id); if (data.id) postMessage({ type: 'flushed', id: data.id }); }
    else if (data.type === 'stop') { desk.drop(); }
  } catch (err) { postMessage({ type: 'error', load: data.type === 'load', message: String(err?.message || err) }); }
};
