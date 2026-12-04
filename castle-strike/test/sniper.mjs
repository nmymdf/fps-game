import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(8, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,P=g.P; g.switchWeapon('sniper'); for(let i=0;i<10;i++) g.step(0.05); const r={}; for (const e of g.G.enemies.list) r[e.role]=(r[e.role]||0)+1; return { cur:P.cur, ammo:P.ammo, mag:P.mag.sniper, roles:r }; })));
await p.screenshot({ path: '/tmp/s1.png' });
// look at an enemy far away and scope
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; let best=null;
  for (const e of G.enemies.list) { const d=Math.hypot(e.x-P.x,e.z-P.z); if (d>12&&d<35&&W.los(P.x,P.z,e.x,e.z)) { best=e; break; } }
  if (!best) { const e=G.enemies.list.find(e=>e.type==='guard'); for (const dd of [14,12,10,8]) for (let a=0;a<16;a++){ const px=e.x+Math.cos(a*0.39)*dd, pz=e.z+Math.sin(a*0.39)*dd; if(!W.collides(px,pz,0.4)&&W.los(px,pz,e.x,e.z)){P.x=px;P.z=pz;best=e;break;} if(best)break; } }
  for (const e of G.enemies.list) e.state='idle';
  P.yaw=Math.atan2(best.x-P.x,-(best.z-P.z)); P.pitch=-0.02; window.__e=best; const ev=new MouseEvent('x'); return { d:Math.hypot(best.x-P.x,best.z-P.z).toFixed(1), hp:best.hp }; })));
await p.evaluate(() => { __g.P.scoped=false; document.body.classList.add('scoped'); document.getElementById('scope').classList.add('on'); __g.P.scoped=true; for(let i=0;i<25;i++) __g.step(0.05); });
await p.screenshot({ path: '/tmp/s2.png' });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,P=g.P; P.cd=0; g.fire(); for(let i=0;i<5;i++) g.step(0.05); return { hp:window.__e.hp, dead:window.__e.dead, mag:P.mag.sniper, fov:g.camera.fov.toFixed(1) }; })));
await b.close();
