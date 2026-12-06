// يصوّر حلقة التلفزيون (tools/episode/episode.html) إطارًا إطارًا بوقت افتراضي ثابت، ثم يركّب الصوت ويصدّر MP4.
// الاستعمال (والخادم يعمل من جذر المستودع: python3 -m http.server 8765):
//   node tools/episode_render.js <story-id> <رقم الحلقة> <out.mp4> [--fps 30] [--until ثوانٍ] [--shots]
// --shots يحفظ لقطة كل ثانيتين في مجلد بجانب الملف بدل الفيديو (للمراجعة السريعة).
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const args = process.argv.slice(2);
const [id, n, out] = args;
const opt = k => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : null; };
const FPS = +(opt('--fps') || 30), UNTIL = opt('--until') ? +opt('--until') * 1000 : Infinity, SHOTS = args.includes('--shots');
const SFX = process.env.SFX_LIB; // مجلد مكتبة talal-sound (library)
const EVERY = +(opt('--every') || 2); // ثوانٍ بين لقطات --shots

// ساعة افتراضية: performance.now وDate وsetTimeout وrequestAnimationFrame، وتُثبَّت حركات CSS وSMIL على الوقت نفسه.
const CLOCK = () => {
  let vt = 0; const real = { st: setTimeout.bind(window), now: performance.now.bind(performance) };
  const D0 = Date.now(); let timers = [], seq = 0, rafs = [];
  performance.now = () => vt; Date.now = () => D0 + vt;
  window.setTimeout = (f, ms = 0, ...a) => { const id = ++seq; timers.push({ id, at: vt + Math.max(0, +ms || 0), f: () => f(...a) }); return id; };
  window.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
  window.setInterval = (f, ms) => { const id = ++seq; const tick = () => { f(); timers.push({ id, at: vt + ms, f: tick }); }; timers.push({ id, at: vt + ms, f: tick }); return id; };
  window.clearInterval = window.clearTimeout;
  window.requestAnimationFrame = f => { rafs.push(f); return rafs.length; };
  window.cancelAnimationFrame = () => {};
  const flush = () => new Promise(r => real.st(r, 0));
  window.__advance = async dt => {
    const end = vt + dt;
    for (;;) {
      timers.sort((a, b) => a.at - b.at || a.id - b.id);
      const t = timers[0];
      if (!t || t.at > end) break;
      timers.shift(); vt = Math.max(vt, t.at); t.f(); await flush();
    }
    vt = end;
    const fr = rafs; rafs = []; fr.forEach(f => f(vt)); await flush();
    for (const a of document.getAnimations()) {
      if (a.__v0 == null) { a.__v0 = vt; a.pause(); }
      try { a.currentTime = (vt - a.__v0) * (a.playbackRate || 1); } catch { /* */ }
    }
    document.querySelectorAll('svg').forEach(s => {
      if (!s.querySelector('animate, animateMotion, animateTransform, set')) return;
      if (s.__v0 == null) { s.__v0 = vt; s.pauseAnimations(); }
      s.setCurrentTime((vt - s.__v0) / 1000);
    });
  };
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await ctx.addInitScript(CLOCK);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(`http://localhost:8765/tools/episode/episode.html?id=${id}&n=${n}${opt('--series') ? '&series=' + opt('--series') : ''}`);
  // الانتظار من جهة node: الصفحة ساعتها موقوفة فلا يصلح waitForFunction
  for (let i = 0; i < 200 && !(await p.evaluate(() => window.__ready || !!window.__error)); i++) await new Promise(r => setTimeout(r, 300));
  if (await p.evaluate(() => window.__error)) throw new Error(await p.evaluate(() => window.__error));
  await p.evaluate(() => document.fonts.ready.then(() => 1));
  await p.evaluate(() => window.__go());

  const dir = SHOTS ? out.replace(/\.mp4$/, '') : null;
  if (dir) fs.mkdirSync(dir, { recursive: true });
  const tmp = out.replace(/\.mp4$/, '.video.mp4');
  const ff = SHOTS ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  const cdp = await ctx.newCDPSession(p);
  const dt = 1000 / FPS; let f = 0;
  const t0 = Date.now();
  for (;;) {
    await p.evaluate(d => window.__advance(d), dt); f++;
    const ms = f * dt;
    if (SHOTS) {
      if (f % Math.round(FPS * EVERY) === 0) await p.screenshot({ path: path.join(dir, String(Math.round(ms / 100)).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 80 });
    } else {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    }
    if (f % (FPS * 10) === 0) process.stdout.write(`\r${Math.round(ms / 1000)}ث (${Math.round((Date.now() - t0) / 1000)}ث فعلية)   `);
    if (await p.evaluate(() => window.__done || !!window.__error) || ms >= UNTIL) break;
  }
  const info = await p.evaluate(() => ({ audio: window.__audio, amb: window.__amb, bed: window.__bed, duck: window.__duck, dur: window.__dur, err: window.__error }));
  await b.close();
  if (info.err) throw new Error(info.err);
  const dur = info.dur || f * dt;
  console.log('\nالمدة', (dur / 1000).toFixed(1), 'ث', errs.length ? 'أخطاء: ' + errs.join(' | ') : 'بلا أخطاء');
  fs.writeFileSync(out.replace(/\.mp4$/, '.timeline.json'), JSON.stringify({ ...info, dur }, null, 1));
  if (SHOTS) return;
  ff.stdin.end(); await new Promise(r => ff.on('close', r));

  // ——— الصوت: الراوي والتلاوة كما هي، والمؤثرات خفيفة تحته، وهواء ليل هادئ في الخلفية. لا موسيقى ولا إيقاع. ———
  const inputs = [], filters = [];
  info.audio.forEach((a, i) => {
    const file = a.sfx ? path.join(SFX, a.src) : path.join(__dirname, '..', a.src);
    // مقطع من ملف أطول (الأنشودة): from وlen بالثواني، مع خفوت في آخره
    if (a.from != null) inputs.push('-ss', String(a.from), '-t', String(a.len));
    inputs.push('-i', file);
    const fade = a.fade ? `,afade=t=out:st=${(a.len - a.fade).toFixed(2)}:d=${a.fade}` : '';
    filters.push(`[${i + 1}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,volume=${a.gain}${fade},adelay=${a.at}|${a.at}[a${i}]`);
  });
  let k = info.audio.length;
  info.amb.forEach(m => {
    const len = ((m.to ?? dur) - m.from) / 1000;
    // هواء ليل: ضجيج بنّي مُرشَّح بتموّج بطيء، منخفض جدًّا تحت الكلام
    filters.push(`anoisesrc=color=brown:amplitude=0.6:duration=${len.toFixed(2)}:sample_rate=48000,lowpass=f=520,highpass=f=70,`
      + `volume='0.05+0.03*sin(2*PI*t/9)':eval=frame,afade=t=in:d=3,afade=t=out:st=${Math.max(0, len - 3).toFixed(2)}:d=3,`
      + `pan=stereo|c0=c0|c1=c0,adelay=${m.from}|${m.from}[a${k}]`);
    k++;
  });
  // أنشودة الخلفية (--bed ملف): تتكرر طوال الحلقة، مستواها يتبع __bed بانتقال ٠٫٨ ث،
  // وتسكت تمامًا قبل كل تلاوة بنصف ثانية حتى تنتهي، ثم تعود بعدها تدريجيًّا (طلب أ. طلال)
  const BED = opt('--bed');
  if (BED && info.bed?.length) {
    const S = ms => (ms / 1000).toFixed(2);
    let prev = 0, expr = '0';
    info.bed.forEach(({ at, gain }, i) => { expr = i ? `if(lt(t,${S(at)}),${expr},${prev}+(${gain - prev})*min(1,(t-${S(at)})/0.8))` : `if(lt(t,${S(at)}),0,${gain})`; prev = gain; });
    const duck = (info.duck || []).map(([a, b]) => `(1-clip((t-${S(a - 800)})/0.3,0,1)*clip((${S(b + 1300)}-t)/1.0,0,1))`);
    const dexpr = duck.length ? duck.join('*') : '1';
    inputs.push('-stream_loop', '-1', '-i', BED);
    filters.push(`[${info.audio.length + 1}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,atrim=0:${S(dur)},volume='(${expr})*(${dexpr})':eval=frame,afade=t=out:st=${S(dur - 1800)}:d=1.8[a${k}]`);
    k++;
  }
  const mix = `${filters.join(';')};${Array.from({ length: k }, (_, i) => `[a${i}]`).join('')}amix=inputs=${k}:normalize=0:duration=longest,`
    + `apad=whole_dur=${(dur / 1000).toFixed(2)},atrim=0:${(dur / 1000).toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11[aout]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest', out], { stdio: 'inherit' });
  fs.unlinkSync(tmp);
  console.log('تم:', out);
})().catch(e => { console.error(e); process.exit(1); });
