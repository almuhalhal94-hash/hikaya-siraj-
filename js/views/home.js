// القسم 1: الصفحة الرئيسية — سِراج يرحّب بالطفل باسمه، و«أكمل رحلتك» (الحكاية التالية)، ومهمّات اليوم، وعالم سراج.
import { content, dayKey, dayPart, fill, html, num, pick, store, wait } from '../core.js';
import { createSiraj, SIRAJ_SVG } from '../siraj.js';
import { STATIONS, COLORS, today as journeyToday, doneList, nextStation, dayStations, weekDays, lanternArt, record } from '../journey.js';
import { sparkle, setKidStars } from '../sky.js';
import { ART as WART } from '../film/witness-art.js';
import { sfx } from '../audio.js';

// مشهد صغير حيّ خلف كل باب (رسم بالكود).
const SCENES = {
  stories: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="150" fill="#14285a"/>
      <g fill="#fff4cf"><circle class="tw" cx="22" cy="22" r="1.6"/><circle class="tw tw--b" cx="92" cy="16" r="1.3"/><circle class="tw tw--c" cx="64" cy="34" r="1.1"/><circle class="tw tw--b" cx="38" cy="46" r="1"/></g>
      <path d="M-6 150L34 62l14 16 16-30 62 102z" fill="#0a1736"/>
      <path d="M34 62l14 16 16-30 10 16-12 8-14-6-8 10z" fill="#1d3a78" opacity=".7"/>
      <ellipse class="pulse" cx="60" cy="112" rx="26" ry="20" fill="#ffd77a" opacity=".35"/>
      <path d="M44 124q2-26 16-26t16 26z" fill="#ffd77a"/>
      <path d="M50 124q2-17 10-17t10 17z" fill="#fff4cf"/>
    </svg>`,
  games: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMid slice">
      <rect width="120" height="150" fill="#0d4a55"/>
      <circle cx="60" cy="74" r="44" fill="#5fd6c8" opacity=".16"/>
      <path class="spin" d="M60 44l8 19 21 2-16 14 5 20-18-11-18 11 5-20-16-14 21-2z" fill="#ffd77a" stroke="#fff4cf" stroke-width="2" stroke-linejoin="round"/>
      <circle class="bob" cx="26" cy="110" r="9" fill="#ff9e7a"/>
      <rect class="bob bob--b" x="86" y="100" width="17" height="17" rx="4" fill="#8fe0d6"/>
      <path class="bob bob--c" d="M92 30l9 16H83z" fill="#fff4cf"/>
      <path class="bob bob--b" d="M30 24a10 10 0 1 0 8 16 8 8 0 0 1-8-16z" fill="#ffd77a"/>
    </svg>`,
  adhkar: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <defs><linearGradient id="dr-dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16305a"/><stop offset=".62" stop-color="#b9617a"/><stop offset="1" stop-color="#ffb35c"/></linearGradient></defs>
      <rect width="120" height="150" fill="url(#dr-dawn)"/>
      <path d="M88 20a11 11 0 1 0 10 17 9 9 0 0 1-10-17z" fill="#fff4cf" opacity=".9"/>
      <g class="rise">
        <g class="spin spin--slow" stroke="#ffe9a8" stroke-width="4" stroke-linecap="round"><path d="M60 62v-12M60 138v12M22 100H10M98 100h12M33 73l-8-8M87 73l8-8M33 127l-8 8M87 127l8 8"/></g>
        <circle cx="60" cy="100" r="27" fill="#ffd77a"/><circle cx="60" cy="100" r="19" fill="#fff4cf"/>
      </g>
      <path d="M-4 150v-30q30-16 64-6t64-8v44z" fill="#0c1c3d"/>
    </svg>`,
  quran: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="150" fill="#123a3a"/>
      <g fill="#fff4cf"><circle class="tw" cx="18" cy="24" r="1.4"/><circle class="tw tw--b" cx="100" cy="30" r="1.2"/><circle class="tw tw--c" cx="70" cy="14" r="1"/></g>
      <ellipse class="pulse" cx="60" cy="86" rx="40" ry="30" fill="#ffd77a" opacity=".3"/>
      <path d="M60 70q-18-8-38-4v42q20-4 38 4z" fill="#fbf3df" stroke="#c9a24a" stroke-width="2.500" stroke-linejoin="round"/>
      <path d="M60 70q18-8 38-4v42q-20-4-38 4z" fill="#f1e2bd" stroke="#c9a24a" stroke-width="2.500" stroke-linejoin="round"/>
      <g stroke="#a07a22" stroke-width="2" stroke-linecap="round" opacity=".7"><path d="M30 78h22M30 86h22M30 94h22M68 78h22M68 86h22M68 94h22"/></g>
      <path d="M26 122l34-12 34 12M34 132l26-18 26 18" fill="none" stroke="#8a5f38" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
  hadith: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="150" fill="#3a2350"/>
      <g fill="#fff4cf"><circle class="tw" cx="20" cy="20" r="1.4"/><circle class="tw tw--b" cx="98" cy="26" r="1.2"/><circle class="tw tw--c" cx="60" cy="12" r="1"/></g>
      <ellipse class="pulse" cx="60" cy="84" rx="36" ry="34" fill="#ffd77a" opacity=".28"/>
      <path d="M34 50h44l8 8v58H34z" fill="#fbf3df" stroke="#c9a24a" stroke-width="2.500" stroke-linejoin="round"/>
      <path d="M78 50v8h8" fill="#f1e2bd" stroke="#c9a24a" stroke-width="2.500" stroke-linejoin="round"/>
      <g stroke="#a07a22" stroke-width="2.200" stroke-linecap="round" opacity=".75"><path d="M44 68h32M44 78h32M44 88h24M44 98h30"/></g>
      <g class="spin spin--slow"><path d="M88 106l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffd77a" stroke="#fff4cf" stroke-width="1.500" stroke-linejoin="round"/></g>
    </svg>`,
  house: `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="150" fill="#2a1f5c"/>
      <g fill="#fff4cf"><circle class="tw" cx="20" cy="28" r="1.4"/><circle class="tw tw--b" cx="100" cy="36" r="1.2"/><circle class="tw tw--c" cx="84" cy="14" r="1"/></g>
      <path d="M60 30a8 8 0 1 0 7 12 6.4 6.4 0 0 1-7-12z" fill="#ffd77a"/>
      <path d="M32 92q0-36 28-42 28 6 28 42z" fill="#5fd6c8"/>
      <path d="M40 92q0-28 20-34" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".3"/>
      <rect x="26" y="90" width="68" height="64" rx="4" fill="#f1e4c3"/>
      <ellipse class="pulse" cx="60" cy="128" rx="24" ry="26" fill="#ffd77a" opacity=".4"/>
      <path d="M47 154v-28q0-13 13-13t13 13v28z" fill="#ffd77a"/>
      <path d="M53 154v-25q0-8 7-8t7 8v25z" fill="#fff4cf"/>
      <rect x="20" y="88" width="80" height="7" rx="3.5" fill="#c9a24a"/>
    </svg>`
};

