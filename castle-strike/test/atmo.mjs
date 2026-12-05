import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
const file = process.env.F || 'index.html';
await p.goto('file:///home/claude/castle-strike/dist/' + file); await p.waitForTimeout(2000);
for (const L of JSON.parse(process.env.LS)) {
await p.evaluate((L) => { __g.G.manual = true; __g.newGame(L, 0); }, L);
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; for (const e of G.enemies.list) e.state='idle';
  // 找一個能看遠的方向
  let best=0, by=0; for (let a=0;a<32;a++){ const yaw=a*Math.PI/16, d=W.rayDist(P.x,P.z,Math.sin(yaw),-Math.cos(yaw),40,false); if(d>best){best=d;by=yaw;} } P.yaw=by; P.pitch=0.08;
  document.getElementById('gun2d').style.visibility='hidden'; for(let i=0;i<30;i++) g.step(0.05);});
await p.screenshot({ path: `/tmp/atmo_${file.replace('.html','')}_${L}.png` });
}
await b.close();
