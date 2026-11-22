import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(+(window.LVX||5), 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const types=['guard','officer','heavy','dog']; let px=P.x,pz=P.z;
  const fx=Math.sin(P.yaw), fz=-Math.cos(P.yaw); let k=0; const out=[];
  for (const t of types){ const e=G.enemies.list.find(e=>e.type===t&&!e.dead); if(!e) continue; for(let d=3;d<8;d+=0.5){ const x=px+fx*(3+k*1.3)+(-fz)*(k%2?1.2:-1.2), z=pz+fz*(3+k*1.3)+fx*(k%2?1.2:-1.2); if(!W.collides(x,z,0.3)){ e.x=x;e.z=z; break;} } G.enemies.hurt(e,1e5,false); out.push(t); k++; }
  for (const it of G.items) if (it.obj) it.obj.visible=false;
  P.pitch=-0.15; for(let i=0;i<30;i++) g.step(0.05); return out.join(','); }));
await p.screenshot({ path: '/tmp/c1.png' });
await b.close();