SCENES.salati = `
    <svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice">
      <rect width="120" height="150" fill="#14284f"/>
      <g fill="#fff4cf"><circle class="tw" cx="16" cy="40" r="1.4"/><circle class="tw tw--b" cx="104" cy="46" r="1.2"/><circle class="tw tw--c" cx="30" cy="58" r="1"/></g>
      <path d="M92 52a9 9 0 1 0 8 13.500 7.200 7.200 0 0 1-8-13.500z" fill="#ffd77a"/>
      <g class="pulse">${[26, 43, 60, 77, 94].map((x, i) => `<circle cx="${x}" cy="${84 - (2 - Math.abs(i - 2)) * 4}" r="5.5" fill="#ffd77a" stroke="#fff4cf" stroke-width="1.2"/>`).join('')}</g>
      <rect x="30" y="98" width="60" height="56" rx="5" fill="#2f9c90" stroke="#c9a24a" stroke-width="3"/>
      <path d="M40 154v-30q0-14 20-20 20 6 20 20v30z" fill="#123056"/>
      <path d="M47 154v-26q0-9 13-13 13 4 13 13v26z" fill="#ffd77a" opacity=".85"/>
      <circle cx="60" cy="110" r="2.4" fill="#ffd77a"/>
    </svg>`;

// أيقونات الرئيسية (بلا أي شكل متقاطع)
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="5" fill="currentColor"/><path d="M5.5 6.5l1.6 1.6M18.5 6.5l-1.6 1.6M3 20h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5z" fill="currentColor"/></svg>';
const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6c3-1.2 6-1 9 1 3-2 6-2.2 9-1v13c-3-1.2-6-1-9 1-3-2-6-2.2-9-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 7v13" stroke="currentColor" stroke-width="2"/></svg>';
const MIHRAB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V11a7 7 0 0 1 14 0v10z" fill="currentColor"/><path d="M9.5 21v-6a2.5 2.5 0 0 1 5 0v6" fill="#0a1630"/></svg>';
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.8 3.6 5 5.6 5 10.7a5 5 0 0 1-10 0c0-2 .9-3.4 2-4.5.1 1.9 1 2.9 2 2.9 0-3-1.2-6 1-9.1z" fill="currentColor"/><path d="M12 13c.4 1.4 2 2.2 2 4a2 2 0 0 1-4 0c0-1 .6-1.6 1.2-2 .1.8.4 1.1.8 1.1 0-1.1-.4-2 0-3.1z" fill="#fff4cf"/></svg>';
const STAR_S = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.3L12 16.7l-5.6 3.2 1.3-6.3L3 9.3l6.3-.7z" fill="currentColor"/></svg>';
const DOCK = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z" fill="currentColor"/></svg>',
  stories: BOOK, play: PLAY,
  games: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.3L12 16.7l-5.6 3.2 1.3-6.3L3 9.3l6.3-.7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  parents: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
};

const MEDAL = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M14 2h8l4 14h-8zM34 2h-8l-4 14h8z" fill="#5fd6c8"/><circle cx="24" cy="34" r="19" fill="#ffd77a" stroke="#c9a24a" stroke-width="3"/><path d="M24 21l3.800 8 8.800 1-6.500 6 1.800 8.700L24 40.300l-7.900 4.400 1.800-8.700-6.500-6 8.800-1z" fill="#fff4cf"/></svg>';
const GIFT = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="20" width="34" height="23" rx="4" fill="#5fd6c8"/><rect x="4" y="13" width="40" height="10" rx="4" fill="#8fe0d6"/><path d="M21 13h6v30h-6z" fill="#ffd77a"/><path d="M24 13q-12-12-15-4t15 4q12-12 15-4t-15 4z" fill="none" stroke="#ffd77a" stroke-width="3.500" stroke-linejoin="round"/></svg>';


