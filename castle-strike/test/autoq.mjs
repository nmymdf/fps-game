import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { localStorage.clear(); __g.newGame(3, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
for (let i=0;i<6;i++){ await p.waitForTimeout(4000); console.log(await p.evaluate(() => [JSON.parse(localStorage.getItem(Object.keys(localStorage)[0])||'{}').settings?.quality, document.getElementById('toasts')?.innerText.slice(0,60)])); }
await b.close();
