import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(4, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
for (let i=0;i<5;i++){ await p.waitForTimeout(800); console.log(await p.evaluate(() => { const b=document.getElementById('banner'); return [b.className, b.textContent.slice(0,20), __g.G.mode]; })); }
await p.evaluate(() => { document.getElementById('banner').style.transition='none'; __g.step(0.05); }); await p.screenshot({ path: '/tmp/bossbanner.png' });
await b.close();
