import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
for (const [L,name] of JSON.parse(process.env.BB)) {
await p.evaluate((L) => { __g.G.manual = true; __g.newGame(L, 0); }, L);
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(name, JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const e=G.enemies.list.find(e=>e.mini); if(!e) return 'none';
  for (const o of G.enemies.list) if (o!==e) { o.state='idle'; }
  let done=false; for (const dd of [6,5,4]) { for (let a=0;a<24&&!done;a++){ const px=e.x+Math.cos(a*0.26)*dd, pz=e.z+Math.sin(a*0.26)*dd; if(!W.collides(px,pz,0.4)&&W.los(px,pz,e.x,e.z)){P.x=px;P.z=pz;done=true;} } if(done) break; }
  P.yaw=Math.atan2(e.x-P.x,-(e.z-P.z)); P.pitch=0.02; e.face=Math.atan2(P.x-e.x,P.z-e.z); e.state='idle'; document.getElementById('gun2d').style.display='none'; for(let i=0;i<6;i++) g.step(0.05); window.__b=e;
  return { type:e.type, hp:e.hp, name:e.bossName }; })));
await p.evaluate(() => { const b=document.getElementById('boss'); b.style.transition='none'; });
await p.screenshot({ path: `/tmp/bb_${name}.png` });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,e=window.__b; G.enemies.wake(e,0.05); let dmg=0;
  for (let i=0;i<160;i++){ const h=P.hp; g.step(0.05); dmg+=Math.max(0,h-P.hp); P.hp=100; }
  const hp0=e.hp; G.enemies.hurt(e,100,false); const front=hp0-e.hp; e.face+=Math.PI; const hp1=e.hp; G.enemies.hurt(e,100,false); const back=hp1-e.hp;
  return { dmgTaken15s:dmg, hp:e.hp, summoned:G.enemies.list.filter(o=>o.summoned).length, front, back, x:e.x.toFixed(1) }; })));
}
await b.close();
