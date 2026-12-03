// وضع «سمّعني» في صفحة السورة: الطفل يقرأ، والقراءة تُطابق كلمةً كلمة فتُلوَّن كلمات المصحف نفسها:
// الصحيحة خضراء، والخطأ أحمر (لمسه يُظهر الصحيح ويُسمعه)، والمتروكة برتقالية. كل شيء داخل الجهاز.
import { store, content, fill, html, num } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';

const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.500" fill="currentColor"/></svg>';
const RANK = { ok: 1, miss: 2, err: 3 };

/** ctx: {root, t, n, meta, text, ayahEl, sheet, start, stopAudio, mark, mine, hidden: () => bool, setHidden} */
export function tasmee(ctx) {
  const { root, t, n, meta, text, ayahEl } = ctx;
  let pending = [], engine = null, listener = null, words = null, p = 0, from = 0, queue = Promise.resolve(), busy = 0, on = false, listening = false, alive = true;
  const stats = { ok: 0, err: 0, miss: 0 };
  const status = new Map(); // "k:u" ← أسوأ حال للكلمة العثمانية
  const panel = html(`
    <div class="qr-rec" hidden>
      <button type="button" class="qr-rec__x" aria-label=""><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg></button>
      <button type="button" class="qr-rec__orb">${MIC}<i></i></button>
      <div class="qr-rec__info"><b class="qr-rec__say" aria-live="polite"></b><span class="qr-rec__count"><em class="is-ok"></em><em class="is-err"></em><em class="is-miss"></em></span></div>
      <button type="button" class="qr__opt qr-rec__done"></button>
    </div>`);
  root.append(panel);
  const say = panel.querySelector('.qr-rec__say'), orb = panel.querySelector('.qr-rec__orb');
  panel.querySelector('.qr-rec__x').setAttribute('aria-label', t.close);
  panel.querySelector('.qr-rec__done').textContent = t.rec_done;

  const paintCount = () => {
    const [a, b, c] = panel.querySelectorAll('.qr-rec__count em');
    a.textContent = `✓ ${num(stats.ok)}`; b.textContent = `✗ ${num(stats.err)}`; c.textContent = fill(t.rec_missed, { n: num(stats.miss) });
    b.hidden = !stats.err; c.hidden = !stats.miss;
  };
  const setSay = s => { say.textContent = s; };

  async function loadWords() {
    const r = (await content(`mushaf/r${meta.b}`))[String(n)];
    words = [];
    r.forEach(([ws, map], k) => ws.forEach((ids, j) => words.push({ k, u: map ? map[j] : j, ids })));
  }

  // ——— الدخول: دعم المتصفح، ثم تحميل النموذج أول مرة بإذن، ثم المايك ———
  async function open(startAyah) {
    if (on) return;
    const asr = await import('../asr/tasmee.js');
    if (!asr.supported()) { ctx.flash(t.rec_unsupported); return; }
    engine = asr;
    if (!(await asr.isCached())) { const ok = await askDownload(asr); if (!ok) return; }
    else { setSay(t.rec_loading); }
    try { await asr.prepare(); } catch { ctx.flash(t.rec_fail); return; }
    if (!words) await loadWords();
    ctx.stopAudio();
    on = true; root.classList.add('is-rec'); panel.hidden = false;
    from = words.findIndex(w => w.k === startAyah); if (from < 0) from = 0;
    p = from;
    ayahEl(startAyah).scrollIntoView({ behavior: 'smooth', block: 'center' });
    paintCount(); nowAyah();
    await listen();
  }

  function askDownload(asr) {
    return new Promise(res => {
      const body = html(`<div class="qr-dl"><h2></h2><p class="qr-dl__p"></p><ul class="qr-dl__list"><li></li><li></li><li></li></ul>
        <div class="qr-dl__bar" hidden><i></i></div><p class="qr-dl__state" aria-live="polite"></p><button type="button" class="btn qr-dl__go"></button></div>`);
      body.querySelector('h2').textContent = t.rec_title;
      body.querySelector('.qr-dl__p').textContent = t.rec_intro;
      const li = body.querySelectorAll('li');
      li[0].textContent = fill(t.rec_size, { mb: num(asr.MODEL_MB) }); li[1].textContent = t.rec_private; li[2].textContent = t.rec_honest;
      const go = body.querySelector('.qr-dl__go'), bar = body.querySelector('.qr-dl__bar'), st = body.querySelector('.qr-dl__state');
      go.textContent = t.rec_get;
      let settled = false;
      const close = ctx.sheet(body, () => { if (!settled) { settled = true; res(false); } });
      go.addEventListener('click', async () => {
        sfx.tap(); go.disabled = true; bar.hidden = false;
        try {
          await asr.prepare((f, stage) => { bar.firstElementChild.style.width = `${Math.round(f * 100)}%`; st.textContent = stage === 'init' ? t.rec_init : fill(t.rec_progress, { p: num(Math.round(f * 100)) }); });
          settled = true; close(); res(true);
        } catch { st.textContent = t.rec_fail; go.disabled = false; go.textContent = t.rec_retry; }
      });
    });
  }

  async function listen() {
    if (listening || !on) return;
    listener = new engine.Listener({
      onSegment: seg => handle(seg),
      onLevel: v => orb.style.setProperty('--lv', v.toFixed(2)),
      onSpeech: s => orb.classList.toggle('is-talk', s),
    });
    try { await listener.start(); }
    catch { listener = null; setSay(t.rec_mic); orb.classList.remove('is-on'); return; }
    if (!alive || !on) { listener.stop(false); return; }
    listening = true; orb.classList.add('is-on'); orb.innerHTML = `${STOP}<i></i>`; orb.setAttribute('aria-label', t.rec_pause);
    nowAyah();
  }
  function pauseListen(final = true) {
    if (!listening) return;
    listening = false; listener?.stop(final); listener = null;
    orb.classList.remove('is-on', 'is-talk'); orb.innerHTML = `${MIC}<i></i>`; orb.setAttribute('aria-label', t.rec_resume);
    if (on && !busy) setSay(t.rec_paused);
  }
  orb.addEventListener('click', () => { sfx.tap(); listening ? pauseListen() : listen(); });

  function nowAyah() {
    root.querySelectorAll('.qr-ayah.is-target').forEach(x => x.classList.remove('is-target'));
    if (p >= words.length) return;
    const k = words[p].k; ayahEl(k).classList.add('is-target');
    if (!busy) setSay(listening ? fill(t.rec_read, { a: num(k + 1) }) : t.rec_paused);
  }

  // ——— كل مقطع إلى العامل بالترتيب، والنتيجة على الكلمات ———
  function handle(seg) {
    busy++; setSay(t.rec_check); orb.classList.add('is-busy');
    queue = queue.then(async () => {
      if (!on || p >= words.length) return;
      const win = words.slice(p, p + 60);
      let r;
      try { r = await engine.recognize(seg, win.map(w => w.ids), pending); } catch { setSay(t.rec_fail); return; }
      if (!on) return;
      // مقطع لا يطابق شيئًا: تُحفظ كلماته لتُحاذى مع المقطع التالي (فيُعرف أنها قُرئت مكان كلمات النص)
      if (!r.state.some(s => s === 'ok')) {
        pending = pending.concat(r.text.split(/\s+/).filter(Boolean)).slice(-14);
        if (r.text) ctx.flash(fill(t.rec_lost, { a: num(win[0].k + 1) }));
        return;
      }
      pending = []; ctx.flash('');
      r.state.forEach((s, i) => paintWord(win[i], s, r.got[i]));
      p += r.end;
      const last = win[r.end - 1];
      if (last) ayahEl(last.k).scrollIntoView({ behavior: 'smooth', block: 'center' });
      paintCount();
      if (p >= words.length) finish();
    }).finally(() => { if (--busy === 0) { orb.classList.remove('is-busy'); if (on) nowAyah(); } });
  }

  function paintWord(w, s, got) {
    stats[s]++;
    const key = `${w.k}:${w.u}`, prev = status.get(key);
    if (prev && RANK[prev.s] >= RANK[s]) return;
    status.set(key, { s, got });
    const el = ayahEl(w.k).querySelectorAll('.qr-w')[w.u];
    if (!el) return;
    el.classList.remove('is-ok', 'is-err', 'is-miss'); el.classList.add(`is-${s}`);
    if (s === 'ok') sparkle(el, { count: 3, power: 2 });
    // في وضع الإخفاء تنكشف الكلمة حين يقرؤها
    el.classList.add('is-said');
  }

  // لمس كلمة خاطئة: الصحيح وتلاوته
  root.addEventListener('click', e => {
    if (!on) return;
    const w = e.target.closest('.qr-w.is-err, .qr-w.is-miss'); if (!w) return;
    e.stopPropagation();
    const span = w.closest('.qr-ayah'), k = Number(span.dataset.k);
    const body = html(`<div class="qr-fix"><p class="qr-fix__lbl"></p><p class="qr-fix__w" dir="rtl"></p><p class="qr-fix__lbl qr-fix__ay"></p><p class="qr-fix__ayah" dir="rtl"></p><button type="button" class="btn qr-fix__play"></button></div>`);
    body.querySelector('.qr-fix__lbl').textContent = w.classList.contains('is-err') ? t.rec_right : t.rec_skipped;
    body.querySelector('.qr-fix__w').textContent = w.textContent;
    body.querySelector('.qr-fix__ay').textContent = fill(t.rec_in_ayah, { a: num(k + 1) });
    body.querySelector('.qr-fix__ayah').textContent = text[k].join(' ');
    const play = body.querySelector('.qr-fix__play'); play.textContent = t.rec_listen;
    const close = ctx.sheet(body);
    play.addEventListener('click', () => { pauseListen(false); close(); ctx.start(k, true); setSay(t.rec_after_listen); });
  }, true);

  let summed = false;
  function finish() {
    if (summed) return; summed = true;
    pauseListen(false);
    const total = stats.ok + stats.err + stats.miss, perfect = from === 0 && !stats.err && !stats.miss;
    let star = false;
    if (perfect) { const st = ctx.mine()[n] || {}; star = !st.recited; ctx.mark(n, { recited: true }); if (star) store.set({ stars: store.state.stars + 1 }); }
    const body = html(`<div class="qr-sum"><h2></h2><p class="qr-sum__big"></p><p class="qr-sum__p"></p><div class="qr-sum__btns"><button type="button" class="btn qr-sum__again"></button><button type="button" class="qr__opt qr-sum__close"></button></div></div>`);
    body.querySelector('h2').textContent = !stats.err && !stats.miss ? t.rec_great : t.rec_good;
    body.querySelector('.qr-sum__big').textContent = fill(t.rec_score, { ok: num(stats.ok), all: num(total) });
    body.querySelector('.qr-sum__p').textContent = star ? fill(t.rec_star, { name: ctx.plainName }) : stats.err || stats.miss ? t.rec_fix_hint : t.rec_keep;
    body.querySelector('.qr-sum__again').textContent = t.rec_again;
    body.querySelector('.qr-sum__close').textContent = t.close;
    const close = ctx.sheet(body);
    if (!stats.err && !stats.miss) sparkle(body.querySelector('.qr-sum__big'), { count: 26, power: 6 });
    body.querySelector('.qr-sum__again').addEventListener('click', () => { close(); reset(); open(from >= 0 && words[from] ? words[from].k : 0); });
    body.querySelector('.qr-sum__close').addEventListener('click', () => { close(); });
    setSay(t.rec_finished);
  }

  function reset() {
    on = false; pauseListen(false);
    root.classList.remove('is-rec'); panel.hidden = true;
    root.querySelectorAll('.qr-w.is-ok, .qr-w.is-err, .qr-w.is-miss, .qr-w.is-said').forEach(x => x.classList.remove('is-ok', 'is-err', 'is-miss', 'is-said'));
    root.querySelectorAll('.qr-ayah.is-target').forEach(x => x.classList.remove('is-target'));
    status.clear(); stats.ok = stats.err = stats.miss = 0; summed = false; pending = [];
  }
  panel.querySelector('.qr-rec__x').addEventListener('click', () => { sfx.tap(); reset(); });
  panel.querySelector('.qr-rec__done').addEventListener('click', () => {
    sfx.tap();
    if (listening) listener?.flush?.();
    pauseListen(false);
    queue.then(() => { if (on) finish(); });
  });

  return { open, active: () => on, close: () => { alive = false; reset(); } };
}
