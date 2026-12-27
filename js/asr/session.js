// جلسة التسميع المتدفقة: يصل الصوت قطعًا صغيرة، فيقرؤها النموذج مرتين أو ثلاثًا في الثانية والقارئ ما زال يتكلم.
// الكلمة تنكشف حين تُسمع كاملة (live)، ويُحكم عليها وعلى تجويدها بعد أن يتجاوزها القارئ بأقل من ثانية (words)،
// ثم يُحذف ما حُكم عليه من أول الصوت فلا يبطئ الجهاز مهما طال النَّفَس. لا تعرف هذه الوحدة النموذج ولا الشاشة.
import { MelStream } from './mel.js';
import { decodeFrames } from './decode.js';
import { follow, wordState, judge, pace, Tempo } from './tajweed.js';

const RATE = 16000, STEP = 0.24, SETTLE = 0.7, LEAD = 0.4;
// الاستعاذة قبل القراءة (ليست من السورة): تُعرف فلا تُحسب خطأ
const ISTIADHA = ['ءَعُۥۥذُ', 'بِللَااهِ', 'مِنَ', 'ششَيطَاانِ', 'ررَجِۦۦم'].map(s => ({ d: [[s, []], 0, 0], pre: true }));

export class Session {
  /** run(mel, F) ← {lp, tf, T}، emit(رسالة) */
  constructor(run, emit) { this.run = run; this.emit = emit; this.mel = new MelStream(); this.gen = 0; this.busy = false; this.cost = 0.1; }

  /** words: كلمات السورة [{d, k, u}] بالترتيب، at: أول كلمة تُقرأ، before: كلمات البسملة إن لم تكن من السورة */
  /** pages: أول كلمة في كل صفحة من صفحات المصحف. لا يُبحث عن القراءة خارج الصفحة المفتوحة، فلا يقفز بين المتشابهات */
  begin(words, at, before = [], pages = [0]) {
    const pre = ISTIADHA.concat(before.map(d => ({ d, pre: true })));
    this.pre = pre.length; this.W = pre.concat(words); this.pages = pages.map((p, i) => i ? p + pre.length : 0); this.at = at + this.pre; this.tempo = new Tempo(); this.inbox = []; this.gen++; this.breath();
  }
  seek(at) { this.at = at + this.pre; this.inbox = []; this.gen++; this.breath(); }
  /** حدود البحث: صفحة الكلمة المنتظرة، ومعها أول الصفحة التالية إذا اقترب القارئ من آخرها */
  range() {
    let i = 0; while (i + 1 < this.pages.length && this.pages[i + 1] <= this.at) i++;
    const end = this.pages[i + 1] ?? this.W.length;
    return { lo: this.pages[i], hi: end, over: Math.min(this.W.length, end + 40) };
  }
  /** يحاذي من موضع القارئ. فإن لم يشبه ما سُمع موضعَه انتظر حتى يتبيّن، ثم انتقل إلى الآية التي يقرؤها من الصفحة المفتوحة نفسها.
   *  hold: لم يتبيّن الموضع بعد، فلا يُكشف شيء ولا يُحكم */
  locate(heard, final) {
    const { lo, hi, over } = this.range(), n = heard.length, near = follow(heard, this.W, this.at, { fresh: this.fresh, lo, hi: over, final });
    if (this.sure && near.cost > 0.8 + n * 0.26 ) { if (this.from !== undefined) this.at = this.from; return { ...near, hold: true }; } // ليس من هذه الصفحة
    if (!this.fresh || this.sure || near.cost <= 0.8 + n * 0.12) { if (n >= 14) this.sure = true; return near; }
    if (n < 10 && !final) return { ...near, hold: true };
    const far = follow(heard, this.W, this.at, { free: true, lo: Math.max(lo, lo ? 0 : this.pre), hi, final });
    if (far.visits.length > 1 && near.cost - far.cost >= 1.5 && far.cost <= 0.8 + n * (n >= 20 ? 0.17 : 0.12)) { if (n >= 18) { this.from = this.at; this.at = far.visits[0].w; this.sure = true; } return far; }
    if (near.cost <= 1 + n * 0.17) return near;
    return { ...near, hold: true };
  }
  breath() { this.mel.reset(); this.mel.push(new Float32Array(LEAD * RATE)); this.off = -LEAD; this.skip = -1; this.done = this.told = -1; this.fresh = true; this.seen = 0; this.hits = 0; this.sure = false; this.from = undefined; }

