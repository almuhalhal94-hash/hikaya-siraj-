// لعبة «رتّب أحداث الحكاية»: بطاقات تُسحب (أو تُحرَّك بالسهمين) إلى ترتيبها الصحيح.
import { fill, html, num, store, wait } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { choose as pickFor, mark } from './memory.js';

// «اسمع الحكاية ثم ارجع»: تُحفظ الجولة (الحكاية والترتيب الحالي) قبل فتح الحكاية،
// ويقرؤها مشغّل الحكايات ليعيد الطفل إلى اللعبة نفسها، ثم تستعيدها اللعبة كما تركها.
export const BACK_KEY = 'hikaya-siraj:back';
function takeResume(hash) {
  try {
    const b = JSON.parse(sessionStorage.getItem(BACK_KEY) || 'null');
    sessionStorage.removeItem(BACK_KEY);
    return b && b.hash === hash && Date.now() - b.at < 3600e3 ? b : null;
  } catch { return null; }
}

const GRIP = '<svg class="od__grip" viewBox="0 0 16 24" aria-hidden="true"><path d="M5 5h.01M11 5h.01M5 12h.01M11 12h.01M5 19h.01M11 19h.01" stroke="currentColor" stroke-width="3.400" stroke-linecap="round"/></svg>';

const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15v-3a8 8 0 0 1 16 0v3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><rect x="3" y="13.500" width="5" height="7" rx="2" fill="currentColor"/><rect x="16" y="13.500" width="5" height="7" rx="2" fill="currentColor"/></svg>';

