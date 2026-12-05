import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(2, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const e=G.enemies.list.find(e=>e.type==='guard'&&!e.mini);
  for (const o of G.enemies.list) o.state='idle';
  let ok=false; for (let a=0;a<24&&!ok;a++){ const px=e.x+Math.cos(a*0.26)*7, pz=e.z+Math.sin(a*0.26)*7; if(!W.collides(px,pz,0.4)&&W.los(px,pz,e.x,e.z)){P.x=px;P.z=pz;ok=true;} }
  P.yaw=Math.atan2(e.x-P.x,-(e.z-P.z)); P.pitch=0.05; window.__e=e; const hp0=e.hp; const n0=P.nades;
  G.nadeCharge=0.45; g.throwNade ? g.throwNade() : null; return { ok, hp0, n0, n1:P.nades, live:G.nades.list.length }; })));
await p.evaluate(() => { for(let i=0;i<20;i++) __g.step(0.05); });
await p.screenshot({ path: '/tmp/n1.png' });
console.log(JSON.stringify(await p.evaluate(() => { for(let i=0;i<40;i++) __g.step(0.05); return { hp:window.__e.hp, dead:window.__e.dead, live:__g.G.nades.list.length, hud:document.getElementById('nades').textContent }; })));
await p.screenshot({ path: '/tmp/n2.png' });
await b.close();
