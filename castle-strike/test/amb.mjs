import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(1, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P; const a=G.lv.ambush; const sb=G.lv.decor.filter(d=>d.type==='sandbag').length;
  for (const e of G.enemies.list) e.state='idle';
  const n0=G.enemies.list.length; P.x=(a.x+a.w/2)*3; P.z=(a.z+a.h/2)*3; if (G.world.collides(P.x,P.z,0.4)) P.x+=3; g.step(0.05);
  for(let i=0;i<10;i++) g.step(0.05); return { ambush:a, sandbags:sb, spawned:G.enemies.list.length-n0, done:G.ambushDone, banner:document.getElementById('banner').textContent }; })));
await p.evaluate(() => { for(let i=0;i<10;i++) __g.step(0.05); });
await p.screenshot({ path: '/tmp/amb.png' });
// sandbag look
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const d=G.lv.decor.find(d=>d.type==='sandbag'); if(!d) return null; const x=(d.gx+.5)*3,z=(d.gz+.5)*3;
  for (const e of G.enemies.list) if(!e.dead) G.enemies.hurt(e,1e5,false);
  for (let a=0;a<16;a++){ const px=x+Math.cos(a*0.39)*4, pz=z+Math.sin(a*0.39)*4; if(!W.collides(px,pz,0.4)){P.x=px;P.z=pz;break;} } P.yaw=Math.atan2(x-P.x,-(z-P.z)); P.pitch=-0.25; document.getElementById('banner').classList.remove('on'); for(let i=0;i<20;i++) g.step(0.05); return [d.gx,d.gz]; })));
await p.screenshot({ path: '/tmp/sand.png' });
// summary stars
await p.evaluate(() => { __g.finishLevel ? __g.finishLevel() : null; });
await b.close();
