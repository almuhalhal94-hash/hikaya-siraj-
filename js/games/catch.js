// لعبة «صائد النجوم»: الفانوس يتحرك يمينًا ويسارًا.
// المستوى الأول تعلّم الحركة (نجوم ووقت). وبقية المستويات (theme): النجوم تحمل كلمات، ويلتقط الطفل ما ينتمي إلى الموضوع
// ويدع ما عداه (catch_themes في content/games.json). لا وقت فيها ليقرأ الطفل على مهله، والدخيلة تُفلت آخر ما التُقط، فلا يفوز من يلتقط كل شيء بلا قراءة.
import { fill, html, num, wait } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx, buzz } from '../audio.js';
import { shuffled } from './order.js';

const STAR = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3l6.200 13.400 14.600 1.700-10.800 10 2.900 14.400L24 35.300 11.100 42.500 14 28.100 3.200 18.100l14.600-1.700z" fill="#ffd77a" stroke="#fff4cf" stroke-width="2" stroke-linejoin="round"/></svg>';
const LANTERN = '<svg viewBox="-30 -30 60 60" aria-hidden="true"><circle class="ct__halo" r="27"/><circle cy="-19" r="3" fill="none" stroke="#c9a24a" stroke-width="2"/><path d="M-8-9q8-13 16 0z" fill="#c9a24a"/><path d="M-9-9H9q7 11 0 22H-9q-7-11 0-22z" fill="#ffd77a" stroke="#c9a24a" stroke-width="2"/><ellipse cy="3" rx="4" ry="7" fill="#fff4cf"/><path d="M-7 13H7l-2 5h-10z" fill="#c9a24a"/></svg>';
const LANES = [0.2, 0.8]; // عمودان متباعدان: لا تتلاصق الكلمتان، والوقوف في الوسط لا يلتقط شيئًا

