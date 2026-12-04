import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--no-sandbox','--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file:///home/claude/castle-strike/dist/index.html'); await p.waitForTimeout(2000);
await p.evaluate((L) => { __g.G.manual = true; __g.G.noRender = true; __g.newGame(L, 0); }, +(process.env.LV||1));
await p.waitForFunction(() => __g.G.mode === 'playing', null, { timeout: 120000 });
console.log(JSON.stringify(await p.evaluate(() => { const g=__g,G=g.G,P=g.P,E=G.enemies;
  const start = E.list.map(e=>[e.x,e.z]); let moved=0; const e0=E.list.find(e=>e.role==='hold');
  P.x=e0.x+4; P.z=e0.z; if (G.world.collides(P.x,P.z,0.4)) { P.x=e0.x; P.z=e0.z+4; }
  G.enemies.noise(P.x,P.z,30);
  for (let i=0;i<500;i++){ P.hp=100; g.step(0.05); }
  const out={ hold:{n:0,out:0,awake:0}, patrol:{n:0,moved:0}, mobile:{n:0,awake:0} };
  E.list.forEach((e,i)=>{ const r=out[e.role]; if(!r) return; r.n++; if(e.role==='hold'){ const h=e.home; if(h && (e.x<h[0]-0.01||e.x>h[2]+0.01||e.z<h[1]-0.01||e.z>h[3]+0.01)) r.out++; if(e.state!=='idle') r.awake++; }
    if(e.role==='patrol' && Math.hypot(e.x-start[i][0],e.z-start[i][1])>2) r.moved++; if(e.role==='mobile'&&e.state!=='idle') r.awake++; });
  return out; })));
await b.close();
