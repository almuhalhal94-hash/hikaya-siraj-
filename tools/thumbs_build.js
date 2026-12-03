// يصوّر غلاف كل حكاية من مشهدها (catalog.json) صورةً ثابتة في assets/thumbs/<id>.jpg
// لأن رسم عشرات المشاهد الحية في المكتبة يُثقل الجوال. الاستعمال من جذر المستودع: node tools/thumbs_build.js [id...]
// يحتاج Playwright. أعد تشغيله بعد كل حكاية جديدة (add_story.py يشغّل catalog_build.py فقط).
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const root = process.cwd(), only = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(root, p), (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }).listen(0, async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 640, height: 340 }, deviceScaleFactor: 1 });
  await pg.goto(`http://localhost:${srv.address().port}/tools/thumb.html`);
  const { stories } = JSON.parse(fs.readFileSync('content/catalog.json', 'utf8'));
  let n = 0;
  for (const s of stories) {
    if (only.length && !only.includes(s.id)) continue;
    await pg.evaluate(spec => window.paint(spec), s.thumb);
    await pg.waitForTimeout(250);
    await pg.locator('#box').screenshot({ path: `assets/thumbs/${s.id}.jpg`, type: 'jpeg', quality: 72 }); n++;
  }
  console.log(n, 'غلاف'); await b.close(); srv.close();
});
