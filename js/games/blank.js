// لعبة «الكلمة الناقصة»: جملة من الحكاية فيها فراغ. وضعان (mode في blank_levels):
// pick: يختار الكلمة من كلمات تطفو. spell: يركّبها حرفًا حرفًا من حروف مبعثرة (extra حروف زائدة ليست منها).
// الإجابات المتتالية تُشعل عدّاد التتابع.
import { fill, html, num, wait } from '../core.js';
import { sparkle } from '../sky.js';
import { sfx } from '../audio.js';
import { shuffled } from './order.js';
import { choose as pickFor, mark } from './memory.js';

const bare = s => s.replace(/[\u064b-\u0652\u0670\u0640]/g, '');
const LETTERS = [...'ابتجدرسعفقلمنهوي'];

export default function blank(board, api) {
  const { level, data, t, stories } = api;
  const key = it => `${it.story}|${it.text}`;
  const spellable = it => /^[\u0621-\u064a]+$/.test(bare(it.answer)) && bare(it.answer).length >= (level.min || 3) && bare(it.answer).length <= (level.max || 5);
  const rounds = pickFor('blank', level.mode === 'spell' ? data.fill_blank.filter(spellable) : data.fill_blank, level.count || 4, key);
  let r = 0, mistakes = 0, streak = 0, miss = false, busy = false;

  const root = html(`
    <div class="bl">
      <div class="bl__bar"><span class="bl__round"></span><span class="bl__streak" hidden></span></div>
      <div class="bl__card"><small></small><p></p></div>
      <div class="bl__opts"></div>
    </div>`);
  const card = root.querySelector('.bl__card'), p = card.querySelector('p'), opts = root.querySelector('.bl__opts');
  const streakEl = root.querySelector('.bl__streak');

  function show() {
    const item = rounds[r];
    busy = false; miss = false;
    root.querySelector('.bl__round').textContent = fill(t.round, { i: num(r + 1), n: num(rounds.length) });
    card.querySelector('small').textContent = stories.find(s => s.id === item.story)?.title || '';
    const [before, after = ''] = item.text.split('___');
    p.textContent = '';
    const gap = html('<b class="bl__gap"></b>');
    p.append(before, gap, after);
    card.classList.remove('is-in'); void card.offsetWidth; card.classList.add('is-in');
    opts.textContent = ''; opts.classList.toggle('bl__opts--letters', level.mode === 'spell');
    if (level.mode === 'spell') spell(item, gap); else choices(item, gap);
  }

  function choices(item, gap) {
    shuffled([item.answer, ...item.wrong.slice(0, Math.max((level.options || 2) - 1, 1))]).forEach((word, k) => {
      const b = html(`<button class="bl__word" type="button" style="--i:${k}"></button>`);
      b.textContent = word;
      b.addEventListener('click', async () => {
        if (busy || b.disabled) return;
        if (word === item.answer) { b.classList.add('is-right'); return solved(gap); }
        // الكلمة الخاطئة تدخل الجملة لحظة ليقرأها الطفل في مكانها، ثم تعود
        busy = true; slip(); b.disabled = true;
        gap.textContent = word; gap.classList.add('is-off');
        const left = [...opts.children].filter(x => !x.disabled);
        api.teach(left.length > 1 ? t.read_again : t.last_one);
        await wait(1300);
        if (!api.alive()) return;
        gap.textContent = ''; gap.classList.remove('is-off'); b.classList.add('is-wrong');
        if (left.length === 1) left[0].classList.add('is-hint');
        busy = false;
      });
      opts.append(b);
    });
  }

  function spell(item, gap) {
    const goal = [...bare(item.answer)];
    let i = 0, slips = 0;
    const extra = shuffled(LETTERS.filter(c => !goal.includes(c))).slice(0, level.extra || 0);
    const deck = shuffled([...goal, ...extra]);
    const paint = () => {
      gap.textContent = goal.slice(0, i).join('');
      const rest = html('<i class="bl__rest"></i>'); rest.innerHTML = '<u></u>'.repeat(goal.length - i); gap.append(rest);
    };
    deck.forEach((c, k) => {
      const b = html(`<button class="bl__letter" type="button" style="--i:${k}"></button>`);
      b.textContent = c;
      b.addEventListener('click', () => {
        if (busy || b.disabled) return;
        if (c !== goal[i]) {
          slip(); slips++;
          b.classList.remove('is-wrong'); void b.offsetWidth; b.classList.add('is-wrong');
          api.teach(goal.includes(c) ? (i ? t.letter_later : t.letter_first) : t.letter_extra);
          if (slips >= 2) [...opts.children].find(x => !x.disabled && x.textContent === goal[i])?.classList.add('is-hint');
          return;
        }
        sfx.step(); i++; paint();
        b.disabled = true; b.classList.add('is-used'); b.classList.remove('is-hint');
        if (i === goal.length) solved(gap);
      });
      opts.append(b);
    });
    paint();
  }

  function slip() { mistakes++; miss = true; streak = 0; streakEl.hidden = true; }

  async function solved(gap) {
    busy = true; streak++;
    mark('blank', key(rounds[r]), !miss);
    gap.textContent = rounds[r].answer; gap.classList.add('is-full');
    sfx.star(); sparkle(gap, { count: 8 + Math.min(streak, 5) * 4, power: 3 + Math.min(streak, 4) });
    if (streak >= 2) {
      streakEl.textContent = `✦ ${fill(t.streak, { n: num(streak) })}`; streakEl.hidden = false;
      streakEl.classList.remove('is-pop'); void streakEl.offsetWidth; streakEl.classList.add('is-pop');
    }
    api.cheer();
    await wait(level.mode === 'spell' ? 1700 : 1200);
    if (!api.alive()) return;
    if (++r < rounds.length) show();
    else api.win(mistakes <= (level.mode === 'spell' ? 1 : 0) ? 3 : mistakes <= (level.mode === 'spell' ? 5 : 2) ? 2 : 1);
  }

  board.append(root);
  api.say(level.mode === 'spell' ? (level.extra ? t.intro_extra : t.intro_spell) : t.intro);
  show();
}
