// جلسة التسميع المتدفقة: يصل الصوت قطعًا صغيرة، فيقرؤها النموذج مرتين أو ثلاثًا في الثانية والقارئ ما زال يتكلم.
// الكلمة تنكشف حين تُسمع كاملة (live)، ويُحكم عليها وعلى تجويدها بعد أن يتجاوزها القارئ بأقل من ثانية (words)،
// ثم يُحذف ما حُكم عليه من أول الصوت فلا يبطئ الجهاز مهما طال النَّفَس. لا تعرف هذه الوحدة النموذج ولا الشاشة.
import { MelStream } from './mel.js';
import { Ear } from './ear.js';
import { decodeFrames } from './decode.js';
import { follow, forms, wordState, judge, pace, Tempo } from './tajweed.js';

const RATE = 16000, STEP = 0.24, BRISK = 0.16, SETTLE = 1.2, QUICK = 0.35, PLAIN_IN = 0.2, LEAD = 0.4, STUCK = 3.2, KEEP = 3, BEFORE = 0.5;
// الاستعاذة قبل القراءة (ليست من السورة): تُعرف فلا تُحسب خطأ
const ISTIADHA = ['ءَعُۥۥذُ', 'بِللَااهِ', 'مِنَ', 'ششَيطَاانِ', 'ررَجِۦۦم'].map(s => ({ d: [[s, []], 0, 0], pre: true }));

/** ما سُمع بحروف مقروءة: يُعرض لحظةً إلى أن يُعرف موضع القارئ، ثم تحل محله كلمات المصحف */
const PLAIN = { 'ں': 'ن', '۾': 'م', 'ڇ': '', 'ا': 'ا', 'ۥ': 'و', 'ۦ': 'ي', 'ٲ': 'ا', '۪': '', 'ـ': '', 'ۜ': '', 'ؙ': '' };
export const spell = heard => heard.slice(-22).replace(/([اۥۦںن۾م])\1+/g, '$1').replace(/^([^َُِ])\1/, '$1').replace(/([ء-ي])\1/g, '$1ّ').replace(/ّ([َُِ])/g, '$1ّ').replace(/./gu, c => PLAIN[c] ?? c);

const bones = s => s.replace(/[َُِاۥۦڇٲ۪ـؙۜ]/g, '').replace(/ں/g, 'ن').replace(/۾/g, 'م').replace(/(.)\1+/g, '$1'); // حروفها دون حركاتها ومدودها
const apart = (a, b) => { if (Math.abs(a.length - b.length) > 1) return 9; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = r; } return p[b.length]; };

export class Session {
  /** run: تشغيل النموذج كما في ear.js، emit(رسالة)، kit: {mel, ear} أذن أخرى (muaalem-ear.js) */
  constructor(run, emit, kit = null) { this.emit = emit; this.mel = kit?.mel || new MelStream(); this.ear = kit?.ear || new Ear(run); this.gen = 0; this.busy = false; this.gap = STEP; this.load = 0; }