// ——— «وادي المغامرة» (10–12 ديسمبر 2026): الرئيسية عالم مرسوم يمشي فيه الطفل على طريق؛
// كل قسم مكان في الوادي، ورحلة اليوم أحجار تضيء، وسراج صغير يقف عند المحطة التالية. ———
const VALLEY_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="vl-stories" viewBox="0 0 120 120">
<ellipse cx="60" cy="104" rx="52" ry="9" fill="#0002"/>
<path d="M8 102 60 16l52 86z" fill="#ff7a59"/><path d="M60 16 34 102h18z" fill="#ffd166"/><path d="M60 16l26 86H68z" fill="#ffd166"/>
<path d="M46 102q14-50 28 0z" fill="#3b1d4a"/><path d="M50 102q10-34 20 0z" fill="#ffd77a"/>
<circle cx="60" cy="86" r="6" fill="#fff4cf"/>
<path d="M60 16V2" stroke="#7a3b16" stroke-width="3" stroke-linecap="round"/><path d="M60 3l16 5-16 5z" fill="#2ec4b6"/>
</symbol>
<symbol id="vl-quran" viewBox="0 0 120 120">
<circle cx="60" cy="56" r="44" fill="#9ff0d4" opacity=".55"/>
<ellipse cx="60" cy="98" rx="46" ry="12" fill="#c0476a"/><ellipse cx="60" cy="94" rx="42" ry="9" fill="#e86a8e"/>
<path d="M60 40Q38 28 14 34v52q24-6 46 6z" fill="#0f7a5c"/><path d="M60 40q22-12 46-6v52q-24-6-46 6z" fill="#11906c"/>
<path d="M60 44Q41 34 20 38v44q22-4 40 6z" fill="#fffaf0"/><path d="M60 44q19-10 40-6v44q-22-4-40 6z" fill="#fff4dd"/>
<path d="M28 50q12-1 24 4M28 60q12-1 24 4M28 70q12-1 24 4M68 54q12-5 24-4M68 64q12-5 24-4M68 74q12-5 24-4" stroke="#0f7a5c" stroke-width="2.5" stroke-linecap="round" fill="none" opacity=".55"/>
</symbol>
<symbol id="vl-games" viewBox="0 0 120 120">
<path d="M60 8C34 8 20 28 20 46c0 22 24 34 32 50h16c8-16 32-28 32-50C100 28 86 8 60 8z" fill="#ff5d8f"/>
<path d="M60 8C48 8 40 28 40 46c0 20 10 34 14 50h12c4-16 14-30 14-50C80 28 72 8 60 8z" fill="#ffd166"/>
<path d="M60 8c-4 0-8 20-8 38 0 20 3 34 4 50h8c1-16 4-30 4-50 0-18-4-38-8-38z" fill="#4cc9f0"/>
<path d="M54 96l2 8M66 96l-2 8" stroke="#7a3b16" stroke-width="2.5"/>
<rect x="49" y="103" width="22" height="13" rx="3" fill="#b5651d"/>
</symbol>
<symbol id="vl-adhkar" viewBox="0 0 120 120">
<g stroke="#ffb703" stroke-width="6" stroke-linecap="round"><path d="M60 18v-12M30 30l-8-8M90 30l8-8M18 60H6M114 60h-12"/></g>
<path d="M22 70a38 38 0 0 1 76 0z" fill="#ffd166"/><path d="M34 70a26 26 0 0 1 52 0z" fill="#fff1b8"/>
<path d="M4 72q56-10 112 0v40H4z" fill="#57cc99"/><path d="M4 86q56-10 112 0v26H4z" fill="#38a3a5"/>
<g fill="#ff7096"><circle cx="30" cy="84" r="7"/><circle cx="90" cy="88" r="7"/></g><g fill="#fff1b8"><circle cx="30" cy="84" r="3"/><circle cx="90" cy="88" r="3"/></g>
</symbol>
<symbol id="vl-salati" viewBox="0 0 120 120">
<path d="M18 112V52q0-40 42-46 42 6 42 46v60z" fill="#4361ee"/><path d="M30 112V56q0-30 30-36 30 6 30 36v56z" fill="#1d2d7a"/>
<path d="M60 24v14" stroke="#ffd166" stroke-width="2"/><path d="M52 38h16l-3 14H55z" fill="#ffd166"/><circle cx="60" cy="45" r="14" fill="#ffd16655"/>
<path d="M34 112l8-40h36l8 40z" fill="#e63946"/><path d="M40 108l6-30h28l6 30z" fill="#f1a208"/><circle cx="60" cy="92" r="6" fill="#e63946"/>
<path d="M66 18a10 10 0 1 1 0-14 8 8 0 1 0 0 14z" fill="#ffd166"/>
</symbol>
<symbol id="vl-hadith" viewBox="0 0 120 120">
<rect x="22" y="20" width="76" height="82" rx="6" fill="#fff1d0"/>
<rect x="14" y="12" width="92" height="16" rx="8" fill="#e09f3e"/><rect x="14" y="94" width="92" height="16" rx="8" fill="#e09f3e"/>
<path d="M36 44h48M36 56h40M36 68h48M36 80h30" stroke="#9e2a2b" stroke-width="5" stroke-linecap="round" opacity=".7"/>
<circle cx="92" cy="96" r="12" fill="#ef476f"/><circle cx="92" cy="96" r="5" fill="#ffd166"/>
</symbol>
<symbol id="vl-house" viewBox="0 0 120 120">
<path d="M24 112V40q0-28 36-30 36 2 36 30v72z" fill="#8d5a97"/>
<path d="M34 104V44q0-22 26-24 26 2 26 24v60z" fill="#3c1f4d"/>
<path d="M34 64h52M34 86h52" stroke="#c38fd1" stroke-width="4"/>
<circle cx="48" cy="56" r="6" fill="#ffd166"/><rect x="64" y="48" width="12" height="14" rx="3" fill="#57cc99"/>
<path d="M44 84l6-12 6 12z" fill="#ff7a59"/><circle cx="72" cy="78" r="6" fill="#4cc9f0"/>
<path d="M10 40l14-2v74l-14 4z" fill="#a974b4"/><path d="M110 40l-14-2v74l14 4z" fill="#a974b4"/>
</symbol>
<symbol id="vl-palm" viewBox="0 0 100 140">
<path d="M48 136q-6-50 4-92h8q-12 42-4 92z" fill="#8a5a2b"/><path d="M50 128h8M49 112h8M49 96h8M50 80h8M51 64h8" stroke="#6b4423" stroke-width="3" stroke-linecap="round"/>
<g fill="#3f9b5a"><path d="M55 44Q30 22 4 34q26-4 50 14z"/><path d="M55 44q25-22 41-8-22-4-40 14z"/><path d="M55 44Q36 46 18 70q22-14 38-20z"/><path d="M56 44q20 2 32 26-14-14-32-20z"/><path d="M55 44q-2-24 12-38 0 20-8 40z" fill="#58b86f"/></g>
</symbol>
</defs></svg>`;
// مواضع الأماكن على لوحة عرضها 390 (x) وارتفاعها 1280 (y)
const VPOS = { stories: [235, 26], quran: [40, 236], games: [225, 380], adhkar: [210, 566], salati: [20, 690], hadith: [215, 880], house: [50, 1086] };
const STATION_PLACE = { morning: 'adhkar', salati: 'salati', story: 'stories', quran: 'quran', night: 'adhkar' };
const VALLEY_ROAD = 'M290 110C110 140 60 250 120 340S320 420 290 540 60 650 110 770 330 870 280 990 90 1100 150 1240';

function cleanName(raw) {
  return raw.replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{M}\s]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

export default async function home(el, { ui, lines, go, refreshChip }) {
  const t = ui.home;
  const siraj = createSiraj({ label: ui.common.siraj });

  const page = html(`<section class="home"><div class="home__hero"></div></section>`);
  const hero = page.firstElementChild;
  hero.append(siraj.el);

  const V = t.v2;
  const doors = html(`<div class="hm">
      <div class="hm__stats"></div>
      <a class="hm-next" href="#/stories"><span class="hm-next__art"></span><span class="hm-next__play" aria-hidden="true">${PLAY}</span>
        <span class="hm-next__body"><small></small><b></b><span class="hm-next__row"><i></i><i></i></span><span class="hm-bar"><i></i></span></span></a>
      <section class="hm-quests jy"><header class="hm-head"><h2></h2><small></small></header>
        <div class="jy__main"><button class="jy__lamp" type="button"></button><div class="hm-quests__list jy__list"></div></div>
        <div class="jy-week"><div class="jy-week__row"></div><p class="jy-week__sum"></p></div></section>
      <section class="hm-world"><header class="hm-head"><h2></h2></header><nav class="hm-tiles"></nav></section>
    </div>`);
  doors.querySelector('.hm-tiles').setAttribute('aria-label', t.doors_label);
  const enter = (a, hash, opts) => a.addEventListener('click', e => { e.preventDefault(); sfx.door(); go(hash, a, opts); });
  t.doors.forEach((d, i) => {
    const a = html(`<a class="hm-tile hm-tile--${d.id}" href="#/${d.id}" style="--i:${i}"><span class="hm-tile__art">${SCENES[d.id] || ''}</span><span class="hm-tile__txt"><b></b><small></small></span></a>`);
    a.querySelector('b').textContent = d.title;
    a.querySelector('small').textContent = d.sub;
    enter(a, `#/${d.id}`);
    doors.querySelector('.hm-tiles').append(a);
  });

  // ——— «أكمل رحلتك»: الحكاية التالية في الرف الذي يمشي فيه الطفل ———
  const nextCard = doors.querySelector('.hm-next');
  let nextHash = '#/stories', nextStory = null;
  Promise.all([content('catalog'), content('library')]).then(([cat, lib]) => {
    const has = new Set(cat.stories.map(x => x.id)), byId = Object.fromEntries(cat.stories.map(x => [x.id, x]));
    const done = id => store.state.completed.includes(id);
    const shelves = lib.shelves.map(sh => ({ ...sh, ready: sh.items.filter(it => has.has(it.story)) })).filter(sh => sh.ready.length);
    const start = Math.max(0, shelves.findIndex(sh => sh.id === store.state.shelf));
    let sh = null, it = null;
    for (let k = 0; k < shelves.length && !it; k++) { sh = shelves[(start + k) % shelves.length]; it = sh.ready.find(x => !done(x.story)); }
    if (!it) { sh = shelves[start]; it = sh.ready[0]; }
    nextStory = byId[it.story]; nextHash = `#/stories/${encodeURIComponent(it.story)}`;
    const read = sh.ready.filter(x => done(x.story)).length;
    nextCard.href = nextHash;
    nextCard.querySelector('.hm-next__art').innerHTML = `<img alt="" decoding="async" src="assets/thumbs/${encodeURIComponent(it.story)}.jpg">`;
    nextCard.querySelector('small').textContent = fill(V.continue, { shelf: sh.title });
    nextCard.querySelector('b').textContent = nextStory.title;
    const [l1, l2] = nextCard.querySelectorAll('.hm-next__row i');
    l1.textContent = fill(V.lesson, { i: num(sh.items.indexOf(it) + 1), who: it.name });
    l2.textContent = fill(V.read, { r: num(read), n: num(sh.ready.length) });
    nextCard.querySelector('.hm-bar i').style.width = `${Math.max(4, (read / sh.ready.length) * 100)}%`;
    nextCard.classList.add('is-ready');
    paintQuests();
  }).catch(() => {});
  const openNext = el => { sfx.door(); go(nextHash, el, nextStory ? { img: `assets/thumbs/${encodeURIComponent(nextStory.id)}.jpg`, story: true } : {}); };
  nextCard.addEventListener('click', e => { e.preventDefault(); openNext(nextCard.querySelector('.hm-next__art')); });

  // ——— رحلة اليوم: خمس محطات من الصباح إلى النوم، كل محطة تضيء زجاجة من فانوس اليوم ———
  const kind = dayPart() === 'morning' ? 'morning' : 'evening';
  const QURAN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C9.5 4.8 6.5 4.5 3.5 5.5v13c3-1 6-.7 8.5 1 2.5-1.7 5.5-2 8.5-1v-13c-3-1-6-.7-8.5 1z" fill="currentColor"/><path d="M12 6.5v13" stroke="#0a1630" stroke-width="1.6"/></svg>';
  const ORDER = [1, ...Array.from({ length: 48 }, (_, i) => 114 - i)]; // الفاتحة ثم قصار المفصل صعودًا (سور الحفظ)
  let suraName = null, suraN = 1;
  content('mushaf/index').then(ix => {
    const q = store.state.quran || {};
    suraN = ORDER.find(n => !q[n]?.heard) || ORDER.find(n => !q[n]?.hifz) || 1;
    suraName = ix.surahs[suraN - 1].name.replace(/^سُورَةُ\s*/, ''); paintQuests();
  }).catch(() => {});
  function quests() {
    const st = journeyToday(), late = new Date().getHours() >= 20;
    const meta = {
      morning: { hash: '#/adhkar/morning', ic: SUN, title: V.q_morning, sub: V.j_morning_sub },
      salati: { hash: '#/salati', ic: MIHRAB, title: V.q_salati, sub: fill(V.q_salati_sub, { i: num(st.prayed) }), n: st.prayed },
      story: { hash: nextHash, ic: BOOK, title: V.q_story, sub: nextStory ? nextStory.title : '', story: true },
      quran: { hash: `#/quran/${suraN}`, ic: QURAN, title: V.j_quran, sub: suraName ? fill(V.j_quran_sub, { x: suraName }) : V.j_quran_any },
      night: { hash: late ? '#/adhkar/daily/sleep' : '#/adhkar/evening', ic: MOON, title: V.j_night, sub: V.j_night_sub }
    };
    return STATIONS.map(id => ({ id, c: COLORS[id], done: !!st[id], ...meta[id] }));
  }
  const lampBtn = doors.querySelector('.jy__lamp');
  lampBtn.addEventListener('click', () => {
    const got = doneList(journeyToday()).length;
    sfx.star(); siraj.react('joy'); sparkle(lampBtn, { count: 10 + got * 4, power: 3 + got / 2 });
    siraj.say(fill(got >= 5 ? V.j_lamp_full : got ? V.j_lamp_some : V.j_lamp_none, { ...vars(), i: num(got), left: num(5 - got) }));
  });
  let firstPaint = true;
  let paintQuests = function () {
    const q = quests(), lit = q.filter(x => x.done).map(x => x.id), got = lit.length;
    const nx = nextStation(journeyToday());
    const box = doors.querySelector('.hm-quests');
    box.querySelector('h2').textContent = V.journey;
    box.querySelector('.hm-head small').textContent = got === 5 ? V.j_done : fill(V.j_sub, { i: num(got) });
    lampBtn.innerHTML = lanternArt(lit, { glow: 'var(--kid, #ffd77a)' }) + `<b class="jy__count">${num(got)}<small>/${num(5)}</small></b>`;
    lampBtn.setAttribute('aria-label', fill(V.j_lamp_label, { i: num(got) }));
    lampBtn.classList.toggle('is-first', firstPaint); firstPaint = false;
    const list = box.querySelector('.hm-quests__list'); list.textContent = '';
    q.forEach((x, i) => {
      const a = html(`<a class="hm-quest jy-st${x.done ? ' is-done' : ''}${x.id === nx ? ' is-next' : ''}" href="${x.hash}" style="--c:${x.c};--i:${i}"><span class="hm-quest__ic">${x.ic}</span><span class="hm-quest__txt"><b></b><small></small></span><span class="hm-quest__check">${x.done ? CHECK : x.n ? `<em>${num(x.n)}/${num(5)}</em>` : ''}</span></a>`);
      a.querySelector('b').textContent = x.title; a.querySelector('small').textContent = x.done ? V.done : x.id === nx ? fill(V.j_now, { x: x.sub }) : x.sub;
      a.addEventListener('click', e => { e.preventDefault(); if (x.story) return openNext(a); sfx.door(); go(x.hash, a); });
      list.append(a);
    });
    paintWeek();
    if (got >= 3 && store.state.questDay !== dayKey()) {
      store.set({ questDay: dayKey(), stars: store.state.stars + 1 });
      setKidStars(store.state.stars); paintStats(); paintMine();
      setTimeout(() => { sfx.success(); siraj.react('joy'); siraj.say(fill(V.quests_star, vars())); sparkle(lampBtn, { count: 30, power: 6 }); }, 900);
    }
    if (got === 5 && store.state.journeyDay !== dayKey()) {
      record();
      store.set({ journeyDay: dayKey(), stars: store.state.stars + 1 });
      setKidStars(store.state.stars); paintStats(); paintMine(); paintWeek();
      setTimeout(() => {
        sfx.success(); siraj.react('joy'); siraj.say(fill(V.j_full_star, vars()));
        lampBtn.classList.add('is-burst'); sparkle(lampBtn, { count: 60, power: 9 });
        setTimeout(() => sparkle(siraj.lantern, { count: 30, power: 6 }), 500);
      }, 2200);
    }
  };
  function paintWeek() {
    const days = weekDays(), now = dayKey(), row = doors.querySelector('.jy-week__row'); row.textContent = '';
    let full = 0;
    days.forEach((d, i) => {
      const lit = d > now ? [] : dayStations(store.state, d);
      if (lit.length === 5) full++;
      const c = html(`<span class="jy-day${d === now ? ' is-today' : ''}${d > now ? ' is-later' : ''}${lit.length === 5 ? ' is-full' : ''}" style="--i:${i}">${lanternArt(lit, { size: 'mini', glow: 'var(--kid, #ffd77a)' })}<small></small></span>`);
      c.querySelector('small').textContent = ui.dash.week_days[i];
      c.title = fill(V.j_day_title, { i: num(lit.length) });
      row.append(c);
    });
    doors.querySelector('.jy-week__sum').textContent = full ? fill(V.j_week_full, { n: num(full) }) : V.j_week_none;
  }
  function streak() {
    const set = new Set(store.state.days); let n = 0; const d = new Date();
    if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function paintStats() {
    const n = streak(), st = doors.querySelector('.hm__stats');
    st.innerHTML = `<span class="hm-chip hm-chip--fire" title="">${FLAME}<b></b></span><span class="hm-chip hm-chip--star">${STAR_S}<b></b></span>`;
    const [f, s2] = st.querySelectorAll('.hm-chip');
    f.querySelector('b').textContent = fill(V.streak, { n: num(n) }); f.title = V.streak_label; f.setAttribute('aria-label', `${V.streak_label}: ${num(n)}`);
    s2.querySelector('b').textContent = num(store.state.stars);
  }
  doors.querySelector('.hm-world h2').textContent = V.world;

  // الشريط السفلي: الرئيسية، الحكايات، زر ذهبي «أكمل الحكاية»، الألعاب، الأهل
  const dock = html(`<nav class="dock"></nav>`);
  dock.setAttribute('aria-label', V.dock_label);
  V.dock.forEach(d => {
    const b = html(`<a class="dock__btn${d.id === 'play' ? ' dock__btn--big' : ''}${d.id === '' ? ' is-on' : ''}" href="#/${d.id}"><span>${DOCK[d.id || 'home']}</span><small></small></a>`);
    b.querySelector('small').textContent = d.title;
    if (d.id === 'play') { b.setAttribute('aria-label', d.title); b.addEventListener('click', e => { e.preventDefault(); openNext(b.querySelector('span')); }); }
    else if (d.id) enter(b, `#/${d.id}`);
    else b.addEventListener('click', e => { e.preventDefault(); sfx.tap(); scrollTo({ top: 0, behavior: 'smooth' }); });
    dock.append(b);
  });


  // ——— وادي المغامرة ———
  const VL = t.v3;
  // الوادي يتبع ساعة الطفل الحقيقية: فجر، نهار، غروب، ليل بيراعات وفوانيس مضيئة (النسخة التجريبية)
  const hr = new Date().getHours() + new Date().getMinutes() / 60;
  const phase = new URLSearchParams(location.search).get('t') || (hr >= 4.5 && hr < 7 ? 'dawn' : hr >= 7 && hr < 16 ? 'day' : hr >= 16 && hr < 18.5 ? 'dusk' : 'night');
  const flies = Array.from({ length: 22 }, (_, i) => `<i class="vl__fly" style="left:${(i * 37) % 96 + 2}%;top:${(i * 173) % 1200 + 40}px;--d:${(i % 7) * -0.9}s;--s:${0.6 + (i % 4) * 0.2}"></i>`).join('');
  const valley = html(`<section class="vl vl--${phase}">${VALLEY_DEFS}
      <header class="vl__head"><h2></h2><p></p><div class="vl__stones"></div></header>
      <div class="vl__world">
        <svg class="vl__land vl__land--dunes" viewBox="0 0 390 1280" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 250q120-40 390 10v1020H0z" fill="#f0c587"/><path d="M0 600q200-60 390 20v660H0z" fill="#e8b46f"/><path d="M0 960q160 40 390-30v350H0z" fill="#dea05c"/></svg>
        <svg class="vl__land" viewBox="0 0 390 1280" preserveAspectRatio="none" aria-hidden="true">
          <path d="${VALLEY_ROAD}" fill="none" stroke="#fff4dd" stroke-width="34" stroke-linecap="round"/>
          <path class="vl__dash" d="${VALLEY_ROAD}" fill="none" stroke="#e0a86a" stroke-width="5" stroke-dasharray="2 18" stroke-linecap="round"/>
          <ellipse cx="70" cy="1080" rx="40" ry="10" fill="#4cc9f088"/>
        </svg>
        <svg class="vl__palm" style="left:2%;top:290px" aria-hidden="true"><use href="#vl-palm"/></svg>
        <svg class="vl__palm vl__palm--s" style="left:82%;top:736px" aria-hidden="true"><use href="#vl-palm"/></svg>
        <i class="vl__cloud" style="top:40px"></i><i class="vl__cloud" style="top:470px;animation-delay:-22s;scale:.7"></i>
        <div class="vl__flies" aria-hidden="true">${flies}</div>
        <div class="vl__places"></div>
        <div class="vl__walker" aria-hidden="true"><span class="vl__glow"></span>${SIRAJ_SVG}<p class="vl__bub"></p></div>
      </div>
    </section>`);
  valley.querySelector('h2').textContent = VL.title;
  const places = valley.querySelector('.vl__places'), walker = valley.querySelector('.vl__walker'), wbub = walker.querySelector('.vl__bub');
  let bubTimer = 0;
  const walkTo = (id, text) => {
    const [x, y] = VPOS[id];
    walker.style.left = `${((x + (x > 150 ? -46 : 122)) / 390) * 100}%`; walker.style.top = `${y + 34}px`;
    if (text) { wbub.textContent = text; wbub.classList.remove('is-on'); void wbub.offsetWidth; wbub.classList.add('is-on'); clearTimeout(bubTimer); bubTimer = setTimeout(() => wbub.classList.remove('is-on'), 4500); }
  };
  t.doors.forEach((d, i) => {
    const [x, y] = VPOS[d.id] || [100, 100 + i * 160];
    const a = html(`<a class="vl-place" href="#/${d.id}" style="left:${(x / 390) * 100}%;top:${y}px;--i:${i}"><svg class="vl-place__art" aria-hidden="true"><use href="#vl-${d.id}"/></svg><span class="vl-place__sign"><b></b><small></small></span></a>`);
    a.querySelector('b').textContent = d.title; a.querySelector('small').textContent = d.sub;
    a.dataset.id = d.id;
    a.addEventListener('click', e => {
      e.preventDefault(); sfx.door();
      a.classList.remove('is-hit'); void a.offsetWidth; a.classList.add('is-hit');
      walkTo(d.id, fill(VL.go, { x: d.title }));
      const art = a.querySelector('.vl-place__art');
      setTimeout(() => d.id === 'stories' ? openNext(art) : go(`#/${d.id}`, art), 520);
    });
    places.append(a);
  });
  function paintValley() {
    const q = quests(), got = q.filter(x => x.done).length, nx = nextStation(journeyToday());
    valley.querySelector('.vl__head p').textContent = got === 5 ? V.j_done : fill(VL.sub, { i: num(got) });
    const row = valley.querySelector('.vl__stones'); row.textContent = '';
    q.forEach((x, i) => {
      const b = html(`<a class="vl-stone${x.done ? ' is-lit' : ''}${x.id === nx ? ' is-next' : ''}" href="${x.hash}" style="--c:${x.c};--i:${i}"><span>${x.ic}</span><small></small></a>`);
      b.querySelector('small').textContent = x.title;
      b.setAttribute('aria-label', `${x.title}: ${x.done ? V.done : x.sub}`);
      b.addEventListener('click', e => { e.preventDefault(); if (x.story) return openNext(b); sfx.door(); go(x.hash, b); });
      row.append(b);
    });
    const story = places.querySelector('[data-id="stories"] small');
    if (story && nextStory) story.textContent = nextStory.title;
    walkTo(STATION_PLACE[nx] || 'stories');
  }

  // ——— «بستان سراج» (نسخة تجريبية): كل درس يُنبت شيئًا، وبيت سراج يُبنى مرحلةً بعد مرحلة ———
  const gs = store.state;
  const lessons = (gs.completed || []).length + Object.values(gs.quran || {}).filter(x => x && (x.heard || x.hifz)).length
    + Object.values(gs.games || {}).flat().filter(x => x > 0).length + Object.values(gs.salati?.days || {}).filter(d => d.length >= 5).length;
  const seen = Math.min(gs.gardenSeen ?? 0, lessons);
  const rnd = i => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5; return x - Math.floor(x); };
  const PLANT = [
    (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0v-16" stroke="#3f9b5a" stroke-width="2.5"/><circle cy="-19" r="6" fill="#ff7096"/><circle cy="-19" r="2.4" fill="#ffe9a8"/></g>`,
    (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0v-14" stroke="#3f9b5a" stroke-width="2.5"/><circle cy="-17" r="5.5" fill="#ffd166"/><circle cy="-17" r="2.2" fill="#c97b0a"/></g>`,
    (x, y) => `<g transform="translate(${x} ${y})"><ellipse cy="-8" rx="13" ry="10" fill="#57cc99"/><ellipse cx="-4" cy="-11" rx="6" ry="4" fill="#80ed99"/></g>`,
    (x, y) => `<g transform="translate(${x} ${y})"><path d="M-2 0q-2-18 2-34h3q-4 16-1 34z" fill="#8a5a2b"/><path d="M1-34Q-12-44-24-38q14-1 25 6zM1-34q12-12 22-6-12 0-21 8zM1-34q-10 4-16 16 10-8 17-12zM1-34q10 3 14 15-6-8-14-11z" fill="#3f9b5a"/></g>`,
    (x, y) => `<g transform="translate(${x} ${y})"><path d="M-2 0v-14h4V0z" fill="#8a5a2b"/><circle cy="-22" r="12" fill="#6a9a4b"/><circle cx="-5" cy="-20" r="2" fill="#2b3a1a"/><circle cx="4" cy="-25" r="2" fill="#2b3a1a"/><circle cx="5" cy="-17" r="2" fill="#2b3a1a"/></g>`
  ];
  const plants = Array.from({ length: Math.min(lessons, 48) }, (_, i) => {
    const x = 20 + rnd(i) * 350, y = 150 + rnd(i + 50) * 80;
    return { y, svg: `<g class="vg-p${i >= seen ? ' is-new' : ''}" style="--d:${(i - seen) * 0.18}s">${PLANT[i % PLANT.length](x.toFixed(1), y.toFixed(1))}</g>` };
  }).sort((a, b) => a.y - b.y).map(p => p.svg).join('');
  const st = lessons >= 15 ? 4 : lessons >= 10 ? 3 : lessons >= 6 ? 2 : lessons >= 3 ? 1 : 0;
  const house = `<g class="vg-house" transform="translate(150 70)">
      ${st >= 1 ? '<rect class="vg-b" x="0" y="74" width="92" height="10" rx="3" fill="#b07a45"/>' : '<rect x="0" y="80" width="92" height="4" rx="2" fill="#c99a62" opacity=".6"/>'}
      ${st >= 2 ? '<rect class="vg-b" x="6" y="30" width="80" height="46" fill="#f3d9b1"/><path class="vg-b" d="M6 44h80M6 60h80" stroke="#e2c28f" stroke-width="2"/>' : ''}
      ${st >= 3 ? '<path class="vg-b" d="M36 76V56q10-12 20 0v20z" fill="#7a3b16"/><path class="vg-b" d="M66 52v-8q5-6 10 0v8z" fill="#ffd77a"/>' : ''}
      ${st >= 4 ? '<path class="vg-b" d="M0 32h92l-8-14H8z" fill="#c9772a"/><path class="vg-b" d="M18 18v-8h56v8" fill="#e09f3e"/>' : ''}
    </g>`;
  const garden = html(`<section class="vg"><h3></h3><p></p>
      <svg class="vg__art" viewBox="0 0 390 250" aria-hidden="true">
        <ellipse cx="195" cy="200" rx="200" ry="56" fill="#9fcf6f"/><ellipse cx="195" cy="196" rx="180" ry="44" fill="#b8de85"/>
        ${house}${plants}
      </svg></section>`);
  garden.querySelector('h3').textContent = VL.garden;
  garden.querySelector('p').textContent = lessons ? fill(VL.garden_n, { n: num(lessons) }) : VL.garden_none;
  valley.append(garden);
  if (lessons > seen) store.set({ gardenSeen: lessons });
  paintValley();

  // ——— (تجريبي) سِراج يعرف الطفل: يرحّب باسمه ويذكّره أين وقف ———
  const kidName = gs.name || VL.hi_kid, lp = gs.lastPlace;
  const whenOf = at => { const k = dayKey(new Date(at)), y = new Date(); y.setDate(y.getDate() - 1); return k === dayKey() ? VL.when_today : k === dayKey(y) ? VL.when_yday : VL.when_ago; };
  const sayLong = (id, text, hash, ms = 7000) => {
    walkTo(id, text); clearTimeout(bubTimer);
    if (hash) { const b = html(`<button type="button" class="vl__bubgo"></button>`); b.textContent = VL.hi_go; b.addEventListener('click', e => { e.stopPropagation(); sfx.door(); id === 'stories' ? openNext(b) : go(hash, b); }); wbub.append(b); }
    wbub.classList.toggle('has-go', !!hash);
    bubTimer = setTimeout(() => wbub.classList.remove('is-on', 'has-go'), ms);
  };
  let hello;
  if (lp && VPOS[lp.id]) {
    const place = (t.doors.find(d => d.id === lp.id) || {}).title || '';
    hello = lp.id === 'stories' && gs.lastStory
      ? [lp.id, fill(VL.hi_story, { name: kidName, when: whenOf(lp.at), story: gs.lastStory })]
      : [lp.id, fill(VL.hi_back, { name: kidName, when: whenOf(lp.at), place })];
  } else hello = ['stories', fill(VL.hi_new, { name: kidName })];
  setTimeout(() => sayLong(hello[0], hello[1], lp && VPOS[lp.id] ? `#/${lp.id}` : '', 7500), 1400);
  if (lessons > seen) setTimeout(() => walkTo('house', fill(VL.garden_new, { n: num(lessons - seen) })), 9400);

  // ——— (تجريبي) الشاهد يزور الوادي: آخر شاهد سمع الطفل حكايته يقف على الطريق ———
  const world = valley.querySelector('.vl__world');
  content('catalog').then(({ stories }) => {
    const s = gs.lastStoryId && stories.find(x => x.id === gs.lastStoryId);
    const a = s && WART[s.art]; if (!a) return;
    const v = html(`<button type="button" class="vl-visitor" style="left:${(96 / 390) * 100}%;top:104px"><svg viewBox="0 0 200 200"></svg><span></span></button>`);
    const svg = v.querySelector('svg'); svg.style.setProperty('--wt-skin', a.skin); svg.style.setProperty('--wt-ink', a.ink); svg.innerHTML = a.svg;
    v.querySelector('span').textContent = fill(VL.visit, { w: s.witness });
    v.setAttribute('aria-label', fill(VL.visit_aria, { w: s.witness }));
    v.addEventListener('click', e => {
      e.stopPropagation(); sfx.tap();
      v.classList.remove('is-wave'); void v.offsetWidth; v.classList.add('is-wave');
      sayLong('stories', fill(VL.visit_say, { w: s.witness, lesson: s.lesson }), '', 8000);
    });
    world.append(v);
  }).catch(() => {});

  // ——— (تجريبي) كنز الوادي اليومي: مكان مختلف كل يوم، وتلميحات بارد/دافئ/حار بلا علامات ———
  // مواضع خارج الأماكن والشاهد الزائر (إحداثيات عرض 390)
  const TR = [[120, 470], [330, 300], [100, 620], [270, 820], [375, 1080], [260, 1150], [60, 960], [170, 30], [200, 860], [370, 800]];
  const dk = dayKey(), seed = [...dk].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [tx, ty] = TR[seed % TR.length];
  const trChip = html(`<p class="vl__hunt"></p>`); valley.querySelector('.vl__head').append(trChip);
  const chest = html(`<div class="vl-chest" style="left:${(tx / 390) * 100}%;top:${ty}px" aria-hidden="true"><svg viewBox="0 0 64 56"><path d="M6 24h52v26a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#a9652b"/><path d="M6 24h52v8H6z" fill="#8a4e1e"/><path class="vl-chest__lid" d="M6 24q0-18 26-18t26 18z" fill="#c47a35"/><rect x="28" y="20" width="8" height="12" rx="2" fill="#ffd77a"/><circle class="vl-chest__gem" cx="32" cy="14" r="7" fill="#7ee0ff"/></svg></div>`);
  const paintHunt = () => { const got = gs.treasureDay === dk; trChip.textContent = got ? VL.tr_found : VL.tr_hunt; trChip.classList.toggle('is-got', got); chest.classList.toggle('is-open', got); };
  world.append(chest); paintHunt();
  world.addEventListener('click', e => {
    if (gs.treasureDay === dk || e.target.closest('a, button, .vl-place')) return;
    const r = world.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 390, y = e.clientY - r.top, d = Math.hypot((x - tx) * 1.2, y - ty);
    const hint = html(`<span class="vl-hint"></span>`); hint.style.left = `${(x / 390) * 100}%`; hint.style.top = `${y}px`;
    if (d < 48) {
      store.set({ treasureDay: dk, stars: store.state.stars + 1 }); paintHunt(); sfx.success();
      sparkle(chest, { count: 26, power: 6 });
      sayLong(STATION_PLACE[nextStation(journeyToday())] || 'stories', VL.tr_yay, '', 5000); return;
    }
    sfx.tap();
    const lvl = d < 120 ? 'hot' : d < 250 ? 'warm' : 'cold';
    hint.classList.add(`is-${lvl}`);
    hint.textContent = lvl === 'cold' && Math.abs(y - ty) > 200 ? `${VL.tr_cold} ${y > ty ? VL.tr_up : VL.tr_down}` : VL[`tr_${lvl}`];
    world.append(hint); setTimeout(() => hint.remove(), 1800);
  });
  const paintQuests0 = paintQuests;
  paintQuests = () => { paintQuests0(); paintValley(); };

  const mine = html(`<section class="mine"><span class="chip mine__stars"></span><h2></h2><div class="mine__badges"></div><p class="mine__hint" aria-live="polite"></p></section>`);
  const pl = html(`<a class="parents-link" href="#/parents"></a>`);
  pl.textContent = t.parents_link;
  pl.addEventListener('click', e => { e.preventDefault(); sfx.tap(); go('#/parents'); });
  page.append(doors, valley, mine, pl, dock);
  page.classList.add('home--v2', 'home--valley');
  el.append(page);

  // ——— القسم 6: نجومي، أوسمتي، وهدية اليوم ———
  const D = ui.daily;
  const earned = b => {
    const s = store.state, r = b.rule;
    if (r.type === 'story') return s.completed.includes(r.id);
    if (r.type === 'stories') return s.completed.length >= r.n;
    if (r.type === 'adhkar') return (s.adhkarTotal?.[r.kind] || 0) >= r.n;
    if (r.type === 'gameStars') return Object.values(s.games || {}).flat().reduce((a, v) => a + (v || 0), 0) >= r.n;
    if (r.type === 'days') return s.days.length >= r.n;
    if (r.type === 'house') return (s.met || []).length >= r.n;
    if (r.type === 'salati') return Object.values(s.salati?.days || {}).filter(d => d.length >= 5).length >= r.n;
    return false;
  };
  function paintMine() {
    mine.querySelector('.mine__stars').textContent = `★ ${fill(D.stars, { n: num(store.state.stars) })}`;
    mine.querySelector('h2').textContent = D.badges_title;
    const row = mine.querySelector('.mine__badges'); row.textContent = '';
    D.badges.forEach((b, i) => {
      const got = store.state.badges.includes(b.id);
      const btn = html(`<button class="badge${got ? ' is-got' : ''}" type="button" style="--i:${i}"><i>${MEDAL}</i><b></b></button>`);
      btn.querySelector('b').textContent = b.name;
      btn.addEventListener('click', () => { sfx.tap(); mine.querySelector('.mine__hint').textContent = fill(got ? D.badge_got : D.badge_locked, b); if (got) sparkle(btn, { count: 8, power: 3 }); });
      row.append(btn);
    });
  }
  /** يمنح الأوسمة المستحقة ويعلن أولها. */
  function awardBadges() {
    const fresh = D.badges.filter(b => !store.state.badges.includes(b.id) && earned(b));
    if (!fresh.length) return false;
    store.set({ badges: [...store.state.badges, ...fresh.map(b => b.id)] });
    paintMine();
    siraj.say(fill(D.badge_new, { badge: fresh[0].name, name: store.state.name }));
    sfx.success(); siraj.react('joy');
    const node = mine.querySelectorAll('.badge')[D.badges.indexOf(fresh[0])];
    setTimeout(() => sparkle(node, { count: 24, power: 5 }), 600);
    return true;
  }
  function offerGift() {
    if (store.state.gift === dayKey()) return;
    const g = html(`<button class="gift" type="button">${GIFT}<span></span></button>`);
    g.querySelector('span').textContent = D.gift;
    g.setAttribute('aria-label', D.gift_label);
    g.addEventListener('click', () => {
      store.set({ gift: dayKey(), stars: store.state.stars + 1 });
      setKidStars(store.state.stars);
      sfx.success(); siraj.react('joy'); sparkle(g, { count: 30, power: 6 });
      siraj.say(fill(pick(lines.daily_surprise), vars()));
      g.classList.add('is-open'); setTimeout(() => g.remove(), 700);
      paintMine();
    });
    hero.append(g);
  }
  paintMine(); paintStats(); paintQuests();

  const vars = () => ({ name: store.state.name });

  async function openDoors() {
    page.classList.remove('is-asking');
    await wait(120);
    doors.classList.add('is-open');
  }

  function askName(prompt) {
    page.classList.add('is-asking');
    doors.classList.remove('is-open');
    const form = html(`
      <form class="namebox" novalidate>
        <input class="namebox__input" name="name" type="text" maxlength="16" autocomplete="given-name" enterkeyhint="go">
        <button class="btn" type="submit"></button>
      </form>`);
    const input = form.querySelector('input');
    input.placeholder = t.name_placeholder;
    input.setAttribute('aria-label', t.name_label);
    input.value = store.state.name;
    form.querySelector('button').textContent = t.name_button;
    hero.append(form);
    siraj.say(prompt);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const name = cleanName(input.value);
      if (!name) {
        sfx.oops(); siraj.react('shy'); siraj.say(t.name_empty);
        form.classList.remove('is-shake'); void form.offsetWidth; form.classList.add('is-shake');
        input.focus();
        return;
      }
      store.set({ name });
      refreshChip();
      sfx.success(); siraj.react('joy'); sparkle(siraj.lantern, { count: 26, power: 5 });
      form.classList.add('is-done');
      siraj.say(fill(t.welcome_new, vars()));
      await wait(350);
      form.remove();
      openDoors();
    });
  }

  siraj.lantern.addEventListener('click', () => {
    sfx.star(); siraj.react('joy'); sparkle(siraj.lantern, { count: 10, power: 3 });
    if (store.state.name) siraj.say(fill(pick(lines.on_touch), vars()));
  });

  const onRename = () => { if (!page.querySelector('.namebox')) { sfx.tap(); askName(t.name_again); } };
  document.addEventListener('siraj:rename', onRename);

  if (store.state.name) {
    siraj.say(fill(pick(lines.greetings[dayPart()]), vars()));
    openDoors();
    if (!awardBadges()) offerGift(); else setTimeout(offerGift, 4000);
  } else {
    askName(pick(lines.greetings.first_visit));
  }

  return () => document.removeEventListener('siraj:rename', onRename);
}
