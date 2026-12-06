// «بطاقة الأسبوع»: صورة 1080×1350 تُرسم في الجهاز (canvas) باسم الطفل وفوانيس أسبوعه وأرقامه ودرس من حكاياته،
// يشاركها الأهل (مشاركة الجهاز) أو تُحفظ. لا تُرفع إلى أي مكان. النصوص في ui.fam.card.
import { num, fill } from './core.js';
import { lanternArt } from './journey.js';

const W = 1080, H = 1350;
const svgImg = svg => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = no;
  i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
});
// يلفّ السطر العربي على عرض محدد
function wrap(ctx, text, max) {
  const out = []; let line = '';
  text.split(/\s+/).forEach(w => { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; });
  if (line) out.push(line);
  return out;
}

export async function weekCard({ ui, k, name, w, full, byId }) {
  const t = ui.fam.card;
  await Promise.all(['800 60px Tajawal', '500 40px Tajawal'].map(f => document.fonts.load(f, 'أب')));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.direction = 'rtl'; x.textAlign = 'center';

  // سماء الليل والنجوم
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1630'); g.addColorStop(.6, '#132652'); g.addColorStop(1, '#1e3c6b');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) { x.globalAlpha = .25 + rnd() * .6; x.fillStyle = '#fff4cf'; x.beginPath(); x.arc(rnd() * W, rnd() * H * .75, 1 + rnd() * 2.4, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  // هلال
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(150, 150, 54, 0, 7); x.fill();
  x.fillStyle = '#0c1a38'; x.beginPath(); x.arc(176, 132, 50, 0, 7); x.fill();
  // وهج بلون الطفل
  const rg = x.createRadialGradient(W / 2, 430, 20, W / 2, 430, 380); rg.addColorStop(0, k.color + '66'); rg.addColorStop(1, k.color + '00');
  x.fillStyle = rg; x.fillRect(0, 0, W, 900);

  // العنوان
  x.fillStyle = '#ffd77a'; x.font = '800 44px Tajawal'; x.fillText(t.kicker, W / 2, 110);
  x.fillStyle = '#fff4cf'; x.font = '800 78px Tajawal'; x.fillText(fill(t.title, { name }), W / 2, 205);

  // فانوس كبير بفوانيس الأسبوع المضيئة كلها في زجاجاته (أكثر يوم إضاءة)
  const best = w.lit.reduce((a, l) => (l.length > a.length ? l : a), []);
  const big = await svgImg(lanternArt(best, { glow: k.color }));
  x.drawImage(big, W / 2 - 170, 250, 340, 397);

  // سبعة فوانيس للأسبوع
  const mini = await Promise.all(w.lit.map(l => svgImg(lanternArt(l, { size: 'mini', glow: k.color }))));
  const gap = 132, x0 = W / 2 + gap * 3;
  mini.forEach((im, i) => {
    const cx = x0 - i * gap; // السبت يمينًا
    x.globalAlpha = w.days[i] > w.now ? .35 : 1;
    x.drawImage(im, cx - 46, 690, 92, 107);
    x.fillStyle = '#aab8d8'; x.font = '800 28px Tajawal'; x.fillText(ui.dash.week_days[i], cx, 835);
  });
  x.globalAlpha = 1;

  // ثلاثة أرقام
  const stats = [[w.read.length, t.stories], [w.prayers, t.prayers], [full, t.full]];
  stats.forEach(([n, label], i) => {
    const cx = W / 2 + (1 - i) * 320;
    x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect(cx - 140, 880, 280, 170, 36); x.fill();
    x.fillStyle = '#ffd77a'; x.font = '800 82px Tajawal'; x.fillText(num(n), cx, 975);
    x.fillStyle = '#cfe0f5'; x.font = '800 32px Tajawal'; x.fillText(label, cx, 1022);
  });

  // درس الأسبوع من آخر حكاية قرأها
  const last = w.read.length && byId.get(w.read.at(-1));
  x.font = '500 40px Tajawal'; x.fillStyle = '#fff4cf';
  let lesson = [t.empty];
  if (last) { for (const fs of [40, 36, 32]) { x.font = `500 ${fs}px Tajawal`; lesson = wrap(x, `«${last.lesson}»`, 900); if (lesson.length <= 3) break; } lesson = lesson.slice(0, 3); }
  const lfont = x.font;
  if (last) { x.fillStyle = '#5fd6c8'; x.font = '800 30px Tajawal'; x.fillText(fill(t.lesson, { x: last.title }), W / 2, 1100); x.font = lfont; x.fillStyle = '#fff4cf'; }
  lesson.forEach((l, i) => x.fillText(l, W / 2, (last ? 1150 : 1140) + i * 46));

  // التوقيع
  x.fillStyle = '#ffd77a'; x.font = '800 34px Tajawal'; x.fillText(ui.brand.name, W / 2, 1315);

  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], `${t.file}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: fill(t.title, { name }), text: t.share_text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
