import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(4, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const e=G.enemies.list.find(e=>e.mini); if(!e) return 'nomini';
  for (const o of G.enemies.list) if (o!==e) o.state='idle';
  let done=false; for (const dd of [6,5,4]) { for (let a=0;a<24&&!done;a++){ const px=e.x+Math.cos(a*0.26)*dd, pz=e.z+Math.sin(a*0.26)*dd; if(!W.collides(px,pz,0.4)&&W.los(px,pz,e.x,e.z)){P.x=px;P.z=pz;done=true;} } if(done) break; }
  P.yaw=Math.atan2(e.x-P.x,-(e.z-P.z)); P.pitch=-0.05; G.enemies.wake(e,0.1); for(let i=0;i<8;i++){ P.hp=100; g.step(0.05);} window.__m=e; G.enemies.hurt(e, e.hp*0.2, false); e.state='chase';
  return { name:e.bossName, type:e.type, hp:e.hp, blk:document.getElementById('boss').className, nm:document.querySelector('#boss .nm').textContent }; })));
await p.evaluate(() => { const b=document.getElementById('boss'); b.style.transition='none'; b.style.opacity=1; b.querySelector('.bar div').style.width='80%'; }); await p.waitForTimeout(300); console.log(await p.evaluate(() => { const b=document.getElementById('boss'); const cs=getComputedStyle(b); const r=b.getBoundingClientRect(); const f=b.querySelector('.bar div'); return [cs.opacity, b.className, r.left, r.width, f.style.width, getComputedStyle(b.parentElement).opacity, b.parentElement.id]; })); await p.screenshot({ path: '/tmp/mb1.png' });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,e=window.__m; G.enemies.hurt(e, e.hp*0.6, false); for(let i=0;i<5;i++){ g.P.hp=100; g.step(0.05);} const n=G.enemies.list.filter(o=>o.summoned&&!o.dead).length; G.enemies.hurt(e, 1e5, false); for(let i=0;i<5;i++) g.step(0.05); return { summoned:n, dead:e.dead }; })));
await b.close();
