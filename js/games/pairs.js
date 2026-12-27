// لعبة «بطاقات الشهود»: بطاقات مقلوبة عليها نجمة زخرفية، تحتها شهود الحكايات الكرتونيون (غار، حوت، سفينة…).
// وفي مستويات story يُطابَق الشاهد ببطاقة مكتوب عليها حكايته (who_is_witness) بدل توأمه.
// يقلب الطفل بطاقتين، فإن تطابقتا بقيتا مفتوحتين وظهر اسم الشاهد. الشهود أشياء لا بشر (js/film/witness-art.js).
import { content, fill, html, num, wait } from '../core.js';
import { ART } from '../film/witness-art.js';
import { sparkle } from '../sky.js';
import { sfx, buzz } from '../audio.js';
import { shuffled } from './order.js';
import { choose as pickFor, mark } from './memory.js';

// ظهر البطاقة: نجمة ثمانية من مربعين متراكبين وحولها دائرة
const BACK = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="2.500" opacity=".55"/>
  <rect x="27" y="27" width="46" height="46" rx="4" fill="none" stroke="currentColor" stroke-width="3.500"/><rect x="27" y="27" width="46" height="46" rx="4" fill="none" stroke="currentColor" stroke-width="3.500" transform="rotate(45 50 50)"/>
  <circle cx="50" cy="50" r="7" fill="currentColor"/></svg>`;

export default function pairs(board, api) {
  const { level, data, t } = api;
  let alive = true, open = [], found = 0, flips = 0, busy = false;
  const root = html(`<div class="pr"><div class="pr__bar"><span class="pr__found"></span><span class="pr__flips"></span></div><div class="pr__grid"></div><p class="pr__name" aria-live="polite"></p></div>`);
  const grid = root.querySelector('.pr__grid'), nameEl = root.querySelector('.pr__name');
  board.append(root);
  api.say(level.story ? t.intro_story : t.intro);

  content('catalog').then(({ stories }) => {
    if (!alive) return;
    // شاهد واحد لكل رسم، والمفضّل ما قرأ الطفل حكايته أو ما لم يلعب به بعد
    const seen = new Set(), pool = [];
    const tale = Object.fromEntries(data.who_is_witness.map(w => [w.story, w.answer])), tales = new Set();
    stories.forEach(s => {
      if (!s.art || !ART[s.art] || seen.has(s.art)) return;
      if (level.story && (!tale[s.id] || tale[s.id].length > 30 || tales.has(tale[s.id]))) return;
      seen.add(s.art); tales.add(tale[s.id]); pool.push(s);
    });
    const set = pickFor('pairs', pool, level.pairs, s => s.art);
    const deck = shuffled(set.flatMap(s => [{ s }, { s, text: level.story ? tale[s.id] : '' }]));
    const cols = level.cols || (level.pairs <= 3 || level.story ? 3 : 4);
    grid.style.setProperty('--cols', cols); grid.style.setProperty('--rows', Math.ceil(deck.length / cols));
    const paint = () => {
      root.querySelector('.pr__found').textContent = fill(t.found, { i: num(found), n: num(set.length) });
      root.querySelector('.pr__flips').textContent = fill(t.flips, { n: num(flips) });
    };
    paint();
    deck.forEach(({ s, text }, k) => {
      const a = ART[s.art];
      const card = html(`<button type="button" class="pr__card" style="--i:${k}"><span class="pr__in"><span class="pr__back">${BACK}</span><span class="pr__face"><svg viewBox="0 0 200 200"></svg></span></span></button>`);
      if (text) { const b = document.createElement('b'); b.textContent = text; card.querySelector('.pr__face').replaceChildren(b); }
      else {
        const svg = card.querySelector('.pr__face svg');
        svg.style.setProperty('--wt-skin', a.skin); svg.style.setProperty('--wt-ink', a.ink);
        svg.innerHTML = a.svg;
      }
      card.setAttribute('aria-label', fill(t.card, { n: num(k + 1) }));
      card.addEventListener('click', () => flip(card, s, text || s.witness));
      grid.append(card);
    });

    async function flip(card, s, label) {
      if (busy || card.classList.contains('is-open')) return;
      sfx.tap();
      card.classList.add('is-open'); card.setAttribute('aria-label', label);
      open.push({ card, s });
      if (open.length < 2) return;
      flips++; paint(); busy = true;
      const [x, y] = open; open = [];
      if (x.s.art === y.s.art) {
        found++; paint(); mark('pairs', s.art, true);
        await wait(250);
        x.card.classList.add('is-match'); y.card.classList.add('is-match');
        sfx.star(); buzz(12); sparkle(y.card, { count: 14, power: 4 });
        nameEl.textContent = fill(t.match, { w: s.witness, story: s.title });
        busy = false;
        if (found === set.length) {
          await wait(900);
          if (alive) api.win(flips <= set.length + 2 ? 3 : flips <= set.length * 2 ? 2 : 1);
        } else if (found === 1 || found === set.length - 1) api.cheer();
        return;
      }
      await wait(level.story ? 1300 : 850);
      if (!alive) return;
      x.card.classList.remove('is-open'); y.card.classList.remove('is-open');
      x.card.setAttribute('aria-label', fill(t.card, { n: '' })); y.card.setAttribute('aria-label', fill(t.card, { n: '' }));
      busy = false;
    }
  });
  return () => { alive = false; };
}
