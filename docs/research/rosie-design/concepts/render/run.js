const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const out = process.argv[2]; const only = process.argv[3];
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
  await p.setContent('<html><body style="font-family:Inter"><span style="font-family:Inter">x</span><span style="font-family:JetBrains Mono">x</span></body></html>');
  await p.addScriptTag({ path: path.join(__dirname, 'engine.js') });
  await p.addScriptTag({ path: path.join(__dirname, 'scenes.js') });
  await p.evaluate(() => document.fonts.ready);
  const names = await p.evaluate(() => Object.keys(SCENES));
  for (const n of names) {
    if (only && !n.includes(only)) continue;
    const t = Date.now();
    const data = await p.evaluate(n => SCENES[n]().toDataURL('image/png'), n);
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(data.split(',')[1], 'base64'));
    console.log(n, Date.now() - t, 'ms');
  }
  await b.close();
})();
