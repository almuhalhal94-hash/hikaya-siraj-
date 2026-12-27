// «أحكام التجويد» في قرآني: أحكام رواية حفص عن عاصم، لكل حكم تعريفه وحروفه وطريقة نطقه، وأمثلة من المصحف
// ملوّنٌ فيها موضع الحكم ومسموعة بصوت الشيخ العفاسي، ثم تدريب بالمايك على الآية نفسها.
// النصوص في content/tajweed.json، والأمثلة من content/mushaf بأرقامها (سورة:آية:كلمة).
import { content, fill, html, num } from '../core.js';
import { sfx } from '../audio.js';
import { sayWords, hush } from '../afasy.js';
import { paintWord } from '../tajweed-paint.js';

const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 8.500a5 5 0 0 1 0 7M18 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>';
const plain = name => name.replace(/^سُورَةُ\s*/, '').replace(/ۡ/g, 'ْ');

export default async function tajweed(el, ctx, index, code) {
  const data = await content('tajweed'), t = ctx.ui.quran.tj;
  return data.rules[code] ? rule(el, ctx, index, data, t, code) : list(el, ctx, data, t);
}

function head(ctx, href, label, title, sub) {
  const h = html(`<header class="page__head"><a class="backlink" href="${href}">${CHEVRON}<span></span></a><h1></h1><p></p></header>`);
  h.querySelector('.backlink span').textContent = label; h.querySelector('h1').textContent = title; h.querySelector('p').textContent = sub;
  h.querySelector('.backlink').addEventListener('click', () => sfx.tap());
  return h;
}

function list(el, ctx, data, t) {
  const page = html('<section class="page qr-hub tj"></section>');
  page.append(head(ctx, '#/quran', ctx.ui.quran.title, t.title, t.sub));
  data.groups.forEach(g => {
    const s = html('<section class="tj-group"><h2></h2><p></p><ul></ul></section>');
    s.querySelector('h2').textContent = g.name; s.querySelector('p').textContent = g.sub;
    g.rules.forEach(c => {
      const r = data.rules[c], li = html(`<li><a class="tj-card" href="#/quran/tajweed/${c}"><i></i><span><b></b><small></small></span></a></li>`);
      li.querySelector('i').style.background = r.color;
      li.querySelector('b').textContent = r.name; li.querySelector('small').textContent = r.letters;
      li.querySelector('a').addEventListener('click', e => { e.preventDefault(); sfx.tap(); ctx.go(`#/quran/tajweed/${c}`, li); });
      s.querySelector('ul').append(li);
    });
    page.append(s);
  });
  const note = html('<p class="qr-hub__src"></p>'); note.textContent = t.note; page.append(note);
  el.append(page);
}

async function rule(el, ctx, index, data, t, code) {
  const r = data.rules[code], all = data.groups.flatMap(g => g.rules), at = all.indexOf(code), group = data.groups.find(g => g.rules.includes(code));
  const page = html(`<section class="page qr-hub tj"><article class="tj-rule"><dl></dl><h2></h2><p class="tj-rule__hint"></p><ul class="tj-ex"></ul><p class="tj-rule__msg" aria-live="polite"></p></article><nav class="tj-nav"></nav></section>`);
  page.prepend(head(ctx, '#/quran/tajweed', t.title, r.name, group.name));
  page.style.setProperty('--tj', r.color);
  const dl = page.querySelector('dl');
  [[t.what, r.define], [t.when, r.letters], [t.how, r.how], [t.also, r.note]].forEach(([k, v]) => { if (!v) return; const d = html('<div><dt></dt><dd></dd></div>'); d.querySelector('dt').textContent = k; d.querySelector('dd').textContent = v; dl.append(d); });
  page.querySelector('h2').textContent = t.examples; page.querySelector('.tj-rule__hint').textContent = t.examples_hint;
  const msg = page.querySelector('.tj-rule__msg'), ul = page.querySelector('.tj-ex');
  for (const ref of r.ex) {
    const [s, a, w] = ref.split(':').map(Number), m = index.surahs[s - 1];
    const [T, H] = await Promise.all([content(`mushaf/t${m.b}`), content(`mushaf/h${m.b}`)]);
    const text = T[s].w[a - 1], cols = (H[s][a - 1][w] || [])[3] || [], mine = cols.filter(c => c[0] === code), to = Math.min(text.length - 1, w + 1);
    const li = html(`<li><button type="button" class="tj-ex__say">${EAR}</button><p class="tj-ex__w" dir="rtl"></p><small></small><a class="tj-ex__try" href="#/quran/${s}/${a}/rec">${MIC}<span></span></a></li>`);
    const p = li.querySelector('.tj-ex__w'), x = document.createElement('span'); paintWord(x, text[w], mine, data.rules);
    if (!mine.length) x.style.color = r.color;
    p.append(x); if (to > w) p.append(` ${text[to]}`);
    li.querySelector('small').textContent = fill(t.where, { name: plain(m.name), a: num(a) });
    const b = li.querySelector('.tj-ex__say'); b.setAttribute('aria-label', t.listen);
    b.addEventListener('click', async () => {
      msg.textContent = ''; ul.querySelectorAll('.is-playing').forEach(y => y.classList.remove('is-playing')); li.classList.add('is-playing');
      try { await sayWords(s, a, w, to, text.length); } catch { msg.textContent = ctx.ui.quran.no_audio; }
      li.classList.remove('is-playing');
    });
    li.querySelector('.tj-ex__try span').textContent = t.try;
    li.querySelector('.tj-ex__try').addEventListener('click', e => { e.preventDefault(); hush(); sfx.tap(); ctx.go(e.currentTarget.getAttribute('href'), li); });
    ul.append(li);
  }
  [[at - 1, t.prev, 'is-prev'], [at + 1, t.next, 'is-next']].forEach(([i, label, cls]) => {
    if (!all[i]) return;
    const a = html(`<a class="qr__navlink ${cls}" href="#/quran/tajweed/${all[i]}"><small></small><b></b></a>`);
    a.querySelector('small').textContent = label; a.querySelector('b').textContent = data.rules[all[i]].name;
    a.addEventListener('click', e => { e.preventDefault(); hush(); sfx.tap(); ctx.go(a.getAttribute('href'), a); });
    page.querySelector('.tj-nav').append(a);
  });
  el.append(page);
  return () => hush();
}
