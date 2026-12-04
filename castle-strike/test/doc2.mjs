import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.G.noRender = true; __g.newGame(11, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const e=G.enemies.list.find(e=>e.mini);
  for (const o of G.enemies.list) if (o!==e) o.state='idle';
  let done=false; for (let a=0;a<24&&!done;a++){ const px=e.x+Math.cos(a*0.26)*6, pz=e.z+Math.sin(a*0.26)*6; if(!W.collides(px,pz,0.4)&&W.los(px,pz,e.x,e.z)){P.x=px;P.z=pz;done=true;} }
  let gc=0; const og=G.enemies.ctx.gas; G.enemies.ctx.gas=(x,z)=>{gc++; og(x,z);}; G.enemies.wake(e,0.05); let tps=0, lx=e.x, lz=e.z;
  for (let i=0;i<400;i++){ P.hp=100; g.step(0.05); if (Math.hypot(e.x-lx,e.z-lz)>2.5) tps++; lx=e.x; lz=e.z; }
  return { tps, gasThrown: gc, st:e.state }; })));
await b.close();
