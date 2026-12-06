// «رحلة اليوم»: خمس محطات من الصباح إلى النوم، كل محطة تضيء زجاجة من فانوس اليوم.
// الحالة تُحسب من أقسام التطبيق نفسها (أذكاري، صلاتي، الحكايات، قرآني، أذكار يومي)،
// وتُحفظ خلاصة كل يوم في store.state.journey = { 'YYYY-MM-DD': [محطات تمّت] } (آخر ٦٠ يومًا) لفوانيس الأسبوع.
import { store, dayKey, dayPart } from './core.js';

export const STATIONS = ['morning', 'salati', 'story', 'quran', 'night'];
export const COLORS = { morning: '#ffb35c', salati: '#b9a3ff', story: '#5fd6c8', quran: '#7ec8ff', night: '#ff9fb8' };

/** حالة محطات اليوم لطفل (s = حالته المحفوظة). */
export function today(s = store.state, day = dayKey()) {
  const a = s.adhkar && s.adhkar.day === day ? s.adhkar : {};
  const said = s.daily?.day === day ? s.daily.said || [] : [];
  const prayed = (s.salati?.days?.[day] || []).length;
  return {
    morning: !!(a.morning?.done || a.morning_full?.done),
    salati: prayed >= 5, prayed,
    story: s.storyDay === day,
    quran: s.qday === day,
    night: !!(a.evening?.done || a.evening_full?.done || said.includes('sleep'))
  };
}

export const doneList = st => STATIONS.filter(k => st[k]);

/** المحطة المقترحة الآن بحسب وقت اليوم (أول ما لم يتمّ). */
export function nextStation(st) {
  const order = dayPart() === 'morning' ? STATIONS : ['salati', 'story', 'quran', 'night', 'morning'];
  return order.find(k => !st[k]) || null;
}

/** يحفظ خلاصة اليوم (يُستدعى عند كل انتقال بين الصفحات؛ لا يكتب إلا إذا تغيّر شيء). */
export function record() {
  const day = dayKey(), got = doneList(today());
  const j = store.state.journey || {}, old = j[day] || [];
  const merged = [...new Set([...old, ...got])];
  if (merged.length === old.length) return;
  const keep = Object.keys(j).sort().slice(-59);
  store.set({ journey: { ...Object.fromEntries(keep.map(k => [k, j[k]])), [day]: STATIONS.filter(k => merged.includes(k)) } });
}

/** محطات يوم ماضٍ أو حاضر لطفل (من الخلاصة المحفوظة، مع حالة اليوم الحية). */
export function dayStations(s, day) {
  const saved = s.journey?.[day] || [];
  const live = day === dayKey() ? doneList(today(s, day)) : [];
  const prayed = (s.salati?.days?.[day] || []).length >= 5 ? ['salati'] : [];
  return STATIONS.filter(k => saved.includes(k) || live.includes(k) || prayed.includes(k));
}

/** أيام الأسبوع من السبت حتى اليوم (مفاتيح). */
export function weekDays() {
  const n = new Date(), back = (n.getDay() + 1) % 7;
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(n.getFullYear(), n.getMonth(), n.getDate() + i - back)));
}

/**
 * فانوس اليوم: خمس زجاجات قائمة (بلا خطوط أفقية تقطعها)، كل زجاجة تمتلئ بلون محطتها.
 * lit = قائمة المحطات المضيئة.
 */
let uid = 0;
export function lanternArt(lit = [], { size = 'big', glow = '#ffd77a' } = {}) {
  const gid = `jlf${++uid}`;
  const panes = STATIONS.map((k, i) => {
    const x = 27 + (4 - i) * 13.2, on = lit.includes(k); // الصباح يمينًا (اتجاه القراءة)
    return `<rect class="jl-pane${on ? ' is-on' : ''}" data-k="${k}" x="${x}" y="46" width="11" height="58" rx="5.5" fill="${on ? COLORS[k] : '#1b2f5c'}" style="--d:${i * 90}ms;color:${COLORS[k]}"/>`;
  }).join('');
  const full = lit.length >= STATIONS.length;
  return `<svg class="jl jl--${size}${full ? ' is-full' : ''}" viewBox="0 0 120 140" aria-hidden="true">
    <ellipse class="jl-halo" cx="60" cy="76" rx="${30 + lit.length * 6}" ry="${32 + lit.length * 6}" fill="${glow}" opacity="${(0.05 + lit.length * 0.06).toFixed(2)}"/>
    <path d="M60 6v12" stroke="#c9a24a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="60" cy="8" r="5" fill="none" stroke="#c9a24a" stroke-width="3"/>
    <path d="M34 36q26-22 52 0z" fill="#c9a24a"/>
    <path d="M24 40h72q6 0 6 6v58q0 6-6 6H24q-6 0-6-6V46q0-6 6-6z" fill="#0d1c3f" stroke="#c9a24a" stroke-width="3"/>
    ${lit.length ? `<radialGradient id="${gid}"><stop offset="0" stop-color="#fff4cf"/><stop offset="1" stop-color="#fff4cf" stop-opacity="0"/></radialGradient><ellipse class="jl-flame" cx="60" cy="80" rx="${12 + lit.length * 5}" ry="${16 + lit.length * 5}" fill="url(#${gid})" opacity="${(0.35 + lit.length * 0.12).toFixed(2)}"/>` : ''}
    ${panes}
    <path d="M28 110h64l-8 14H36z" fill="#c9a24a"/>
    <path d="M44 124h32" stroke="#a07a22" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
