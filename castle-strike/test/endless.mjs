import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/title.png' });
console.log(await p.evaluate(() => document.getElementById('m-title').innerText.replace(/\n/g,' | ')));
await p.evaluate(() => { __g.G.manual = true; __g.startEndless(); });
await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => ({ e:__g.G.endless.depth, lv:__g.G.levelIndex, name:__g.G.lv.cfg.name, n:__g.G.lv.enemyCount, lab:document.getElementById('lvname').textContent }))));
for (let k=0;k<4;k++) {
  await p.evaluate(() => { __g.G.mode='loading'; __g.endlessNext(); });
  await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
  console.log(JSON.stringify(await p.evaluate(() => ({ e:__g.G.endless.depth, lv:__g.G.levelIndex, name:__g.G.lv.cfg.name, n:__g.G.lv.enemyCount, lab:document.getElementById('lvname').textContent }))));
}
await b.close();
