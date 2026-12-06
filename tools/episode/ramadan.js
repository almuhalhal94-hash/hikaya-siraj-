// مقدمة الحلقة وخاتمتها على نسق نشيد «في رمضان أنت الرابح» (النموذج الذي أرسله أ. طلال):
// سماء ليل بنفسجية، حبل فوانيس صغيرة يتأرجح، هلال، مسجد ونخيل ظلال، الكلمات تظهر كلمةً كلمة أعلى الشاشة (الحالية ذهبية)،
// وصندوق العنوان بإطار ذهبي. الفرق عن النموذج: لا يُرسم أشخاص (قاعدة سِراج)؛ بطل المشهد فانوس سِراج.
import { SIRAJ_SVG } from '../../js/siraj.js';

const W = 1920;
// فانوس صغير معلّق (مثل فوانيس النموذج)
const lantern = (x, y, d) => `<g class="rm-lan" style="transform-origin:${x}px ${y}px;animation-delay:-${d}s">
  <path d="M${x} ${y}v14" stroke="#b98a4a" stroke-width="2"/>
  <path d="M${x - 9} ${y + 16}h18l5 9-5 26h-18l-5-26z" fill="#6b3a26" stroke="#d9a65a" stroke-width="2"/>
  <path d="M${x - 5} ${y + 24}h10v20h-10z" fill="#ffd77a" class="rm-lan__glass"/>
  <path d="M${x - 7} ${y + 51}h14l-7 9z" fill="#d9a65a"/></g>`;

function garland(y, n, sag, delay = 0) {
  const step = W / (n - 1);
  let d = `M-40 ${y}`, lans = '';
  for (let i = 0; i < n; i++) {
    const x = i * step;
    d += ` Q${x - step / 2} ${y + sag} ${x} ${y}`;
    if (i > 0 && i < n) lans += lantern(x - step / 2, y + sag / 2, (i * 0.37 + delay) % 3);
  }
  return `<path d="${d}" fill="none" stroke="#c9944e" stroke-width="2.4" opacity=".7"/>${lans}`;
}

// مسجد ونخيل ظلال (قبة بهلال ومئذنتان، بلا أي شكل متقاطع)
const mosque = `<g class="rm-mosque" fill="#2a1219">
  <rect x="700" y="760" width="520" height="220"/>
  <path d="M760 770q200-260 400 0z"/>
  <path d="M955 545v-30" stroke="#2a1219" stroke-width="6"/><path d="M968 505a16 16 0 1 1-6-24a12 12 0 1 0 6 24z" fill="#d9a65a"/>
  <rect x="610" y="560" width="46" height="420"/><path d="M604 560l29-70 29 70z"/><rect x="598" y="650" width="70" height="12" rx="4"/>
  <rect x="1264" y="560" width="46" height="420"/><path d="M1258 560l29-70 29 70z"/><rect x="1252" y="650" width="70" height="12" rx="4"/>
  ${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect class="rm-win" style="animation-delay:${i * 0.18}s" x="${742 + i * 64}" y="850" width="40" height="100" rx="20" fill="#e6b35c"/>`).join('')}
</g>`;
const palm = (x, s, flip) => `<g class="rm-palm" transform="translate(${x} 980) scale(${flip ? -s : s} ${s})" fill="none" stroke="#2a1219" stroke-linecap="round">
  <path d="M0 0q10-200-12-380" stroke-width="16"/>
  ${[[-160, -20], [-120, -90], [-40, -130], [60, -120], [150, -60], [170, 10]].map(([dx, dy]) => `<path d="M-12 -380q${dx / 2} ${dy - 60} ${dx} ${dy + 40}" stroke-width="9"/>`).join('')}
</g>`;

const tree = `<g class="rm-tree"><path d="M0 0q-6-120 4-230" stroke="#4a2a18" stroke-width="22" fill="none" stroke-linecap="round"/>
  <g class="rm-crown"><circle cx="0" cy="-300" r="120" fill="#5f8f3e"/><circle cx="-95" cy="-250" r="85" fill="#6e9e47"/><circle cx="95" cy="-255" r="88" fill="#55833a"/><circle cx="10" cy="-380" r="80" fill="#74a64c"/></g>
  ${[[-60, -310], [40, -350], [90, -260], [-110, -240], [10, -250], [-20, -400], [70, -400], [-130, -300]].map(([x, y], i) =>
    `<circle class="rm-fruit" style="animation-delay:${i * 0.12}s" cx="${x}" cy="${y}" r="16" fill="#ffb340"/>`).join('')}</g>`;

export function ramadanScene({ plain = false } = {}) {
  return `<div class="rm${plain ? ' rm--plain' : ''}">
    <div class="rm-sky"></div><div class="rm-glow"></div>
    <div class="rm-stars">${Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;top:${Math.random() * 62}%;--s:${0.4 + Math.random()};animation-delay:-${(Math.random() * 4).toFixed(2)}s;animation-duration:${(2 + Math.random() * 3).toFixed(2)}s"></i>`).join('')}</div>
    <div class="rm-moon"></div>
    <svg class="rm-art" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice">
      <g class="rm-g1">${garland(250, 9, 70)}</g><g class="rm-g2">${garland(380, 7, 60, 1.3)}</g>
      <g class="rm-ground"><path d="M0 975h1920v105H0z" fill="#170a0d"/></g>
      ${mosque}${palm(380, 1, false)}${palm(1540, 1.05, true)}
      <g transform="translate(470 980)" class="rm-treewrap">${tree}</g>
      <g class="rm-drop"><path d="M0 0q14 22 0 30q-14-8 0-30z" fill="#8fe3ff"/></g>
    </svg>
    <div class="rm-lamp">${SIRAJ_SVG}</div>
    <p class="rm-lyric"></p>
    <div class="rm-box"><h1></h1><i></i><p></p></div>
  </div>`;
}

/** يشغّل الكلمات كلمةً كلمة: lines من ramadan.json، والوقت نسبةً لبداية المقطع (from). */
export function lyrics(el, part, schedule) {
  for (const line of part.lines) {
    const t0 = line[0][1];
    schedule(t0 - part.from - 0.1, () => { el.innerHTML = ''; el.classList.remove('is-out'); });
    line.forEach(([w, t], i) => {
      if (w == null) { schedule(t - part.from, () => el.classList.add('is-out')); return; }
      schedule(t - part.from, () => {
        el.querySelectorAll('.now').forEach(s => s.classList.remove('now'));
        const s = document.createElement('span'); s.className = 'now'; s.textContent = w; el.append(s, ' ');
      });
    });
  }
}
