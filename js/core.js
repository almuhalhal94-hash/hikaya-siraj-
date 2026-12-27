// أدوات مشتركة: التخزين المحلي، تحميل المحتوى، ووقت اليوم.

const KEY = 'hikaya-siraj:v1';
const defaults = { name: '', sound: true, stars: 0, lastStory: '', completed: [], days: [], badges: [], adhkar: null, adhkarTotal: { morning: 0, evening: 0 }, games: {}, house: [], decor: {}, decorSeen: [], met: [], gift: '', shelf: '' };

// ملف لكل طفل: قائمة الأطفال في KIDS، وحالة كل طفل في مفتاح خاص (الطفل الأول يبقى على KEY القديم).
const KIDS = 'hikaya-siraj:kids';
export const KID_COLORS = ['#ffd77a', '#5fd6c8', '#ff9fb8', '#b9a2ff', '#7ec8ff', '#9fe07a', '#ffb35c'];
export const KID_SIGNS = ['star', 'moon', 'drop', 'leaf', 'flower', 'heart'];
export const kidKey = id => (id === 'k1' ? KEY : `${KEY}:${id}`);
// معرّف عشوائي ثابت (للأسرة ولكل طفل): يجهّز ربط الأجهزة لاحقًا برمز الأسرة دون تغيير البنية. لا يحوي أي معلومة شخصية.
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const PICKED = 'hikaya-siraj:picked';

function readKids() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem(KIDS) || 'null'); } catch { /* تخزين غير متاح */ }
  if (!k || !Array.isArray(k.list) || !k.list.length) {
    let name = '';
    try { name = JSON.parse(localStorage.getItem(KEY) || '{}').name || ''; } catch { /* */ }
    k = { list: [{ id: 'k1', name, color: KID_COLORS[0], sign: 'star' }], cur: 'k1' };
  }
  // بنية جاهزة للمزامنة: family.id للأسرة، وuid لكل طفل (يبقى ثابتًا لو انتقل الملف إلى جهاز آخر).
  k.v = 2; k.family = k.family || { id: uid(), code: '' };
  k.list.forEach(x => { x.uid = x.uid || uid(); x.added = x.added || Date.now(); });
  try { localStorage.setItem(KIDS, JSON.stringify(k)); } catch { /* */ }
  return k;
}

/** حالة طفل محفوظة (للوحة الأهل وصفحة الأطفال). */
export function readKid(id) {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(kidKey(id)) || '{}') }; }
  catch { return { ...defaults }; }
}

export const kids = {
  data: readKids(),
  get list() { return this.data.list; },
  get current() { return this.data.list.find(k => k.id === this.data.cur) || this.data.list[0]; },
  save() { try { localStorage.setItem(KIDS, JSON.stringify(this.data)); } catch { /* */ } },
  update(id, patch) {
    const k = this.data.list.find(x => x.id === id);
    if (k) { Object.assign(k, patch); this.save(); }
    if (id === this.current.id && 'name' in patch && store.state.name !== patch.name) store.set({ name: patch.name });
  },
  /** يبدّل الطفل ويعيد تحميل الموقع على الرئيسية. */
  use(id) { this.data.cur = id; this.save(); this.picked(); location.hash = '#/'; location.reload(); },
  /** هل اختار الطفل نفسه في هذه الجلسة؟ (شاشة «من أنت؟» تظهر مرة عند فتح التطبيق). */
  get needPick() { try { return this.list.length > 1 && !sessionStorage.getItem(PICKED); } catch { return false; } },
  picked() { try { sessionStorage.setItem(PICKED, '1'); } catch { /* */ } },
  add({ name, color, sign }) {
    const id = 'k' + Date.now().toString(36);
    this.data.list.push({ id, uid: uid(), added: Date.now(), name, color, sign });
    try { localStorage.setItem(kidKey(id), JSON.stringify({ name, sound: store.state.sound })); } catch { /* */ }
    this.use(id);
  },
  remove(id) {
    if (this.data.list.length < 2) return;
    this.data.list = this.data.list.filter(k => k.id !== id);
    try { localStorage.removeItem(kidKey(id)); } catch { /* */ }
    this.use(this.data.list[0].id);
  }
};

export const store = {
  state: readKid(kids.current.id),
  set(patch) {
    Object.assign(this.state, patch, { updated: Date.now() });
    try { localStorage.setItem(kidKey(kids.current.id), JSON.stringify(this.state)); } catch { /* تخزين غير متاح */ }
    if ('name' in patch && kids.current.name !== patch.name) { kids.current.name = patch.name; kids.save(); }
    return this.state;
  }
};

const cache = new Map();
/** يحمّل ملف JSON من مجلد content مرة واحدة. */
export function content(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`content/${name}.json`).then(r => {
      if (!r.ok) throw new Error(`content/${name}.json: ${r.status}`);
      return r.json();
    }));
  }
  return cache.get(name);
}

export const pick = list => list[Math.floor(Math.random() * list.length)];

/** يستبدل {name} وغيرها في نصوص المحتوى. */
export const fill = (text, vars = {}) =>
  text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

/** صباح من 4 فجرًا حتى 4 عصرًا، وما عداه مساء. */
export function dayPart(date = new Date()) {
  const h = date.getHours();
  return h >= 4 && h < 16 ? 'morning' : 'evening';
}

/** مفتاح اليوم بالتوقيت المحلي: 2026-01-31 */
export function dayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** يسجّل زيارة اليوم (لحديقة الأيام). الغياب لا يُنقص شيئًا. */
export function touchDay() {
  const k = dayKey();
  if (!store.state.days.includes(k)) store.set({ days: [...store.state.days, k] });
}

/** أرقام عربية مشرقية. */
export const num = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

/** نص بخط الواجهة: Tajawal بلا سكون المصحف (U+06E1) ولا همزة الوصل، فيظهران مربعًا فارغًا. */
export const uiText = s => s.replace(/\u06e1/g, '\u0652').replace(/\u0671/g, '\u0627');
/** اسم السورة وحده بخط الواجهة. */
export const suraName = name => uiText(name.replace(/^سُورَةُ\s*/, ''));

/** العدد مع معدوده: forms = [مفرد، مثنى، جمع (٣–١٠)، تمييز (١١–٩٩)، وما عداها] وفيها {n}. */
export function counted(n, [one, two, few, many, other]) {
  const r = n % 100;
  return fill(n === 1 ? one : n === 2 ? two : r >= 3 && r <= 10 ? few : r >= 11 ? many : other, { n: num(n) });
}

export const wait = ms => new Promise(r => setTimeout(r, ms));

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** ينشئ عنصرًا من نص HTML ثابت (لا يُستخدم مع مدخلات الطفل). */
export function html(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}
