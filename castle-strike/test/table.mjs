import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
for (const f of ['castle-strike-v2.7.html','index.html']) {
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto('file:///home/claude/castle-strike/dist/' + f); await p.waitForTimeout(2000);
await p.evaluate(() => { __g.G.manual = true; __g.newGame(1, 0); });
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(f, JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,W=G.world; const tb=G.lv.decor.find(d=>d.type==='table'); if(!tb) return 'notable';
  const tx=(tb.gx+.5)*3, tz=(tb.gz+.5)*3; const e=G.enemies.list.find(e=>e.type==='guard'); let res=null;
  for (const [ax,az] of [[1,0],[-1,0],[0,1],[0,-1]]) { const ex=tx+ax*1.35, ez=tz+az*1.35, px=tx-ax*3, pz=tz-az*3; if(W.collides(ex,ez,0.3)||W.collides(px,pz,0.4)) continue;
    e.x=ex;e.z=ez;e.state='idle'; P.x=px;P.z=pz;P.yaw=Math.atan2(ex-px,-(ez-pz));P.pitch=0; g.step(0.02); const hp0=e.hp; P.cur='rifle';P.weapons.rifle=true;P.mag.rifle=10; P.cd=0; g.fire(); g.step(0.02); res={hp0,hp1:e.hp,dead:e.dead}; break; }
  return res; })));
await p.close(); }
await b.close();
