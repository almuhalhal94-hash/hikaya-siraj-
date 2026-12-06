// يصوّر غلافَي الحلقة (يوتيوب 1920×1080 وريل 1080×1920) من tools/episode/cover.html — يحتاج python3 -m http.server 8765 من جذر المستودع
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [w, h, f] of [[1920, 1080, 'yt'], [1080, 1920, 'reel']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => console.log('ERR', e.message));
    const hook = encodeURIComponent('لماذا سُمّي <strong>«الصدّيق»</strong>؟');
    await p.goto(`http://localhost:8765/tools/episode/cover.html?id=abubakr-almasjid&n=1&series=sahaba&w=${w}&h=${h}&scene=3&state=${encodeURIComponent(JSON.stringify({ glow: 'full', time: 'dawn' }))}&hook=${hook}`);
    await p.waitForFunction(() => window.__ready, null, { timeout: 30000 });
    await p.screenshot({ path: `/tmp/ep/cover_${f}.png` });
  }
  await b.close();
})();