  push(x) { this.inbox?.push(x); return this.pump(); }
  /** سكت القارئ: يُحكم على ما بقي */
  end() { this.inbox?.push(null); return this.pump(); }

  async pump() {
    if (this.busy || !this.W) return;
    this.busy = true;
    try {
      for (;;) {
        let final = false;
        while (this.inbox.length && !final) { const x = this.inbox.shift(); if (x) { this.mel.push(x); this.seen += x.length / RATE; } else final = true; }
        if (!final && this.seen < STEP) break;
        this.seen = 0; await this.step(final);
      }
    } finally { this.busy = false; }
  }

  async step(final) {
    const gen = this.gen, { mel, W, pre } = this, now = this.off + mel.n / RATE, t0 = performance.now();
    if (now < 0.25) { if (final) this.breath(); return; }
    const { data, F } = mel.mel(40), r = await this.run(data, F);
    if (gen !== this.gen) return;
    const ms = performance.now() - t0; this.cost = this.cost * 0.7 + 0.3 * ms / 1000 / (F / 100);
    const S = { ...decodeFrames(r.lp, r.tf, r.T, this.off, this.skip), words: W };
    const { visits, hold } = this.locate(S.heard, final); if (hold && !final) return;
    const last = visits[visits.length - 1], n = visits.length;
    if (!last) { if (final) this.breath(); return; }
    let upto = n; // الكلمات التي استقرّ الحكم عليها
    if (final) {
      last.final = true; S.lastW = -1;
      if (last.partial && last.reach < last.s.length * 0.7 && (n > 1 || this.hits)) upto = n - 1; // كلمة قُطعت في وسطها: تُعاد
    } else {
      S.lastW = last.w; upto = 0;
      while (upto < n - 1 && S.t[visits[upto].h1] < now - SETTLE) upto++;
    }
    const state = visits.map(v => wordState(v, S));
    const settled = visits.slice(0, upto), good = state.filter((s, i) => i < upto && s.ok).length;
    this.hits += good;
    // كلام لا يشبه الموضع: لا يُحاسب عليه
    const lost = hold || !this.hits || (upto >= 3 && good < upto * 0.4);
    if (!lost || final) pace(settled, S, this.tempo);
    const out = [], miss = []; let prev = this.fresh && this.done < 0 ? this.at - 1 : null;
    if (!lost) settled.forEach((v, i) => {
      const from = S.t[v.h0]; if (from < this.done - (v.w > this.told ? 0.5 : 0.02)) { prev = v.w; return; } // حُكم عليها من قبل (والزمن يتزحزح قليلًا بين قراءة وأخرى)
      if (prev !== null && v.w > prev + 1 && v.w - prev <= 13) for (let w = prev + 1; w < v.w; w++) if (!W[w].pre) miss.push(w - pre);
      prev = this.told = v.w; this.done = S.t[v.h1] ?? now;
      if (W[v.w].pre) return;
      const s = state[i], notes = s.ok ? judge(v, S, this.tempo).map(x => ({ ...x, w: x.w - pre })).filter(x => x.w >= 0) : [];
      out.push({ w: v.w - pre, ok: s.ok, letter: s.letter || null, vowel: s.vowel || null, notes });
    });
    const live = lost && !final ? [] : visits.slice(upto).filter((v, i) => !v.partial && !W[v.w].pre && state[upto + i].ok).map(v => v.w - pre);
    if (final) {
      const w = upto ? visits[upto - 1].w + 1 : this.at;
      if (!lost) this.at = Math.max(w, pre);
      if (lost && S.heard.length < 6) { this.breath(); return; }
      this.emit({ type: 'words', words: out, miss, live: [], at: this.at - pre, final, lost, ms });
      this.breath(); return;
    }
    this.emit({ type: 'words', words: out, miss, live, at: (upto < n ? visits[upto].w : this.at) - pre, final, ms });
    // تخفيف: يُحذف ما حُكم عليه إن طال النَّفَس، بحسب سرعة الجهاز
    const keep = Math.max(2.5, Math.min(8, 0.35 / this.cost));
    if (!lost && upto && now - Math.max(0, this.off) > keep) {
      const cut = S.t[visits[upto].h0], f = Math.floor((cut - 0.5 - this.off) * 100);
      if (f > 60) { mel.drop(f); this.off += f / 100; this.skip = cut - 0.03; this.at = visits[upto].w; this.fresh = false; this.done = cut; }
    } else if (now - this.off > 26) { this.at = visits[upto]?.w ?? this.at; this.breath(); }
  }
}