export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export default function order(board, api) {
  const { level, data, t, stories, library } = api;
  const resume = takeResume(api.hash);
  let set = data.order_events.find(e => e.story === level.story);
  if (resume) set = resume.set;
  else if (level.shelf) { // مستوى رفٍّ كامل: حكاية من الرف لم تُرتَّب بعد، ومقدَّم ما قرأه الطفل
    const ids = new Set((library?.shelves.find(s => s.id === level.shelf)?.items || []).map(it => it.story).filter(Boolean));
    [set] = pickFor('order', data.order_events.filter(e => ids.has(e.story)), 1, e => e.story);
  }
  else if (level.timeline) { // ترتيب الأنبياء: أسماء متفرقة من الخط الزمني تُعرض بترتيبها الصحيح
    const pickIdx = [...level.timeline.keys()].sort(() => Math.random() - 0.5).slice(0, level.count || 5).sort((a, b) => a - b);
    set = { story: null, events: pickIdx.map(i => level.timeline[i]) };
  }
  set ||= data.order_events[0];
  const events = (level.pick || set.events.map((_, i) => i)).map(i => set.events[i]);
  const n = events.length;
  let arr; // arr[الموضع] = رقم الحدث الصحيح
  if (resume?.arr?.length === n) arr = resume.arr;
  else do arr = shuffled(events.map((_, i) => i)); while (arr.every((v, i) => v === i));

  const root = html(`<div class="od is-intro"><p class="od__story"></p><div class="od__list" role="list"></div><button class="btn od__check" type="button"></button><button class="od__listen" type="button" hidden>${EAR}<span></span></button></div>`);
  const list = root.querySelector('.od__list'), check = root.querySelector('.od__check'), listen = root.querySelector('.od__listen');
  root.querySelector('.od__story').textContent = [level.title, stories.find(s => s.id === set.story)?.title].filter(Boolean).join(' · ');
  check.textContent = t.check;

  const cards = events.map((text, k) => {
    const c = html(`<div class="od__card" role="listitem" tabindex="0" style="--i:${k}"><b class="od__num"></b><span></span>${GRIP}</div>`);
    c.querySelector('span').textContent = text;
    list.append(c);
    return c;
  });

  let H = 0, tries = resume?.tries || 0, done = false, drag = null;

  // الحكاية التي تُسمَع: حكاية الجولة، وفي ترتيب الأنبياء حكاية أول نبي في غير مكانه.
  const byName = name => {
    const items = library?.shelves.find(s => s.id === 'prophets')?.items || [];
    const it = items.find(x => x.name === name && x.story) || items.find(x => x.story && x.name.startsWith(`${name}:`));
    return it && stories.some(s => s.id === it.story) ? it.story : null;
  };
  let listenTo = null;
  function offer(storyId, name) {
    listenTo = storyId && stories.some(s => s.id === storyId) ? storyId : null;
    listen.hidden = !listenTo;
    if (!listenTo) return;
    listen.querySelector('span').textContent = name ? fill(t.listen_name, { name }) : t.listen;
    listen.classList.remove('is-pop'); void listen.offsetWidth; listen.classList.add('is-pop');
  }
  listen.addEventListener('click', () => {
    if (!listenTo || done) return;
    sfx.tap();
    try {
      sessionStorage.setItem(BACK_KEY, JSON.stringify({
        hash: api.hash, story: listenTo, at: Date.now(), set, arr, tries,
        label: level.timeline ? t.back_timeline : t.back_story
      }));
    } catch { /* بلا تخزين: تفتح الحكاية وتبقى العودة بالزر العادي */ }
    api.go(`#/stories/${encodeURIComponent(listenTo)}`, listen, { story: true });
  });

  function measure() {
    cards.forEach(c => { c.style.minHeight = ''; });
    const h = Math.max(...cards.map(c => c.offsetHeight));
    cards.forEach(c => { c.style.minHeight = `${h}px`; });
    H = h + 10;
    list.style.height = `${n * H - 10}px`;
    place();
  }
  function place() {
    arr.forEach((k, p) => {
      const c = cards[k];
      if (!drag || drag.k !== k) c.style.setProperty('--y', `${p * H}px`);
      c.querySelector('.od__num').textContent = num(p + 1);
      c.setAttribute('aria-label', fill(t.card_label, { i: num(p + 1), text: events[k] }));
    });
  }
  function clearMarks() { cards.forEach(c => c.classList.remove('is-right', 'is-wrong')); }
  function move(k, to) {
    const from = arr.indexOf(k);
    to = Math.max(0, Math.min(n - 1, to));
    if (to === from) return false;
    arr.splice(from, 1); arr.splice(to, 0, k);
    place(); sfx.step();
    return true;
  }

  cards.forEach((c, k) => {
    c.addEventListener('pointerdown', e => {
      if (done || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag = { k, id: e.pointerId, y0: e.clientY, base: arr.indexOf(k) * H };
      c.setPointerCapture(e.pointerId);
      c.classList.add('is-drag'); clearMarks(); sfx.tap();
    });
    c.addEventListener('pointermove', e => {
      if (!drag || drag.k !== k || e.pointerId !== drag.id) return;
      const y = Math.max(-H * 0.35, Math.min((n - 1) * H + H * 0.35, drag.base + e.clientY - drag.y0));
      c.style.setProperty('--y', `${y}px`);
      move(k, Math.round(y / H));
    });
    const drop = e => {
      if (!drag || drag.k !== k || e.pointerId !== drag.id) return;
      drag = null; c.classList.remove('is-drag'); place();
    };
    c.addEventListener('pointerup', drop);
    c.addEventListener('pointercancel', drop);
    c.addEventListener('keydown', e => {
      if (done || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault(); clearMarks();
      move(k, arr.indexOf(k) + (e.key === 'ArrowUp' ? -1 : 1));
    });
  });

  check.addEventListener('click', async () => {
    if (done) return;
    tries++;
    const right = arr.filter((k, p) => k === p).length;
    clearMarks();
    if (right === n) {
      done = true; check.disabled = true; root.classList.add('is-done');
      for (let p = 0; p < n; p++) {
        if (!api.alive()) return;
        cards[arr[p]].classList.add('is-right'); sfx.star();
        sparkle(cards[arr[p]].querySelector('.od__num'), { count: 6, power: 3 });
        await wait(170);
      }
      if (set.story) mark('order', set.story, tries === 1);
      api.win(tries === 1 ? 3 : tries === 2 ? 2 : 1);
    } else {
      arr.forEach((k, p) => cards[k].classList.add(k === p ? 'is-right' : 'is-wrong'));
      api.oops(right ? fill(t.some_right, { n: num(right) }) : '');
      if (level.timeline) {
        const wrong = arr.find((k, p) => k !== p), name = events[wrong];
        offer(byName(name), name);
      } else offer(set.story);
      if (tries >= 2) { // بعد محاولتين: يضع سِراج أول بطاقة خاطئة في مكانها
        await wait(900);
        if (!api.alive() || done || drag) return;
        const p = arr.findIndex((k, i) => k !== i);
        if (p >= 0) {
          move(p, p); clearMarks();
          cards[p].classList.remove('is-gift'); void cards[p].offsetWidth; cards[p].classList.add('is-gift');
          api.say(t.gift, { n: num(p + 1) });
        }
      }
      if (listenTo) setTimeout(() => api.alive() && listen.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 700);
      if (listenTo && tries === 1) setTimeout(() => api.alive() && !done && api.say(t.listen_hint), 2600);
    }
  });

  board.append(root);
  setTimeout(() => root.classList.remove('is-intro'), 1400);
  if (resume) api.say(t.welcome_back);
  else api.say(level.timeline ? t.intro_timeline : t.intro);
  // حكاية لم يقرأها الطفل بعد: يُعرض عليه سماعها من البداية
  if (!level.timeline && !store.state.completed.includes(set.story)) offer(set.story);
  measure();
  const ro = new ResizeObserver(() => { if (!drag) measure(); });
  ro.observe(list);
  document.fonts?.ready.then(() => api.alive() && measure());

  return () => ro.disconnect();
}