  /** words: كلمات الصفحات [{d, k, u، pre: بسملة بين سورتين لا تُحاسب}] بالترتيب (k رقم الآية، ولا يتكرر بين السور)، at: أول كلمة تُنتظر، before: بسملة أول سورة */
  /** chosen: لمس القارئ الآية بنفسه، وإلا فهو يبدأ من حيث شاء من الصفحة. pages: أول كلمة في كل صفحة من صفحات المصحف. لا يُبحث عن القراءة خارج الصفحة المفتوحة، فلا يقفز بين المتشابهات */
  begin(words, at, before = [], pages = [0], chosen = false) {
    const pre = ISTIADHA.concat(before.map(d => ({ d, pre: true })));
    this.pre = pre.length; this.W = pre.concat(words); this.pages = pages.map((p, i) => i ? p + pre.length : 0); this.at = at + this.pre; this.multi = words.some(w => w.pre); this.chosen = chosen; this.tempo = new Tempo(); this.inbox = []; this.gen++; this.breath();
  }
  seek(at, chosen = true) { this.at = at + this.pre; this.chosen = chosen; this.inbox = []; this.gen++; this.breath(); }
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
    if (this.fresh && !this.sure && this.multi) { const f = this.among(heard, near, lo, hi, final); if (f) return f; }
    if (!this.fresh || this.sure || near.cost <= 0.8 + n * 0.12) { if (n >= 14 && !this.opening(near)) this.sure = true; return near; }
    if (n < 8 && !final) return { ...near, hold: true };
    const far = follow(heard, this.W, this.at, { free: true, lo: Math.max(lo, lo ? 0 : this.pre), hi, final });
    // أول آية قد تكون كلمة واحدة يقف عليها: «والعصر»
    const alone = far.visits.length === 1 && n >= 5 && far.cost <= 0.7 && !far.visits[0].partial;
    if ((far.visits.length > 1 || alone) && near.cost - far.cost >= 1.5 && far.cost <= (this.torn ? 1.8 : 0.8) + n * (n >= 20 ? 0.17 : 0.12)) { if (n >= 18) { this.from = this.at; this.at = far.visits[0].w; this.sure = true; } return { ...far, moved: true }; }
    // من لم يُتقن بعد (والطفل خاصة) يبعد كلامه عن المكتوب، فيُقبل موضعه المنتظر ما لم يكن في الصفحة موضع أقرب إلى ما قال
    if (near.cost <= 1 + n * (n >= 12 && near.cost <= far.cost + 0.5 ? 0.26 : 0.17)) return near;
    return { ...near, hold: true };
  }
  /** في الصفحة سور كثيرة، والقارئ يبدأ من أيها شاء. free: لم يقرأ بعد، أو أتمّ سورة، فلا موضع أولى من موضع؛
   *  وما اشتركت فيه سورتان («قل أعوذ برب») لا يُكشف حتى يتبيّن أيهما يقرأ */
  among(heard, near, lo, hi, final) {
    const n = heard.length, { W, at } = this, sura = w => Math.floor(W[w].k / 1000), free = !this.chosen || (at > 0 && W[at] && W[at - 1].k !== W[at].k && sura(at) !== sura(at - 1)) || W[at]?.pre;
    if (n < 5 || (!free && n < 12)) return free && !final ? { ...near, hold: true } : null;
    const far = follow(heard, W, at, { free: true, lo: Math.max(lo, lo ? 0 : this.pre), hi, final }), v = far.visits.find(x => !W[x.w].pre);
    if (!v) return this.opening(near) ? null : near.cost <= far.cost + 0.5 ? null : { ...near, hold: true };
    const s = sura(v.w); let a = v.w, b = v.w; while (a > lo && a > this.pre && sura(a - 1) === s) a--; while (b < hi && sura(b) === s) b++;
    const other = Math.min(...[[Math.max(lo, lo ? 0 : this.pre), a], [b, hi]].filter(([x, y]) => y > x).map(([x, y]) => follow(heard, W, at, { free: true, lo: x, hi: y, final }).cost), 99);
    if (free) {
      if (far.cost > 0.8 + n * 0.15) return null;
      if (!final && n < 30 && other - far.cost < 0.9) return { ...near, hold: true };
      if (n < 8 && !final) return { ...near, hold: true };
    } else if (near.cost - far.cost < 1.6) return other - near.cost < 0.6 && near.cost <= 0.8 + n * 0.12 ? { ...near, maybe: true } : null; // يشبه سورتين إلى الآن: يُتابَع في موضعه بلا قطع
    else if (sura(near.visits[0]?.w ?? at) === s || far.cost > (near.cost - far.cost > 3 ? 0.8 + n * 0.12 : 0.5 + n * 0.06)) return null;
    if (n >= 18) { this.from = at; this.at = far.visits[0].w; this.sure = true; }
    return { ...far, moved: true };
  }
  /** كلمة قالها وسكت ولم يُعرف موضعها (والطفل يقرأ كلمة كلمة): تُعرف بحروفها دون حركاتها، فلا يخفى موضعها لأنه أخطأ حركةً فيها */
  alone(heard) {
    const h = bones(heard), { lo, hi } = this.range(), { W, at } = this; if (h.length < 3 || heard.length > 24) return null;
    let best = null;
    for (let w = Math.max(lo, this.pre); w < hi; w++) {
      if (W[w].pre) continue;
      const b = Math.min(...forms(W[w]).map(f => apart(h, bones(f.s)))); if (b > (h.length >= 5 ? 1 : 0)) continue;
      const f = follow(heard, W, w, { lo: w, hi: w + 1, final: true }); if (f.visits.length !== 1 || f.visits[0].partial) continue;
      const c = f.cost + b + Math.min(1, (w < at ? at - w : (w - at) / 3) * 0.02);
      if (!best || c < best.c) best = { ...f, c, moved: true, lone: true };
    }
    return best;
  }
  /** ما سُمع إلى الآن استعاذة أو بسملة: لا يدل على السورة التي سيقرؤها */
  opening({ visits }) { return visits.every(v => this.W[v.w].pre); }
  breath() { this.mel.reset(); this.ear.clear(); this.mel.push(new Float32Array(LEAD * RATE)); this.off = -LEAD; this.skip = -1; this.done = this.told = -1; this.fresh = true; this.seen = 0; this.hits = 0; this.sure = this.torn = false; this.from = undefined; this.good = 0; this.stuck = this.tip = 0; this.early = new Map(); }
  /** مضت ثوانٍ قرأ فيها القارئ أصواتًا كثيرة ولم تتقدّم المتابعة (والمد الطويل صوت واحد فلا يُحسب تعثّرًا) */
  lagging(S, now) {
    if (now - this.good < STUCK) return false;
    let n = 0; for (let i = 1; i < S.heard.length; i++) if (S.t[i] > this.good && S.heard[i] !== S.heard[i - 1]) n++;
    return n >= 12 || now - this.off > 18;
  }
  /** تعثّرت المتابعة والقارئ ماضٍ في قراءته (أعاد من بعيد، أو انتقل، أو تكلّم): يُنسى ما مضى إلا آخر ثوانٍ، ويُبحث عن موضعه من جديد في الصفحة المفتوحة.
   *  وبه لا يطول الصوت المنتظر أبدًا فلا يبطؤ الجهاز */
  relocate(S, now) {
    let i = 0; while (i < S.heard.length && S.t[i] < now - 2.6) i++;
    const cut = i < S.heard.length ? S.t[i] - 0.05 : now - 0.4, f = Math.floor((cut - 0.5 - this.off) * 50) * 2;
    if (f > 0) this.forget(f);
    this.skip = this.done = cut; this.told = -1; this.fresh = this.torn = true; this.sure = false; this.from = undefined; this.hits = 0; this.good = now - 1; this.stuck++;
    this.emit({ type: 'seeking', times: this.stuck, at: this.at - this.pre });
  }

  forget(f) { if (this.ear.hop) f -= f % 4; this.mel.drop(f); this.ear.drop(f); this.off += f / 100; }

  push(x) { this.inbox?.push(x); return this.pump(); }
  /** سكت القارئ: يُحكم على ما بقي */
  end(cut = false) { this.inbox?.push(cut ? 'cut' : null); return this.pump(); }

  async pump() {
    if (this.busy || !this.W) return;
    this.busy = true;
    try {
      for (;;) {
        let final = false;
        while (this.inbox.length && !final) { const x = this.inbox.shift(); this.cut = x === 'cut'; if (x && !this.cut) { this.mel.push(x); this.seen += x.length / RATE; } else final = true; }
        if (!final && this.seen < this.gap) break;
        this.seen = 0; await this.step(final);
      }
    } finally { this.busy = false; }
  }

  notes(v, S) { return judge(v, S, this.tempo).map(x => ({ ...x, w: x.w - this.pre })).filter(x => x.w >= 0); }

  async step(final) {
    const gen = this.gen, { mel, ear, W, pre } = this, now = this.off + mel.n / RATE, t0 = performance.now();
    if (now < 0.25) { if (final) this.breath(); return; }
    const r = await ear.read(mel, final);
    if (gen !== this.gen) return;
    const ms = performance.now() - t0; this.gap = Math.max(BRISK, Math.min(STEP, ms / 500)); // الجهاز السريع يقرأ أكثر من غيره
    this.load = this.load * 0.8 + ms * 0.2; if (this.load > 320) ear.lean = true; else if (this.load < 180) ear.lean = false;
    const S = { ...decodeFrames(r.lp, r.tf, r.T, this.off, this.skip, ear.hop), words: W, cut: final && this.cut };
    let found = this.locate(S.heard, final);
    if (final && found.hold && !this.hits) found = this.alone(S.heard) || found;
    const { visits } = found; let { hold } = found;
    if (this.opening(found) && visits.length) this.good = now; // في البسملة: لم يتأخر
    const tip = visits.length && !hold && found.cost <= 0.8 + S.heard.length * 0.12 ? visits[visits.length - 1].w * 100 + visits[visits.length - 1].reach : 0;
    if (tip > this.tip) this.good = now; this.tip = tip; // المتابعة ماضية ولو لم تكتمل كلمة (مد طويل)
    if (hold && !final) { // لم يُعرف موضعه بعد: يرى ما نسمعه منه بحروفه
      if (S.heard.length > 1) this.emit({ type: 'hearing', text: spell(S.heard) });
      if (this.lagging(S, now)) this.relocate(S, now); return;
    }
    const last = visits[visits.length - 1], n = visits.length;
    if (!last) { if (final) this.breath(); return; }
    let upto = n; // الكلمات التي استقرّ الحكم عليها
    if (final) {
      last.final = true; S.lastW = -1;
      if (last.partial && last.reach < last.s.length * 0.7 && (n > 1 || this.hits)) upto = n - 1; // كلمة قُطعت في وسطها: تُعاد
    } else {
      S.lastW = last.w; upto = 0;
      if (!found.maybe) while (upto < n - 1 && S.t[visits[upto].h1] < now - SETTLE) upto++;
    }
    const state = visits.map(v => wordState(v, S));
    const settled = visits.slice(0, upto), good = state.filter((s, i) => i < upto && s.near).length;
    // وقف والباقي كلمة أو كلمات من موضعه نفسه: قِصَر ما سُمع لا يجعلها مجهولة ما دام أكثرها يشبه المكتوب
    if (hold && final && this.hits && good * 2 >= n && visits[0].w - this.told <= 1 && visits[0].w >= this.told) hold = false;
    this.hits += good;
    // كلام لا يشبه الموضع: لا يُحاسب عليه
    const plain = n > 1 && S.heard.length >= 6 && found.cost <= 0.4 + S.heard.length * 0.05; // يطابق الموضع مطابقة بيّنة: لا يُنتظر استقرار أول كلمة ليُكشف
    const lost = hold || (!this.hits && !plain) || (upto >= 3 && good < upto * 0.4);
    if (!lost || final) pace(settled, S, this.tempo);
    // الخطأ البيّن لا ينتظر استقرار الحكم: يُعرض فور أن تتفق عليه قراءتان متتاليتان ويُسمع بعد موضعه ما يكفي، ولو لم تكتمل الكلمة التالية
    const quick = [], seen = new Map();
    if (!final && !lost && !(this.torn && this.told < 0)) for (let i = upto; i < n; i++) {
      const v = visits[i], s = state[i], next = visits[i + 1], tail = !next;
      if (W[v.w].pre || (next && next.w !== v.w + 1) || (tail && v.partial) || S.t[v.h0] < this.done - 0.5 || (s.ok ? tail : !(s.near && s.fix))) continue;
      const notes = s.ok ? this.notes(v, S) : [], was = this.early.get(v.w), key = s.ok ? notes.map(x => x.c + x.k + x.w).join() : s.fix.t + s.fix.want + s.fix.got + s.fix.on;
      if (was?.sent || !key) continue;
      const since = now - (s.ok || s.fix.end ? S.t[v.h1] : S.t[s.fix.i]), sent = (s.fix?.plain ? since > PLAIN_IN : was?.key === key && since > QUICK) && !(tail && s.fix.end);
      const said = { w: v.w - pre, ok: s.ok, near: s.near, fix: s.fix, notes };
      if (sent) quick.push(said);
      seen.set(v.w, { key, sent, said });
    }
    for (const [w, e] of this.early) if (e.sent) seen.set(w, e);
    this.early = seen;
    const out = [], miss = []; let prev = this.fresh && this.done < 0 && !found.moved ? this.at - 1 : null;
    if (!lost) settled.forEach((v, i) => {
      const from = S.t[v.h0]; if (from < this.done - (v.w > this.told ? 0.5 : 0.02)) { prev = v.w; return; } // حُكم عليها من قبل (والزمن يتزحزح قليلًا بين قراءة وأخرى)
      // المتروك: ما بينها وبين التي قبلها. ومن بدأ من موضع آخر أو سورة أخرى لا يُحاسب إلا على أول آيته التي بدأ منها
      if (prev === null && this.told < 0 && this.fresh) { prev = v.w - 1; while (!found.lone && W[prev]?.k === W[v.w].k && !W[prev].pre && !W[v.w].pre) prev--; }
      if (prev !== null && v.w > prev + 1 && v.w - prev <= 17) { let a = prev + 1; for (let w = a; w < v.w; w++) if (W[w].pre) a = w + 1; for (let w = a; w < v.w; w++) miss.push(w - pre); }
      const cutIn = this.torn && this.told < 0; // أول كلمة بعد البحث عن الموضع: أولها مختلط بما قبلها
      prev = this.told = v.w; this.done = S.t[v.h1] ?? now;
      if (W[v.w].pre) return;
      const s = state[i], next = visits[i + 1];
      if (!s.ok && (cutIn || (next && next.w !== v.w + 1))) return; // قطعها ليعيد أو ينتقل: آخرها مختلط بما بعدها فلا يُحكم عليها
      const notes = s.ok ? this.notes(v, S) : [], early = this.early.get(v.w); this.early.delete(v.w);
      const said = { w: v.w - pre, ok: s.ok, near: s.near, fix: s.fix, ask: s.ask, notes };
      out.push(early?.sent ? { ...(s.ok && !notes.length ? early.said : said), sent: true } : said); // sent: عُرض خطؤها مبكرًا فلا يُعاد، ولا يسقط إن ضعف السماع بعده
    });
    // الكلمة التي هو فيها الآن: تظهر من نصفها إن طابق ما سُمع منها، ولا ينتظر آخرها (فقد يكون فيها مد طويل)
    const now1 = !lost && !final && !found.maybe && last.partial && !W[last.w].pre && n > 1 && last.reach >= Math.max(2, last.s.length * 0.5) && last.extra.length < 2 && !last.map.slice(0, last.reach).some((h, i) => h >= 0 && S.heard[h] !== last.s[i]) ? last.w - pre : -1;
    const live = lost && !final ? [] : visits.slice(upto).filter((v, i) => !v.partial && !W[v.w].pre && state[upto + i].ok).map(v => v.w - pre);
    if (final) {
      const w = upto ? visits[upto - 1].w + 1 : this.at;
      if (!lost) { this.at = Math.max(w, pre); if (out.length) this.chosen = true; }
      if (lost && S.heard.length < 6) { this.breath(); return; }
      this.emit({ type: 'words', words: out, miss, live: [], at: this.at - pre, final, lost, ms });
      this.breath(); return;
    }
    if (out.length || quick.length || live.length || S.heard.length < 6) { this.good = now; if (out.length) this.stuck = 0; }
    else if (this.lagging(S, now)) { this.relocate(S, now); return; }
    this.emit({ type: 'words', words: out, quick, miss, live, now: now1, hear: this.told < 0 && !live.length && now1 < 0 && S.heard.length > 1 ? spell(S.heard) : '', at: (upto < n ? visits[upto].w : this.at) - pre, final, ms });
    // يُحذف من أول الصوت ما حُكم عليه، ويبقى أثره في ذاكرة الأذن فيُسمع ما بعده بسياقه
    if (!lost && upto && now - Math.max(0, this.off) > KEEP) {
      const cut = S.t[visits[upto].h0], f = Math.floor((cut - BEFORE - this.off) * 50) * 2;
      if (f > 40) { this.forget(f); this.skip = cut - 0.03; this.at = visits[upto].w; this.fresh = false; this.done = cut; }
    } else if (now - this.off > 26) { this.at = visits[upto]?.w ?? this.at; this.breath(); }
  }
}