export default function catchStars(board, api) {
  const { level, data, t } = api, theme = level.theme ? data.catch_themes[level.theme] : null;
  const goals = level.goals || [], top = goals[goals.length - 1];
  const root = html(`
    <div class="ct">
      <div class="ct__hud"><span class="ct__score"></span>${theme ? '' : '<span class="ct__time"><i></i></span>'}</div>
      <ul class="ct__list" hidden></ul>
      <div class="ct__field" tabindex="0" role="application">
        ${theme ? '' : `<div class="ct__goal" aria-hidden="true">${goals.map(() => '<i></i>').join('')}</div>`}
        <div class="ct__lantern">${LANTERN}</div>
        <div class="ct__cover"><p></p><button class="btn" type="button"></button></div>
      </div>
    </div>`);
  const field = root.querySelector('.ct__field'), lantern = root.querySelector('.ct__lantern'), list = root.querySelector('.ct__list');
  const cover = root.querySelector('.ct__cover'), btn = cover.querySelector('button'), msg = cover.querySelector('p');
  const scoreEl = root.querySelector('.ct__score'), bar = root.querySelector('.ct__time i'), marks = [...root.querySelectorAll('.ct__goal i')];
  field.setAttribute('aria-label', t.board_label);
  btn.textContent = t.start;

  let W = 0, H = 0, lx = 0.5, items = [], score = 0, left = 0, last = 0, spawn = 0, raf = 0, running = false, dim = 0, keys = 0;
  let need = [], total = 0, mistakes = 0, bag = [];

  const size = () => { W = field.clientWidth; H = field.clientHeight; };
  const clear = () => { items.forEach(i => i.el.remove()); items = []; };
  function paintScore() {
    scoreEl.textContent = theme ? fill(t.found, { n: num(total - need.length), m: num(total) }) : fill(t.score, { n: num(score), m: num(goals[0]) });
    marks.forEach((m, k) => m.classList.toggle('is-on', score >= goals[k]));
  }

  if (theme) {
    msg.textContent = theme.ask;
    list.hidden = false;
    // «given» يبدأ مضيئًا في القائمة ولا يسقط مع النجوم (أركان فيها لفظ الجلالة)
    [...(theme.given || []), ...theme.yes].forEach((w, k) => {
      const li = html('<li></li>');
      if (k < (theme.given || []).length) { li.textContent = w; li.classList.add('is-on'); }
      list.append(li);
    });
  }

  function begin() {
    size(); clear();
    score = 0; left = level.secs || 0; spawn = 0.3; dim = 0; last = 0; mistakes = 0; running = true;
    need = theme ? shuffled(theme.yes) : []; total = need.length; bag = [];
    cover.hidden = true; field.classList.remove('is-dim'); paintScore();
    field.focus({ preventScroll: true });
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }

  function drop(x, word, ok) {
    const el = html(word ? '<b class="ct__word"></b>' : `<i class="ct__item">${STAR}</i>`);
    if (word) { el.append(html(`<i>${STAR}</i>`), word); }
    field.append(el);
    const hw = word ? el.offsetWidth / 2 : 19;
    items.push({ el, word, ok, hw, x: word ? Math.min(1 - (hw + 6) / W, Math.max((hw + 6) / W, x)) : x, y: -30, v: level.speed * (word ? 1 : 0.8 + Math.random() * 0.4), rot: Math.random() * 360 });
  }

  /** موجة كلمات: واحدة صحيحة وأخرى دخيلة في عمودين مختلفين، وأحيانًا دخيلتان ليختار الطفل ألا يلتقط. */
  function wave() {
    const lanes = shuffled(LANES);
    if (!bag.length) bag = shuffled(theme.no);
    const no = bag.pop(), flying = new Set(items.map(i => i.word));
    const yes = need.find(w => !flying.has(w));
    if (yes && Math.random() < 0.8) { drop(lanes[0], yes, true); need.push(need.splice(need.indexOf(yes), 1)[0]); }
    if (!flying.has(no.w)) drop(lanes[1], no.w, false);
  }

  function caught(i, px, py) {
    const b = field.getBoundingClientRect(), at = { x: b.left + px, y: b.top + py - 10 };
    if (!i.word) {
      score++; paintScore(); sfx.step(); sparkle(at, { count: 6, power: 3 });
      if (goals.includes(score)) { buzz(12); api.cheer(); }
      return;
    }
    if (i.ok) {
      need = need.filter(w => w !== i.word); score++; paintScore(); sfx.star(); buzz(12); sparkle(at, { count: 12, power: 4 });
      const li = list.querySelector('li:not(.is-on)');
      li.textContent = i.word; li.classList.add('is-on');
      if (need.length) api.say(theme.good || t.good, { w: i.word });
    } else {
      const li = [...list.querySelectorAll('li.is-on')].slice((theme.given || []).length).pop();
      if (li) { need.push(li.textContent); li.textContent = ''; li.classList.remove('is-on'); paintScore(); }
      mistakes++; dim = 1.4; field.classList.add('is-dim');
      api.teach(theme.no.find(n => n.w === i.word).why);
    }
  }

  function tick(now) {
    if (!running || !api.alive()) return;
    const dt = Math.min((now - (last || now)) / 1000, 0.05); last = now;
    left -= dt; spawn -= dt;
    if (keys) lx = Math.min(0.95, Math.max(0.05, lx + keys * dt * 0.9));
    if (dim > 0 && (dim -= dt) <= 0) field.classList.remove('is-dim');
    const speedUp = theme ? 1 : 1 + (1 - left / level.secs) * 0.35;
    if (spawn <= 0) {
      if (theme) { spawn = level.gap || 2.4; wave(); }
      else { spawn = (0.7 + Math.random() * 0.6) / level.rate; drop(0.08 + Math.random() * 0.84); }
    }
    const px = lx * W, py = H - 46;
    lantern.style.transform = `translate(${px}px, 0)`;
    items = items.filter(i => {
      i.y += i.v * speedUp * dt; i.rot += 90 * dt;
      i.el.style.transform = i.word ? `translate(${i.x * W}px, ${i.y}px) translate(-50%, -50%)` : `translate(${i.x * W}px, ${i.y}px) rotate(${i.rot}deg)`;
      // الفانوس المعتم لا يلتقط شيئًا
      if (dim <= 0 && Math.abs(i.x * W - px) < (i.word ? Math.min(i.hw, 44) : 40) && Math.abs(i.y - py) < (i.word ? 26 : 36)) {
        i.el.remove(); caught(i, px, py); return false;
      }
      if (i.word) i.el.style.opacity = Math.min(1, Math.max(0, (H - 4 - i.y) / 34)); // تذوب نورًا قبل الأرض
      if (i.y > H + (i.word ? -4 : 30)) { i.el.remove(); return false; }
      return true;
    });
    if (bar) bar.style.transform = `scaleX(${Math.max(left / level.secs, 0)})`;
    if (theme ? !need.length : left <= 0 || score >= top) return end();
    raf = requestAnimationFrame(tick);
  }

  async function end() {
    running = false; clear(); field.classList.remove('is-dim');
    if (theme) {
      api.cheer(); api.say(theme.done);
      await wait(2600);
      if (api.alive() && root.isConnected) api.win(mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1);
      return;
    }
    const stars = goals.filter(g => score >= g).length;
    if (stars) return api.win(stars);
    msg.textContent = fill(t.short, { n: num(score), m: num(goals[0]) });
    btn.textContent = t.retry; cover.hidden = false;
    api.oops();
  }

  const move = e => { const b = field.getBoundingClientRect(); lx = Math.min(0.95, Math.max(0.05, (e.clientX - b.left) / b.width)); if (!running) lantern.style.transform = `translate(${lx * b.width}px, 0)`; };
  field.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; field.setPointerCapture(e.pointerId); move(e); });
  field.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) move(e); });
  field.addEventListener('keydown', e => { if (e.target === field && !running && !cover.hidden && (e.key === 'Enter' || e.key === ' ')) begin(); else if (e.key === 'ArrowLeft') keys = -1; else if (e.key === 'ArrowRight') keys = 1; else return; e.preventDefault(); });
  field.addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') keys = 0; });
  btn.addEventListener('click', () => { sfx.tap(); begin(); });
  const ro = new ResizeObserver(size);
  ro.observe(field);

  board.append(root);
  size(); lantern.style.transform = `translate(${lx * W}px, 0)`;
  if (theme) { total = theme.yes.length; need = theme.yes; }
  paintScore();
  if (theme) api.say(t.intro_theme); else api.say(t.intro, { n: num(goals[0]) });

  return () => { running = false; cancelAnimationFrame(raf); ro.disconnect(); };
}
