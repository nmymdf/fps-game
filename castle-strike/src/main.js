import * as THREE from 'three';
import { createEngine } from './engine.js';
import { generateLevel, LEVELS, DEFENSE_WAVES } from './levelgen.js';
import { World } from './world.js';
import { Enemies, TYPES } from './enemies.js';
import { ViewModel, WEAPONS, WEAPON_ORDER, AMMO_CAP, AMMO_NAME } from './weapons.js';
import { buildItem, TREASURE_SCORE, TREASURE_NAME, ITEM_NAME } from './items.js';
import { AudioEngine, TRACKS } from './audio.js';
import { mountUI, GUNCFG, FACES } from './ui.js';
import { CELL, EYE, WALL_H, THEMES, VERSION } from './const.js';
import { flames } from './decor.js';
import { sprites, getSet, setTexSize } from './textures.js';
import { loadPhotos, spriteTex } from './photo.js';
import { Traps } from './traps.js';
import { Breakables } from './breakables.js';
import { Grenades } from './grenades.js';

// ======================= 基本設定 =======================
const SAVE = 'castleStrike.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(SAVE, JSON.stringify({ ...load(), ...o })); } catch { /* 無法存檔也沒關係 */ } };
const settings = Object.assign({ music: 70, musicOn: false, sfx: 90, sens: 100, quality: 'high', diff: 'easy' }, load().settings || {});

setTexSize(settings.quality === 'high' ? 1024 : 512);
const ui = mountUI(); const $ = ui.$;
const canvas = document.getElementById('c');
const eng = createEngine(canvas, settings.quality);
const { scene, camera } = eng;
const MUSIC_FOR = [0, 1, 2, 3, 3, 4, 5, 2, 3, 4, 1, 4, 5]; // 每一關配哪一段音樂
const audio = new AudioEngine();
function applyVol() { audio.setVolumes(settings.musicOn ? settings.music / 100 * 1.1 : 0, settings.sfx / 100); }
applyVol();
// 音樂開關：畫面左上角按鈕＋M 鍵
const mb = document.createElement('div'); mb.id = 'musicbtn';
mb.style.cssText = 'position:fixed;left:1.5vh;top:1.5vh;z-index:99;padding:.5vh 1.6vh;font:700 clamp(18px,3vh,30px) sans-serif;color:#ffe9a8;background:rgba(20,14,10,.78);border:2px solid #e0b040;border-radius:10px;cursor:pointer;user-select:none';
function paintMusic() { mb.textContent = '♪ 音樂：' + (settings.musicOn ? '開' : '關') + '（M）'; mb.style.opacity = settings.musicOn ? 1 : .8; }
function toggleMusic() { settings.musicOn = !settings.musicOn; applyVol(); save({ settings }); paintMusic(); }
mb.addEventListener('click', (e) => { e.stopPropagation(); toggleMusic(); });
mb.addEventListener('mousedown', (e) => e.stopPropagation());
paintMusic(); document.body.appendChild(mb);
const vm = new ViewModel(eng.vmScene);
const fxSprites = sprites();

// ======================= 狀態 =======================
const G = {
  mode: 'title', levelIndex: 0, lv: null, world: null, enemies: null, items: [], time: 0, levelTime: 0,
  P: null, snapshot: null, kills: 0, treasure: 0, secrets: 0, mapSeen: null, bossDead: false, winT: 0, deadT: 0, locked: false,
};
const keys = new Set(); let mouseDown = false;
const P = G.P = { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, hp: 100, armor: 0, alive: true, moving: false, firing: false,
  weapons: { knife: true, pistol: true }, mag: { pistol: 12, smg: 0, shotgun: 0, rifle: 0, sniper: 0 }, ammo: { bullets: 48, shells: 0, rounds: 0, snipe: 0 }, cur: 'pistol', cd: 0, reload: 0, reloadShell: 0,
  keys: { gold: false, silver: false }, score: 0, bob: 0, stepT: 0, shake: 0, hurtT: 0, hurtFlash: 0, flash: 0, mood: 'normal', moodT: 0, look: 0, lookT: 0, meleeT: 0 };

// ======================= 粒子 =======================
const fxPool = [];
for (let i = 0; i < 90; i++) {
  const m = new THREE.SpriteMaterial({ map: fxSprites.spark, transparent: true, depthWrite: false, fog: true });
  const s = new THREE.Sprite(m); s.visible = false; scene.add(s); fxPool.push({ s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, g: 0, grow: 0, size: 0.1, a: 1 });
}
let fxI = 0;
function spawnFx(x, y, z, kind, n = 1) {
  for (let k = 0; k < n; k++) {
    const f = fxPool[fxI++ % fxPool.length], m = f.s.material;
    f.s.visible = true; f.s.position.set(x, y, z); f.life = 0;
    if (kind === 'spark') { m.map = fxSprites.spark; m.blending = THREE.AdditiveBlending; m.color.set(0xffd890); f.max = 0.25 + Math.random() * 0.2; f.vx = (Math.random() - 0.5) * 3; f.vy = Math.random() * 2.2; f.vz = (Math.random() - 0.5) * 3; f.g = 8; f.size = 0.1 + Math.random() * 0.1; f.grow = -0.1; f.a = 1; }
    else if (kind === 'smoke') { m.map = fxSprites.glow; m.blending = THREE.NormalBlending; m.color.set(0x9a9288); f.max = 0.7 + Math.random() * 0.4; f.vx = (Math.random() - 0.5) * 0.4; f.vy = 0.3 + Math.random() * 0.3; f.vz = (Math.random() - 0.5) * 0.4; f.g = 0; f.size = 0.2; f.grow = 0.9; f.a = 0.35; }
    else if (kind === 'blood') { m.map = fxSprites.glow; m.blending = THREE.NormalBlending; m.color.set(0xb01818); f.max = 0.5 + Math.random() * 0.3; f.vx = (Math.random() - 0.5) * 2.6; f.vy = Math.random() * 2; f.vz = (Math.random() - 0.5) * 2.6; f.g = 7; f.size = 0.14 + Math.random() * 0.1; f.grow = 0; f.a = 0.9; }
    else if (kind === 'dust') { m.map = fxSprites.glow; m.blending = THREE.NormalBlending; m.color.set(0xb0a090); f.max = 0.6; f.vx = (Math.random() - 0.5) * 0.8; f.vy = 0.4; f.vz = (Math.random() - 0.5) * 0.8; f.g = 0; f.size = 0.15; f.grow = 0.7; f.a = 0.3; }
    m.opacity = f.a; f.s.scale.setScalar(f.size);
  }
}
function updateFx(dt) {
  for (const f of fxPool) {
    if (!f.s.visible) continue;
    f.life += dt; if (f.life >= f.max) { f.s.visible = false; continue; }
    f.vy -= f.g * dt; f.s.position.x += f.vx * dt; f.s.position.y = Math.max(0.03, f.s.position.y + f.vy * dt); f.s.position.z += f.vz * dt;
    const k = f.life / f.max; f.size = Math.max(0.01, f.size + f.grow * dt); f.s.scale.setScalar(f.size); f.s.material.opacity = f.a * (1 - k);
  }
}

// ======================= 提示 =======================
const toastsEl = $('toasts');
function toast(msg, cls = '') {
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = msg; toastsEl.appendChild(d);
  while (toastsEl.children.length > 4) toastsEl.firstChild.remove();
  setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 500); }, 2600);
}

// ======================= 關卡載入 =======================
const newBuff = () => ({ speed: 0, shield: 0, power: 0 });
P.buff = newBuff(); P.coins = 0; P.upg = { dmg: 0, run: 0 };
const dmgMul = () => (1 + 0.15 * P.upg.dmg) * (P.buff.power > 0 ? 2 : 1);
function disposeWorld() {
  if (G.enemies) G.enemies.dispose();
  for (const it of G.items) scene.remove(it.obj);
  G.items = [];
  if (G.world) {
    scene.remove(G.world.group);
    G.world.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  flames.length = 0; G.world = null; G.enemies = null; G.traps = null; G.breakables = null; G.nades = null;
}
function enableShadows(root) {
  root.traverse((o) => { if (o.isMesh && o.material && !o.material.isMeshBasicMaterial && !o.userData.isOutline) { o.castShadow = true; o.receiveShadow = true; } });
}
function loadWorld(i) {
  disposeWorld();
  G.levelIndex = i;
  G.lv = generateLevel(i, G.endless ? { ...diffK(), cnt: diffK().cnt * (1 + 0.1 * G.endless.depth), elite: diffK().elite * (1 + 0.2 * G.endless.depth), seed: G.endless.seed } : diffK());
  G.world = new World(G.lv, scene, settings.quality); G.world.applyQuality(settings.quality); G.world.onThunder = () => audio.sfx('thunder');
  enableShadows(G.world.group);
  G.world.onDoor = (a, x, z, kind) => audio.sfx(a === 'open' ? 'door_open' : 'door_close', x, z);
  G.world.onPush = (x, z) => { audio.sfx('push', x, z); if (G.mode === 'playing') { G.secrets++; toast('發現秘密！', 'good'); setTimeout(() => audio.sfx('secret'), 700); } };
  G.mapSeen = new Uint8Array(G.lv.W * G.lv.H);
  P.buff = newBuff();
  G.traps = new Traps(G.lv, G.world, {
    P, enemies: () => G.enemies, hurtPlayer: (d, x, z) => damagePlayer(d, x, z),
    sfx: (n, x, z) => audio.sfx(n, x, z), fx: (x, y, z, k, n) => spawnFx(x, y, z, k, n),
    noise: (x, z, r) => G.enemies && G.enemies.noise(x, z, r),
  });
  G.eliteWarned = false; G.nadeCharge = 0; G.ambushDone = !G.lv.ambush;
  G.nades = new Grenades(G.world.group, {
    P, world: () => G.world, enemies: () => G.enemies, traps: () => G.traps, breakables: () => G.breakables,
    hurtPlayer: (d, x, z) => damagePlayer(d, x, z), sfx: (n, x, z) => audio.sfx(n, x, z), fx: (x, y, z, k, n) => spawnFx(x, y, z, k, n),
    noise: (x, z, r) => G.enemies && G.enemies.noise(x, z, r), shake: (v) => { P.shake = Math.min(2, P.shake + v); },
  });
  G.breakables = new Breakables(G.lv, G.world, {
    P, sfx: (n, x, z) => audio.sfx(n, x, z), fx: (x, y, z, k, n) => spawnFx(x, y, z, k, n),
    drop: (t, x, z, sub) => { const it = addItem(t, x, z, sub, true); it.bonus = true; return it; },
    dog: (x, z) => { const e = G.enemies.spawn('dog', x, z); e.wave = false; e.summoned = true; enableShadows(e.group); e.blob.visible = false; },
    hurtPlayer: (d, x, z) => damagePlayer(d, x, z), toast: (t, c) => toast(t, c),
    noise: (x, z, r) => G.enemies && G.enemies.noise(x, z, r),
  });
}
function loadoutFor(i) {
  const w = { knife: true, pistol: true }, mag = { pistol: 12, smg: 0, shotgun: 0, rifle: 0, sniper: 0 };
  const ammo = { bullets: 48, shells: 0, rounds: 0, snipe: 0 };
  if (i >= 1) { w.smg = true; mag.smg = 30; ammo.bullets += 30; }
  if (i >= 2) { w.shotgun = true; mag.shotgun = 6; ammo.shells = 12; }
  if (i >= 3) { w.rifle = true; mag.rifle = 10; ammo.rounds = 10; }
  if (i >= 8) { w.sniper = true; mag.sniper = 5; ammo.snipe = 5; }
  return { weapons: w, mag, ammo, hp: 100, armor: i >= 3 ? 25 : 0, cur: i >= 3 ? 'rifle' : i >= 2 ? 'shotgun' : i >= 1 ? 'smg' : 'pistol' };
}
function applyLoadout(l) {
  P.weapons = { ...l.weapons }; P.mag = { pistol: 0, smg: 0, shotgun: 0, rifle: 0, sniper: 0, ...l.mag }; P.ammo = { bullets: 0, shells: 0, rounds: 0, snipe: 0, ...l.ammo }; P.hp = l.hp; P.armor = l.armor; P.cur = l.cur;
}
function populate(fresh) {
  const lv = G.lv, w = G.world;
  P.x = (lv.start.x + 0.5) * CELL; P.z = (lv.start.z + 0.5) * CELL;
  P.yaw = Math.atan2(Math.cos(lv.start.angle), -Math.sin(lv.start.angle)); P.pitch = 0; P.vx = P.vz = 0;
  P.buff = newBuff(); P.alive = true; P.keys = { gold: false, silver: false }; P.cd = 0; P.reload = 0; P.meleeT = 0; P.hurtFlash = 0; P.shake = 0;
  G.kills = 0; G.treasure = 0; G.secrets = 0; G.levelTime = 0; G.bossDead = false; G.winT = 0; G.deadT = 0;
  G.enemies = new Enemies(scene, w, lv, enemyCtx);
  for (const e of G.enemies.list) { enableShadows(e.group); e.blob.visible = false; }
  spawnHostage(lv); initMode();
  for (const it of lv.items) { const o = addItem(it.type, (it.gx + 0.5) * CELL, (it.gz + 0.5) * CELL, it.sub); if (it.bonus && o) o.bonus = true; }
  if (G.mode !== 'title') {
    vm.show(P.cur); vm.next = null; vm.switchT = 1;
  }
  refreshWeaponList();
}
// ======================= 特殊關卡 =======================
const modeEl = () => $('modehud');
function setModeHud(text, cls = '') { const el = modeEl(); if (!el) return; el.textContent = text; el.className = text ? ('on ' + cls).trim() : ''; }
function pathCells(a, b) {
  const W = G.world, Wd = W.W, prev = new Map(), q = [a]; prev.set(a[1] * Wd + a[0], -1);
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i]; if (x === b[0] && z === b[1]) { let n = 0, k = z * Wd + x; while (k !== -1) { n++; k = prev.get(k); } return n; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (!W.inb(nx, nz)) continue; const j = nz * Wd + nx; if (prev.has(j) || W.cells[j] !== 0) continue; prev.set(j, z * Wd + x); q.push([nx, nz]); }
  }
  return 0;
}
function updateAmbush() {
  if (G.ambushDone || !G.lv.ambush || !G.enemies) return;
  const a = G.lv.ambush, gx = P.x / CELL, gz = P.z / CELL;
  if (gx < a.x + 1 || gx > a.x + a.w - 1 || gz < a.z + 1 || gz > a.z + a.h - 1) return;
  G.ambushDone = true;
  const corners = [[a.x + 0.6, a.z + 0.6], [a.x + a.w - 0.6, a.z + 0.6], [a.x + 0.6, a.z + a.h - 0.6], [a.x + a.w - 0.6, a.z + a.h - 0.6]];
  for (let i = 0; i < a.n; i++) {
    const [cx, cz] = corners[i % 4], x = (cx + (Math.random() - 0.5) * 0.6) * CELL, z = (cz + (Math.random() - 0.5) * 0.6) * CELL;
    if (G.world.collides(x, z, 0.4)) continue;
    const e = G.enemies.spawn(Math.random() < 0.35 ? 'officer' : 'guard', x, z); e.wave = false; e.summoned = true; enableShadows(e.group); e.blob.visible = false;
    spawnFx(x, 1, z, 'smoke', 8);
  }
  audio.sfx('alarm'); P.hurtFlash = Math.max(P.hurtFlash, 0.35); showBanner('中埋伏了！', '寶庫裡躲著伏兵');
}
let bannerT = 0;
function showBanner(title, sub = '', sec = 3.2) {
  const el = $('banner'); if (!el) return;
  el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`; el.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(() => el.classList.remove('on'), sec * 1000);
}
const BOSS_INTRO = {
  warden: ['大魔王　典獄長', '地牢的主人，鞭子打得到三公尺外，還養了一群軍犬'],
  giant: ['大魔王　鐵甲巨人', '正面子彈打不穿，繞到背後打燃料罐'],
  doctor: ['大魔王　瘋狂博士', '會丟毒氣瓶，還會在煙霧中瞬間移動'],
  boss: ['最終魔王　城堡統領', '打倒他，就能結束這場戰爭'],
};
function initMode() {
  const lv = G.lv, m = lv.cfg.mode; G.alarm = false; G.alarmT = 0; G.timeLeft = null; G.wave = null; setModeHud(''); $('alarmfx').classList.remove('on');
  if (G.levelIndex === 0) setTimeout(() => { if (G.mode === 'playing') showBanner('城堡突襲', '1944 年，敵軍把秘密武器藏在古堡深處。潛入城堡，打倒統領！', 6); }, 800);
  else { const bt = G.lv.enemies.find((e) => e.mini && BOSS_INTRO[e.type]) || G.lv.enemies.find((e) => e.type === 'boss'); if (bt) setTimeout(() => { if (G.mode === 'playing') showBanner(...BOSS_INTRO[bt.type], 4.5); }, 2500); }
  if (m === 'sneak') { setModeHud('潛行中', 'green'); setTimeout(() => toast('潛行任務：別被發現！小刀能無聲暗殺沒發現你的敵人'), 1500); }
  else if (m === 'escape') {
    const DR = [[1, 0], [-1, 0], [0, 1], [0, -1]], ex = lv.exit, fx = ex.x + DR[ex.d][0], fz = ex.z + DR[ex.d][1];
    const pts = [[lv.start.x, lv.start.z]];
    for (const t of ['key_gold', 'key_silver']) { const k = lv.items.find((it) => it.type === t); if (k) pts.push([k.gx, k.gz]); }
    pts.push([fx, fz]); let len = 0; for (let i = 1; i < pts.length; i++) len += pathCells(pts[i - 1], pts[i]);
    G.timeLeft = Math.round(len * CELL / 6 * 2.4 + 40);
    setTimeout(() => toast('限時逃脫！倒數結束前跑到出口，路上有時鐘可加時間'), 1500);
  } else if (m === 'defense') {
    G.wave = { n: 0, state: 'prep', t: 15, done: false };
    setTimeout(() => toast('先清掉各房間的守衛，再守住起點房間！撐過 4 波，出口才會打開'), 1500);
  }
}
function triggerAlarm() {
  if (G.alarm || G.mode !== 'playing') return; G.alarm = true; G.alarmT = 6;
  setModeHud('警報響起！', 'red pulse'); $('alarmfx').classList.add('on'); audio.sfx('alarm'); toast('警報響起！附近的守衛和巡邏兵都來了', 'bad');
  const f = G.enemies.field, Wd = G.world.W;
  for (const e of G.enemies.list) {
    if (e.dead || !(e.state === 'idle' || e.state === 'alert')) continue;
    const d = f ? f[e.cell[1] * Wd + e.cell[0]] : 0;
    if (e.role === 'mobile' || (d >= 0 && d <= 16)) { e.state = 'chase'; e.react = 0; } else if (e.role === 'patrol') { e.role = 'mobile'; e.state = 'chase'; e.react = 1 + Math.random() * 4; }
  }
}
function exitBlock() {
  if (G.hostage && !G.hostage.freed) return '還有人質沒救出來！';
  if (G.enemies && G.enemies.list.some((e) => e.mini && !e.dead)) return '先打倒守關魔王！';
  if (G.wave && !G.wave.done) return '先守住所有波次！';
  return '';
}
const WAVE_ORDER = ['guard', 'dog', 'officer', 'heavy'];
function ringCells(lo, hi) {
  const W = G.world, Wd = W.W, sx = Math.floor(P.x / CELL), sz = Math.floor(P.z / CELL), dist = new Map(), q = [[sx, sz]], out = [];
  dist.set(sz * Wd + sx, 0);
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i], d = dist.get(z * Wd + x); if (d >= lo && d <= hi) out.push([x, z]); if (d >= hi) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (!W.inb(nx, nz)) continue; const j = nz * Wd + nx; if (dist.has(j) || W.cells[j] !== 0) continue; dist.set(j, d + 1); q.push([nx, nz]); }
  }
  return out;
}
function startWave() {
  const W = G.world, spec = DEFENSE_WAVES[G.wave.n];
  const ring = ringCells(7, 13), hidden = ring.filter((c) => !W.los((c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL, P.x, P.z));
  const pool = hidden.length >= 4 ? hidden : ring.length ? ring : G.lv.spawns;
  for (const type of WAVE_ORDER) for (let k = 0; k < (spec[type] || 0); k++) {
    const c = pool[Math.floor(Math.random() * pool.length)];
    const e = G.enemies.spawn(type, (c[0] + 0.5) * CELL + (Math.random() - 0.5) * 1.2, (c[1] + 0.5) * CELL + (Math.random() - 0.5) * 1.2);
    enableShadows(e.group); e.blob.visible = false;
  }
  G.wave.state = 'fight'; audio.sfx('wave'); toast(`第 ${G.wave.n + 1} 波來襲！從各個門口衝進來了`, 'bad');
}
let tickLast = -1;
function updateMode(dt) {
  const lv = G.lv, m = lv.cfg.mode; if (!m) return;
  if (m === 'sneak') {
    if (G.alarm) { G.alarmT -= dt; if (G.alarmT > 0 && Math.floor(G.alarmT * 0.75) !== Math.floor((G.alarmT + dt) * 0.75)) audio.sfx('alarm'); }
  } else if (m === 'escape' && G.timeLeft != null) {
    G.timeLeft -= dt; const t = Math.max(0, G.timeLeft), sec = Math.ceil(t);
    setModeHud(`逃脫倒數 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, t < 30 ? 'red pulse' : t < 60 ? 'gold' : '');
    if (t < 15 && sec !== tickLast) { tickLast = sec; audio.sfx('tick'); }
    if (t <= 0 && P.alive) { G.timeLeft = 0; toast('時間到！城堡爆炸了……', 'bad'); audio.sfx('explode'); P.hp = 0; die(); }
  } else if (m === 'defense' && G.wave) {
    const w = G.wave, total = DEFENSE_WAVES.length;
    if (w.done) { setModeHud('防線守住了！前往出口', 'green'); return; }
    if (w.state === 'prep') {
      w.t -= dt; setModeHud(`第 ${w.n + 1} / ${total} 波　${Math.ceil(w.t)} 秒後來襲`, 'gold');
      if (w.t <= 0) startWave();
    } else {
      const alive = G.enemies.list.filter((e) => e.wave && !e.dead).length;
      setModeHud(`第 ${w.n + 1} / ${total} 波　剩餘敵人 ${alive}`, 'red');
      if (alive === 0) {
        if (w.n + 1 >= total) { w.done = true; audio.sfx('secret'); toast('防線守住了！出口已開啟', 'good'); }
        else { w.n++; w.state = 'prep'; w.t = 10; toast('補充彈藥！下一波 10 秒後來襲', 'good'); }
      }
    }
  }
}
function spawnHostage(lv) {
  if (G.hostage && G.hostage.sp) scene.remove(G.hostage.sp);
  G.hostage = null; if (!lv.hostage) return;
  const tx = spriteTex('hostage_front'); if (!tx) return;
  const H = 1.7, asp = tx.userData.w / tx.userData.h;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, alphaTest: 0.35 }));
  sp.scale.set(H * asp, H, 1); sp.center.set(0.5, 0);
  const x = (lv.hostage.gx + 0.5) * CELL, z = (lv.hostage.gz + 0.5) * CELL;
  sp.position.set(x, 0, z); scene.add(sp);
  G.hostage = { sp, x, z, freed: false, t: 0, H, asp };
}
function freeHostage() {
  const h = G.hostage; if (!h || h.freed) return;
  h.freed = true; h.t = 0; P.score += 3000; P.coins += 600; P.hp = Math.min(100, P.hp + 30);
  audio.sfx('secret'); toast('人質獲救！ +3000　體力 +30', 'good'); P.flash = 0.5; P.mood = 'grin'; P.moodT = 1.5;
}
const buffEl = { speed: null, shield: null, power: null }, buffLast = { speed: -1, shield: -1, power: -1 };
const BUFF_NAME = { speed: '加速', shield: '護盾', power: '雙倍傷害' };
function updateBuffs(dt) {
  const box = $('buffs'); if (!box) return;
  for (const k of ['speed', 'shield', 'power']) {
    if (P.buff[k] > 0) P.buff[k] = Math.max(0, P.buff[k] - dt);
    const sec = Math.ceil(P.buff[k]);
    if (sec === buffLast[k]) { if (buffEl[k]) buffEl[k].classList.toggle('low', P.buff[k] > 0 && P.buff[k] < 3); continue; }
    buffLast[k] = sec;
    if (sec > 0) {
      if (!buffEl[k]) { buffEl[k] = document.createElement('div'); buffEl[k].className = 'buff ' + k; buffEl[k].innerHTML = '<b>' + BUFF_NAME[k] + '</b><span></span>'; box.appendChild(buffEl[k]); }
      buffEl[k].querySelector('span').textContent = sec;
    } else if (buffEl[k]) { buffEl[k].remove(); buffEl[k] = null; }
  }
  $('shieldfx').classList.toggle('on', P.buff.shield > 0);
}
function hostagePath() {
  const W = G.world, Wd = W.W, ex = G.lv.exit, h = G.hostage;
  const DR = [[1, 0], [-1, 0], [0, 1], [0, -1]], fx = ex.x + DR[ex.d][0], fz = ex.z + DR[ex.d][1];
  const sx = Math.floor(h.x / CELL), sz = Math.floor(h.z / CELL), prev = new Map(), q = [[sx, sz]]; prev.set(sz * Wd + sx, -1);
  for (let i = 0; i < q.length; i++) {
    const [x, z] = q[i];
    if (x === fx && z === fz) { const path = []; let k = z * Wd + x; while (k !== -1) { path.push([k % Wd, (k / Wd) | 0]); k = prev.get(k); } return path.reverse(); }
    for (const [dx, dz] of DR) { const nx = x + dx, nz = z + dz; if (!W.inb(nx, nz)) continue; const j = nz * Wd + nx; if (prev.has(j) || W.cells[j] !== 0) continue; if (W.decorCell && W.decorCell.has(j)) continue; prev.set(j, z * Wd + x); q.push([nx, nz]); }
  }
  return null;
}
function updateHostage(dt) {
  const h = G.hostage; if (!h || !h.sp.visible) return;
  if (!h.freed) { h.sp.position.y = 0; return; }
  h.t += dt;
  if (!h.path) { h.path = hostagePath() || []; h.pi = 1; }
  const W = G.world, ex = G.lv.exit; let tx, tz;
  if (h.pi < h.path.length) { tx = (h.path[h.pi][0] + 0.5) * CELL; tz = (h.path[h.pi][1] + 0.5) * CELL; }
  else { tx = (ex.x + 0.5) * CELL; tz = (ex.z + 0.5) * CELL; }
  const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
  if (d < 0.25) { if (h.pi >= h.path.length) { h.sp.visible = false; return; } h.pi++; return; }
  const gx = Math.floor(tx / CELL), gz = Math.floor(tz / CELL), door = W.doorAt.get(gz * W.W + gx);
  if (door) W.openDoor(door, { gold: true, silver: true });
  const sp = Math.min(d, 5.2 * dt); h.x += dx / d * sp; h.z += dz / d * sp;
  if (h.t > 40) { h.sp.visible = false; return; }
  h.sp.position.set(h.x, Math.abs(Math.sin(h.t * 11)) * 0.18, h.z);
  h.sp.material.rotation = Math.sin(h.t * 11) * 0.09;
}
function addItem(type, x, z, sub, drop = false) {
  const b = buildItem(type, sub);
  b.obj.position.set(x, b.y, z); scene.add(b.obj);
  enableShadows(b.obj);
  const it = { type, sub, x, z, y: b.y, obj: b.obj, t: Math.random() * 6, taken: false, drop };
  G.items.push(it); return it;
}

const enemyCtx = {
  sfx: (n, x, z) => audio.sfx(n, x, z),
  hitPlayer: (dmg, fx, fz) => damagePlayer(dmg, fx, fz),
  onBossPhase: (ph, e) => { const n = (e && e.bossName) || '統領'; toast(ph === 2 ? `${n}發怒了！叫來手下！` : `${n}拼命了！最後援軍！`, 'bad'); audio.sfx('locked'); },
  onWake: (e) => {
    if (G.lv && G.lv.cfg.mode === 'sneak') triggerAlarm();
    if (e && e.elite && !G.eliteWarned) { G.eliteWarned = true; toast('精英兵出現！紅色光圈的敵人更耐打', 'bad'); }
  },
  gas: (x, z) => G.breakables && G.breakables.makeGas(x, z),
  fx: (x, y, z, k, n) => spawnFx(x, y, z, k, n),
  onWeak: () => { const t = performance.now(); if (t - (G.weakT || 0) > 4000) { G.weakT = t; toast('打中燃料罐弱點！傷害加倍', 'good'); } },
  throwNade: (e, tx, tz) => { if (!G.nades) return; const t = 1.1, x = e.x, z = e.z; G.nades.throw(x, 1.5, z, (tx - x) / t, (0.14 - 1.5 + 7 * t * t) / t, (tz - z) / t, true); toast('手榴彈！快閃開', 'bad'); },
  onShout: (e, n) => { if (G.lv && G.lv.cfg.mode === 'sneak') return; const t = performance.now(); if (t - (G.shoutToastT || 0) > 12000) { G.shoutToastT = t; toast(`敵人呼叫支援！附近 ${n} 名敵人趕來`, 'bad'); } },
  diffMul: () => ({ easy: { hp: 0.8, acc: 0.85, cd: 1.2 }, normal: { hp: 1, acc: 1, cd: 1 }, hard: { hp: 1.3, acc: 1.1, cd: 0.85 } })[settings.diff] || { hp: 1, acc: 1, cd: 1 },
  onKill: (e) => {
    if (!e.summoned) G.kills++; P.score += e.T.score;
    P.mood = 'grin'; P.moodT = 0.9;
    spawnFx(e.x, 1.0, e.z, 'blood', 8);
    const dropAt = (t, amt, dx = 0, dz = 0) => { const it = addItem(t, e.x + dx, e.z + dz, null, true); if (amt) it.amt = amt; };
    if (e.type === 'officer' && Math.random() < 0.12) dropAt('grenade', 0, 0.3, -0.5);
    if (e.type === 'guard') { if (Math.random() < 0.75) dropAt('ammo', 8); }
    else if (e.type === 'officer') { dropAt('ammo', 10); if (Math.random() < 0.3) dropAt('rounds', 3, -0.4, 0.3); if (Math.random() < 0.15) dropAt('armor', 0, 0.5, 0.3); }
    else if (e.type === 'heavy') { dropAt('shells', 5); if (Math.random() < 0.25) dropAt('medkit', 0, 0.5, 0.3); }
    else if (e.type === 'dog' && Math.random() < 0.15) dropAt('medkit');
    if (e.elite && G.levelIndex >= 7 && Math.random() < 0.35) dropAt('snipe', 2, 0.4, -0.4);
    if (e.elite) { const r = Math.random(); dropAt(r < 0.45 ? 'medkit' : r < 0.8 ? 'armor' : ['potion_speed', 'shield', 'power'][Math.floor(Math.random() * 3)], 0, -0.5, 0.4); }
    if (e.type === 'boss' && !e.mini) { G.bossDead = true; G.winT = 3.5; toast('統領倒下了！', 'good'); }
    if (e.mini) { toast(`${e.bossName} 倒下了！出口已經可以通過`, 'good'); audio.sfx('secret'); P.coins += 800; addItem('medkit', e.x + 0.6, e.z, null, true); const k = ['rounds', 'shells', 'ammo', 'snipe'][Math.floor(Math.random() * 4)]; addItem(k, e.x - 0.6, e.z, null, true); addItem('treasure', e.x, e.z + 0.6, 'crown', true).bonus = true; }
  },
};

const DIFF = { easy: 0.5, normal: 0.8, hard: 1.2 };
function damagePlayer(dmg, fx, fz) {
  if (!P.alive || G.mode !== 'playing') return;
  if (P.buff.shield > 0) { audio.sfx('shield_hit'); P.flash = Math.max(P.flash, 0.18); return; }
  dmg = Math.max(1, Math.round(dmg * (DIFF[settings.diff] || 0.8)));
  if (P.armor > 0) { const ab = Math.min(P.armor, Math.round(dmg * 0.5)); P.armor -= ab; dmg -= ab; }
  P.hp -= dmg; P.hurtFlash = Math.min(1, P.hurtFlash + 0.25 + dmg / 35); P.shake = Math.min(1.5, P.shake + 0.5 + dmg / 25);
  P.mood = 'hurt'; P.moodT = 0.6;
  audio.sfx('hurt_player');
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function die() {
  setScope(false); P.alive = false; G.mode = 'dying'; G.deadT = 0; P.mood = 'dead';
  audio.sfx('die_player'); audio.stop(0.3); setTimeout(() => audio.jingle('death'), 400);
  if (document.pointerLockElement) document.exitPointerLock();
}

// ======================= 武器 =======================
function refreshWeaponList() {
  const el = $('wlist'); el.innerHTML = '';
  WEAPON_ORDER.forEach((id, i) => {
    const d = document.createElement('div'); d.className = 'wslot' + (P.weapons[id] ? ' own' : '') + (P.cur === id ? ' cur' : ''); d.textContent = String(i + 1); d.title = WEAPONS[id].name; el.appendChild(d);
  });
}
function switchWeapon(id) {
  if (!P.weapons[id] || id === P.cur || !P.alive) return;
  setScope(false); P.cur = id; P.reload = 0; vm.reloadT = 0; vm.setWeapon(id); P.cd = Math.max(P.cd, 0.2);
  audio.sfx('switch'); refreshWeaponList(); lastHud.cur = null;
}
function cycleWeapon(dir) {
  const owned = WEAPON_ORDER.filter((id) => P.weapons[id]);
  let i = owned.indexOf(P.cur); i = (i + dir + owned.length) % owned.length; switchWeapon(owned[i]);
}
function aimDir(yawOff = 0, pitchOff = 0) {
  const yaw = P.yaw + yawOff, pitch = P.pitch + pitchOff, cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
const eyeY = () => EYE - 0.12;
function hitscan(dx, dy, dz, maxT = 70) {
  const w = G.world, ox = P.x, oy = eyeY(), oz = P.z, lh = Math.hypot(dx, dz);
  let wallT = maxT;
  if (lh > 1e-6) wallT = Math.min(wallT, w.rayDist(ox, oz, dx / lh, dz / lh, maxT * lh, true, oy, dy / lh) / lh);
  if (dy < -1e-6) wallT = Math.min(wallT, oy / -dy); else if (dy > 1e-6) wallT = Math.min(wallT, (WALL_H - oy) / dy);
  const hit = G.enemies.raycast(ox, oy, oz, dx, dy, dz, wallT);
  const t = hit ? hit.t : wallT;
  return { hit, t, px: ox + dx * t, py: oy + dy * t, pz: oz + dz * t, wall: !hit };
}
function throwNade() {
  const pw = Math.min(1, Math.max(0.15, G.nadeCharge)); G.nadeCharge = 0;
  if (!P.alive || G.mode !== 'playing' || !G.nades || (P.nades || 0) <= 0) return;
  P.nades--;
  const sp = 7 + 11 * pw, fx = Math.sin(P.yaw) * Math.cos(P.pitch), fz = -Math.cos(P.yaw) * Math.cos(P.pitch), fy = Math.sin(P.pitch);
  G.nades.throw(P.x + fx * 0.5, EYE - 0.25, P.z + fz * 0.5, fx * sp, fy * sp + 3.5, fz * sp);
}
let nadeShown = -1;
function updateNadeHud(dt) {
  if (G.nadeCharge) G.nadeCharge = Math.min(1, G.nadeCharge + dt);
  const el = $('nades'); if (!el) return;
  const n = P.nades || 0, key = n * 100 + Math.round((G.nadeCharge || 0) * 10);
  if (key === nadeShown) return; nadeShown = key;
  el.innerHTML = `<span class="ng">●</span> 手榴彈 ×${n}` + (G.nadeCharge ? `<i style="width:${Math.round(G.nadeCharge * 100)}%"></i>` : '');
  el.classList.toggle('zero', n === 0);
}
const DIFFK = { easy: { drop: 1.3, price: 0.8, cnt: 0.8, elite: 0.5 }, normal: { drop: 1, price: 1, cnt: 1, elite: 1 }, hard: { drop: 0.75, price: 1.3, cnt: 1.3, elite: 1.6 } };
function diffK() { return DIFFK[settings.diff] || DIFFK.normal; }
let baseFov = null;
function setScope(on) {
  on = !!on && P.cur === 'sniper' && P.alive;
  if (on === !!P.scoped) return;
  P.scoped = on; document.body.classList.toggle('scoped', on); $('scope').classList.toggle('on', on);
  audio.sfx('switch');
}
function updateScope(dt) {
  if (baseFov === null) baseFov = camera.fov;
  const target = P.scoped ? baseFov / 4 : baseFov;
  if (Math.abs(camera.fov - target) > 0.05) { camera.fov += (target - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix(); }
  if (P.scoped) { const t = performance.now() / 1000; P.yaw += Math.cos(t * 0.9) * 0.00022; P.pitch += Math.sin(t * 1.3) * 0.00018; }
}
function aimAssist() {
  // 輕微輔助：準心附近有敵人時，把垂直角度修正到胸口
  let best = null, bd = 1e9;
  const fx = Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  for (const e of G.enemies.list) {
    if (e.dead) continue;
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d < 0.8 || d > 40) continue;
    const dot = (dx * fx + dz * fz) / d; if (dot < 0.9) continue;
    const lat = Math.abs(dx * fz - dz * fx);
    if (lat > e.T.r + 0.3) continue;
    if (!G.world.los(P.x, P.z, e.x, e.z)) continue;
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return [0, 0];
  const yAim = eyeY() + Math.tan(P.pitch) * bd;
  const d = bd, ty = best.type !== 'dog' && yAim > best.T.h * 0.74 ? best.T.h * 0.89 : best.T.h * 0.62, pitch = Math.atan2(ty - eyeY(), d);
  const ex = best.x - P.x, ez = best.z - P.z; const bearing = Math.atan2(ex, -ez);
  let dyaw = bearing - P.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
  return [Math.abs(dyaw) < 0.06 ? dyaw : 0, pitch - P.pitch];
}
function fire() {
  const W = WEAPONS[P.cur];
  if (!P.alive || P.cd > 0 || vm.next || vm.switchT < 1) return false;
  if (W.melee) {
    P.cd = W.rate; vm.melee(); audio.sfx('knife'); P.meleeT = 0.12; return true;
  }
  if (P.reload > 0 && !(W.perShell && P.mag[P.cur] > 0)) return false;
  if (P.reload > 0 && W.perShell) { P.reload = 0; vm.reloadT = 0; }
  if (P.mag[P.cur] <= 0) {
    if (P.ammo[W.ammo] > 0) startReload(); else { audio.sfx('empty'); P.cd = 0.3; toast('沒子彈了！', 'bad'); }
    return false;
  }
  P.mag[P.cur]--; P.cd = W.rate;
  const [ay, ap] = P.cur === 'shotgun' || P.scoped ? [0, 0] : aimAssist();
  const spreadK = P.moving ? 1.4 : 1;
  if (W.bolt) setTimeout(() => { if (P.alive && P.cur === 'sniper') audio.sfx('pump'); }, 450);
  let killedAny = false, hitAny = false, headAny = false;
  for (let k = 0; k < (W.pellets || 1); k++) {
    const spr = P.scoped && W.scopeSpread != null ? W.scopeSpread : W.spread;
    const sy = (Math.random() - 0.5) * 2 * spr * spreadK + (k === 0 ? ay : ay * 0.5), sp = (Math.random() - 0.5) * 2 * spr * spreadK * 0.7 + (k === 0 ? ap : ap * 0.5);
    const [dx, dy, dz] = aimDir(sy, sp); const r = hitscan(dx, dy, dz);
    if (r.hit) {
      const dmg = (W.dmg[0] + Math.random() * (W.dmg[1] - W.dmg[0])) * dmgMul();
      const dist = r.t; const falloff = P.cur === 'shotgun' ? Math.max(0.25, 1 - dist / 22) : 1;
      const kill = G.enemies.hurt(r.hit.enemy, Math.round(dmg * falloff), r.hit.head);
      spawnFx(r.px, r.py, r.pz, 'blood', 3); hitAny = true; killedAny = killedAny || kill; headAny = headAny || !!r.hit.head;
    } else {
      const bd = (W.dmg[0] + W.dmg[1]) / 2 * dmgMul();
      if (r.wall && G.traps && G.traps.shotAt(r.px, r.pz, bd * (P.cur === 'shotgun' ? 2.5 : 1))) { /* 爆炸桶 */ }
      else if (r.wall && G.breakables && G.breakables.shotAt(r.px, r.py, r.pz, bd)) { /* 雜物 */ }
      else { spawnFx(r.px, r.py, r.pz, 'spark', 3); spawnFx(r.px, r.py, r.pz, 'dust', 1); }
    }
  }
  vm.fire(W); audio.sfx(P.cur); if (P.cur === 'shotgun') setTimeout(() => audio.sfx('pump'), 380);
  P.pitch += W.kick * 0.5 * (0.6 + Math.random() * 0.4); P.yaw += (Math.random() - 0.5) * W.kick * 0.3;
  G.enemies.noise(P.x, P.z, P.cur === 'knife' ? 0 : 16);
  P.firing = true; P.firingT = 0.5;
  if (hitAny) hitMark(killedAny, headAny);
  if (P.mag[P.cur] <= 0 && P.ammo[W.ammo] > 0) setTimeout(() => { if (P.alive && P.mag[P.cur] <= 0) startReload(); }, W.rate * 1000 + 50);
  return true;
}
let hitTm = 0;
function hitMark(kill, head) {
  const c = $('cross'); c.classList.remove('hit', 'kill', 'head'); void c.offsetWidth;
  c.classList.add(kill ? 'kill' : 'hit'); if (head) c.classList.add('head');
  clearTimeout(hitTm); hitTm = setTimeout(() => c.classList.remove('hit', 'kill', 'head'), kill ? 420 : 160);
  audio.sfx(kill ? 'killmark' : head ? 'headshot' : 'hitmark');
}
function startReload() {
  const W = WEAPONS[P.cur];
  if (W.melee || P.reload > 0 || P.mag[P.cur] >= W.mag || P.ammo[W.ammo] <= 0 || !P.alive) return;
  setScope(false); P.reload = W.perShell ? 0.0001 : W.reload; P.reloadShell = W.perShell ? W.reload : 0;
  if (W.perShell) { P.reloadT = W.reload; } else { vm.startReload(W.reload); audio.sfx('reload'); }
  P.reloadT = W.reload;
}
function updateReload(dt) {
  if (P.reload <= 0) return;
  const W = WEAPONS[P.cur];
  P.reloadT -= dt;
  if (P.reloadT > 0) return;
  if (W.perShell) {
    P.mag[P.cur]++; P.ammo[W.ammo]--; audio.sfx('reload');
    if (P.mag[P.cur] >= W.mag || P.ammo[W.ammo] <= 0) { P.reload = 0; vm.pumpT = 0; audio.sfx('pump'); } else P.reloadT = W.reload;
  } else {
    const need = W.mag - P.mag[P.cur], take = Math.min(need, P.ammo[W.ammo]);
    P.mag[P.cur] += take; P.ammo[W.ammo] -= take; P.reload = 0;
  }
}
function meleeStrike() {
  const W = WEAPONS.knife;
  let hitSomething = false;
  for (const off of [-0.12, 0, 0.12]) {
    const [dx, dy, dz] = aimDir(off, 0), r = hitscan(dx, dy, dz, W.reach);
    if (r.hit && r.t <= W.reach) {
      const en = r.hit.enemy;
      if (en.state === 'idle' && !en.boss) { G.enemies.hurt(en, en.hp + 1, false); spawnFx(r.px, r.py, r.pz, 'blood', 5); toast('無聲暗殺！', 'good'); hitSomething = true; break; }
      G.enemies.hurt(en, Math.round((W.dmg[0] + Math.random() * (W.dmg[1] - W.dmg[0])) * dmgMul()), false); spawnFx(r.px, r.py, r.pz, 'blood', 4); hitSomething = true; break;
    }
  }
  if (!hitSomething && G.breakables && G.breakables.meleeAt(P.x, P.z, Math.sin(P.yaw), -Math.cos(P.yaw), W.reach, 20)) hitSomething = true;
  if (hitSomething) { audio.sfx('knife_hit'); G.enemies.noise(P.x, P.z, 6); }
}

// ======================= 撿道具 =======================
function collect(it) {
  switch (it.type) {
    case 'food': if (P.hp >= 100) return false; P.hp = Math.min(100, P.hp + 10); audio.sfx('health'); toast('補充體力 +10', 'good'); break;
    case 'grenade': if ((P.nades || 0) >= 4) return false; P.nades = (P.nades || 0) + 1; audio.sfx('pickup'); toast('手榴彈 +1'); break;
    case 'medkit': if (P.hp >= 100) return false; P.hp = Math.min(100, P.hp + 25); audio.sfx('health'); toast('急救包 +25', 'good'); break;
    case 'clock': if (G.timeLeft == null) return false; G.timeLeft += 20; audio.sfx('buff'); toast('時間 +20 秒', 'good'); break;
    case 'potion_speed': P.buff.speed = 12; audio.sfx('buff'); toast('加速藥水！跑更快 12 秒', 'good'); break;
    case 'shield': P.buff.shield = 6; audio.sfx('buff'); toast('無敵護盾！6 秒不受傷', 'good'); break;
    case 'power': P.buff.power = 15; audio.sfx('buff'); toast('雙倍傷害！15 秒', 'good'); break;
    case 'ammo': case 'shells': case 'rounds': case 'snipe': {
      const k = it.type === 'ammo' ? 'bullets' : it.type, n = Math.max(1, Math.round((it.amt || { bullets: 12, shells: 6, rounds: 5, snipe: 3 }[k]) * diffK().drop));
      if (P.ammo[k] >= AMMO_CAP[k]) return false;
      P.ammo[k] = Math.min(AMMO_CAP[k], P.ammo[k] + n); audio.sfx('pickup'); toast(`${AMMO_NAME[k]} +${n}`); break;
    }
    case 'armor': if (P.armor >= 100) return false; P.armor = Math.min(100, P.armor + 30); audio.sfx('pickup'); toast('護甲 +30', 'good'); break;
    case 'key_gold': P.keys.gold = true; audio.sfx('key'); toast('拿到金鑰匙！', 'good'); break;
    case 'key_silver': P.keys.silver = true; audio.sfx('key'); toast('拿到銀鑰匙！', 'good'); break;
    case 'treasure': { const s = TREASURE_SCORE[it.sub] || 500; P.score += s; P.coins += Math.round(s * 0.2); if (!it.bonus) G.treasure++; audio.sfx('treasure'); toast(`${TREASURE_NAME[it.sub] || '寶物'} +${s}`, 'good'); break; }
    default:
      if (it.type.startsWith('weapon_')) {
        const id = it.type.slice(7), W = WEAPONS[id];
        if (!P.weapons[id]) { P.weapons[id] = true; P.mag[id] = W.mag; toast(`得到 ${W.name}！按 ${W.slot} 切換`, 'good'); audio.sfx('weapon'); P.mood = 'grin'; P.moodT = 1.2; refreshWeaponList(); setTimeout(() => switchWeapon(id), 50); }
        else toast('補充彈藥');
        P.ammo[W.ammo] = Math.min(AMMO_CAP[W.ammo], P.ammo[W.ammo] + { bullets: 24, shells: 8, rounds: 10, snipe: 5 }[W.ammo]);
      }
  }
  P.flash = 0.35; P.score += it.type === 'treasure' ? 0 : 0;
  return true;
}
function updateItems(dt) {
  for (const it of G.items) {
    if (it.taken) continue;
    it.t += dt; const wr = it.obj.userData.spin; wr.rotation.y += dt * 1.7; it.obj.position.y = it.y + Math.sin(it.t * 2.2) * 0.07;
    const dx = it.x - P.x, dz = it.z - P.z;
    { const gl = it.obj.userData.glow, dd = Math.hypot(dx, dz), k = Math.min(1, Math.max(0, (dd - 0.9) / 2.2)); gl.material.opacity = gl.userData.base * k * k; }
    if (dx * dx + dz * dz < 1.15 * 1.15 && P.alive) { if (collect(it)) { it.taken = true; scene.remove(it.obj); } }
  }
}

// ======================= 玩家移動 / 互動 =======================
function updatePlayer(dt) {
  const w = G.world;
  let fwd = 0, str = 0, turn = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
  if (keys.has('KeyD')) str += 1; if (keys.has('KeyA')) str -= 1;
  if (keys.has('ArrowRight')) turn += 1; if (keys.has('ArrowLeft')) turn -= 1;
  P.yaw += turn * 2.3 * dt;
  const fx = Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = Math.sin(P.yaw);
  let wx = fx * fwd + rx * str, wz = fz * fwd + rz * str; const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
  const speed = 6.0 * (P.scoped ? 0.45 : 1) * (P.buff.speed > 0 ? 1.45 : 1) * (1 + 0.08 * P.upg.run), acc = l > 0 ? 14 : 12;
  P.vx += (wx * speed - P.vx) * Math.min(1, acc * dt); P.vz += (wz * speed - P.vz) * Math.min(1, acc * dt);
  const before = [P.x, P.z];
  [P.x, P.z] = w.tryMove(P.x, P.z, P.vx * dt, P.vz * dt, 0.38);
  const moved = Math.hypot(P.x - before[0], P.z - before[1]) / dt;
  P.moving = moved > 1.0;
  // 敵人互相擠壓玩家
  for (const e of G.enemies.list) { if (e.dead) continue; const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), m = 0.38 + e.T.r; if (d < m && d > 0.001) { [P.x, P.z] = w.tryMove(P.x, P.z, dx / d * (m - d), dz / d * (m - d), 0.38); } }
  if (P.moving) { P.bob += dt * 9.5; P.stepT -= dt; if (P.stepT <= 0) { P.stepT = 0.36; audio.sfx('step', undefined, undefined, 0.8); } } else P.bob += dt * 1.5;
  // 自動開普通門
  for (const d of w.doors) {
    if (d.kind !== 'door' || d.target === 1) continue;
    const dx = d.x - P.x, dz = d.z - P.z, dist = Math.hypot(dx, dz);
    if (dist < 1.9 && (P.vx * dx + P.vz * dz) > 0.3 * dist * 3) w.openDoor(d, P.keys);
  }
  if (P.pitch > 1.15) P.pitch = 1.15; if (P.pitch < -1.15) P.pitch = -1.15;
  P.pitch += (0 - P.pitch) * Math.min(1, dt * 0.0); // 不自動回正
  if (P.firingT > 0) { P.firingT -= dt; if (P.firingT <= 0) P.firing = false; }
}
function hostageNear() {
  const h = G.hostage; if (!h || h.freed) return false;
  const dx = h.x - P.x, dz = h.z - P.z, d = Math.hypot(dx, dz); if (d > 2.2) return false;
  const a = Math.atan2(dx, -dz); let da = Math.abs(((a - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d < 0.9 || da < 0.5;
}
function interact() {
  if (!P.alive) return;
  if (hostageNear()) { freeHostage(); return; }
  const w = G.world, hit = w.findInteract(P.x, P.z, P.yaw, 3.4); if (!hit) return;
  if (hit.type === 'door') {
    const r = w.openDoor(hit.door, P.keys);
    if (r === 'locked_gold') { toast('需要金鑰匙', 'bad'); audio.sfx('locked'); }
    else if (r === 'locked_silver') { toast('需要銀鑰匙', 'bad'); audio.sfx('locked'); }
  } else if (hit.type === 'push') { w.push(hit.pw); }
  else if (hit.type === 'exit') {
    { const eb = exitBlock(); if (eb) { toast(eb, 'bad'); audio.sfx('locked'); return; } }
    if (G.levelIndex === LEVELS.length - 1 && !G.bossDead) { toast('統領還在城裡！先打倒他', 'bad'); audio.sfx('locked'); return; }
    finishLevel();
  }
}

// ======================= 關卡完成 / 結算 =======================
const fmtTime = (s) => { s = Math.floor(s); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
function stats() {
  const lv = G.lv;
  return { kills: G.kills, kTotal: lv.enemyCount, tr: G.treasure, tTotal: lv.treasure, sec: G.secrets, sTotal: lv.secrets, time: G.levelTime };
}
function finishLevel() {
  const s = stats(); let bonus = 0; const notes = [];
  if (s.kills >= s.kTotal) { bonus += 1000; notes.push('全部殲滅 +1000'); }
  if (s.tr >= s.tTotal && s.tTotal > 0) { bonus += 1000; notes.push('寶物全拿 +1000'); }
  if (s.sec >= s.sTotal && s.sTotal > 0) { bonus += 1000; notes.push('秘密全找到 +1000'); }
  const md = G.lv.cfg.mode;
  if (md === 'sneak' && !G.alarm) { bonus += 5000; notes.push('完美潛行 +5000'); }
  if (md === 'escape' && G.timeLeft > 0) { const b = Math.floor(G.timeLeft) * 20; bonus += b; notes.push(`剩餘時間 ${Math.floor(G.timeLeft)} 秒 +${b}`); }
  if (md === 'defense') { bonus += 3000; notes.push('守城成功 +3000'); }
  P.score += bonus; P.coins += Math.round(bonus * 0.25);
  const st = (s.kills >= s.kTotal * 0.9 ? 1 : 0) + (s.tTotal === 0 || s.tr >= s.tTotal * 0.7 ? 1 : 0) + (s.sTotal === 0 || s.sec >= s.sTotal ? 1 : 0);
  const sb = st * 500; P.score += sb; P.coins += Math.round(sb * 0.25);
  { const best = load().stars || {}; best[G.levelIndex] = Math.max(best[G.levelIndex] || 0, st); save({ stars: best }); }
  G.mode = 'sum'; audio.stop(0.3); audio.jingle('clear'); if (document.pointerLockElement) document.exitPointerLock();
  $('sum-t').textContent = `${lvLabel()}　${G.lv.cfg.name}　完成`;
  $('sum-rows').innerHTML = `<div class="row"><span>擊倒敵人</span><span>${s.kills} / ${s.kTotal}</span></div><div class="row"><span>找到寶物</span><span>${s.tr} / ${s.tTotal}</span></div><div class="row"><span>發現秘密</span><span>${s.sec} / ${s.sTotal}</span></div><div class="row"><span>花費時間</span><span>${fmtTime(s.time)}</span></div>${notes.map((n) => `<div class="row gold"><span>${n}</span><span></span></div>`).join('')}<div class="row"><span>目前分數</span><span>${P.score}</span></div>`;
  $('sum-rows').insertAdjacentHTML('afterbegin', `<div class="stars">${'★'.repeat(st)}<i>${'★'.repeat(3 - st)}</i></div><div class="stars-l">擊倒 9 成・寶物 7 成・秘密全找　各得一顆星${st ? `（星星獎勵 +${sb}）` : ''}</div>`);
  $('sum-h').textContent = G.levelIndex < LEVELS.length - 1 ? '按 Enter 前往下一關' : '按 Enter 繼續';
  if (G.endless) save({ endlessBest: Math.max(load().endlessBest || 0, G.endless.depth) });
  else save({ level: Math.min(LEVELS.length - 1, G.levelIndex + 1), score: P.score, coins: P.coins, upg: P.upg });
  showScreen('s-sum');
}
function victory() {
  G.mode = 'win'; audio.stop(0.5); audio.jingle('victory'); if (document.pointerLockElement) document.exitPointerLock();
  const s = stats();
  $('win-rows').innerHTML = `<div class="row"><span>擊倒敵人</span><span>${s.kills} / ${s.kTotal}</span></div><div class="row"><span>最終分數</span><span>${P.score}</span></div>`;
  save({ level: 0, score: 0, best: Math.max(load().best || 0, P.score) });
  showMenu('m-win', [{ label: '進入無盡模式', act: () => { hideScreens(); G.endless = { depth: 1 }; P.nades = Math.max(P.nades || 0, 2); startLevel(endlessPick(), false); } }, { label: '回主選單', act: toTitle }]);
  showScreen('s-win');
}

// ======================= 畫面 / 選單 =======================
const screens = ['s-title', 's-help', 's-pause', 's-sum', 's-shop', 's-dead', 's-win', 's-load'];
const raf2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
async function prefetch(theme, label) {
  showScreen('s-load'); $('load-t').textContent = label || '準備中…'; $('load-b').style.width = '0%';
  const th = THEMES[theme], names = new Set(['door', 'doorGold', 'doorSilver', 'exit']);
  const walk = (v) => { if (typeof v === 'string') names.add(v); else if (Array.isArray(v)) v.forEach(walk); };
  for (const k of ['walls', 'corridorWall', 'window', 'floors', 'corridorFloor', 'ceil', 'pillar']) walk(th[k]);
  const list = [...names]; await raf2();
  for (let i = 0; i < list.length; i++) { $('load-b').style.width = Math.round(i / list.length * 90) + '%'; await raf2(); try { getSet(list[i]); } catch (e) { /* 不是材質名稱 */ } }
  $('load-b').style.width = '95%'; await raf2();
}
function showScreen(id) { for (const s of screens) $(s).classList.toggle('on', s === id); setHudVisible(false); }
function hideScreens() { for (const s of screens) $(s).classList.remove('on'); }
function setHudVisible(v) { for (const id of ['hud', 'mini', 'wlist', 'cross', 'toasts', 'gun2d']) $(id).style.display = v ? '' : 'none'; if (!v) $('prompt').classList.remove('on'); }
let menuSel = {}, menuItems = {}, menuActive = null;
function showMenu(id, items) {
  const el = $(id); el.innerHTML = ''; menuItems[id] = items; menuSel[id] = 0; menuActive = id;
  items.forEach((it, i) => {
    const b = document.createElement('button'); b.className = 'btn' + (i === 0 ? ' sel' : ''); b.textContent = it.label;
    b.onmouseenter = () => { menuSel[id] = i; paintMenu(id); };
    b.onclick = () => { audio.init(); audio.sfx('ui_ok'); it.act(); };
    el.appendChild(b);
  });
}
function paintMenu(id) { [...$(id).children].forEach((b, i) => b.classList.toggle('sel', i === menuSel[id])); }
function menuKey(code) {
  const id = menuActive; if (!id || !menuItems[id]) return false;
  const n = menuItems[id].length;
  if (code === 'ArrowDown' || code === 'KeyS') { menuSel[id] = (menuSel[id] + 1) % n; paintMenu(id); audio.sfx('ui'); return true; }
  if (code === 'ArrowUp' || code === 'KeyW') { menuSel[id] = (menuSel[id] + n - 1) % n; paintMenu(id); audio.sfx('ui'); return true; }
  if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') { audio.sfx('ui_ok'); menuItems[id][menuSel[id]].act(); return true; }
  return false;
}

function toTitle() {
  G.mode = 'title'; audio.stop(0.4); loadWorld(0); populateTitle();
  const sv = load(); const items = [{ label: '開始新遊戲', act: () => diffMenu(0, 0) }];
  if (sv.level > 0) items.push({ label: `繼續遊戲（第 ${sv.level + 1} 關）`, act: () => diffMenu(sv.level, sv.score || 0) });
  items.push({ label: `無盡模式${sv.endlessBest ? `（最佳 第 ${sv.endlessBest} 層）` : ''}`, act: () => startEndless() });
  items.push({ label: '操作說明', act: () => { menuReturn = 'title'; showHelp(); } });
  showMenu('m-title', items); showScreen('s-title'); $('fade').style.opacity = 0;
  setTimeout(() => { audio.play('courtyard', 0.35, 0); }, 100);
}
let menuReturn = 'title';
function diffMenu(lvl, score) {
  const go = (d) => () => { settings.diff = d; save({ settings }); newGame(lvl, score); };
  showMenu('m-title', [{ label: '輕鬆（推薦）', act: go('easy') }, { label: '普通', act: go('normal') }, { label: '困難', act: go('hard') }, { label: '返回', act: () => toTitleMenu() }]);
  menuSel['m-title'] = settings.diff === 'normal' ? 1 : settings.diff === 'hard' ? 2 : 0; paintMenu('m-title');
}
function toTitleMenu() {
  const sv = load(); const items = [{ label: '開始新遊戲', act: () => diffMenu(0, 0) }];
  if (sv.level > 0) items.push({ label: `繼續遊戲（第 ${sv.level + 1} 關）`, act: () => diffMenu(sv.level, sv.score || 0) });
  items.push({ label: `無盡模式${sv.endlessBest ? `（最佳 第 ${sv.endlessBest} 層）` : ''}`, act: () => startEndless() });
  items.push({ label: '操作說明', act: () => { menuReturn = 'title'; showHelp(); } });
  showMenu('m-title', items);
}
function showHelp() { G.prevMode = G.mode; G.mode = 'help'; menuActive = 'help'; menuItems.help = [{ label: '返回', act: closeHelp }]; menuSel.help = 0; showScreen('s-help'); }
function closeHelp() { if (G.prevMode === 'title') { G.mode = 'title'; showScreen('s-title'); menuActive = 'm-title'; } else { G.mode = 'paused'; showScreen('s-pause'); menuActive = 'm-pause'; } }
function populateTitle() {
  // 標題背景：關卡 1 不放敵人與道具
  const lv = G.lv; P.x = (lv.start.x + 0.5) * CELL; P.z = (lv.start.z + 0.5) * CELL;
  G.titleYaw = 0.6;
}

function newGame(levelIdx, score) {
  const sv = load(); if (levelIdx > 0 && sv.level === levelIdx) { P.coins = sv.coins || 0; P.upg = { dmg: 0, run: 0, ...(sv.upg || {}) }; } else { P.coins = 0; P.upg = { dmg: 0, run: 0 }; }
  G.endless = null;
  audio.init(); applyLoadout(loadoutFor(levelIdx)); P.score = score; P.lives = 3; P.nades = 2;
  if (levelIdx > 0 && sv.level === levelIdx && sv.kit) { applyLoadout(sv.kit); P.lives = sv.kit.lives || 3; P.nades = sv.kit.nades ?? 2; P.hp = sv.kit.hp || 100; P.armor = sv.kit.armor || 0; }
  startLevel(levelIdx, true);
}
function lvLabel(i = G.levelIndex) { return G.endless ? `無盡 第 ${G.endless.depth} 層` : `第 ${i + 1} 關`; }
const ENDLESS_POOL = [0, 1, 2, 4, 5, 7, 8, 10, 11];
function endlessPick() { const d = G.endless.depth; G.endless.seed = 100000 + Math.floor(Math.random() * 900000); return d % 5 === 0 ? 12 : ENDLESS_POOL[Math.floor(Math.random() * ENDLESS_POOL.length)]; }
function startEndless() {
  const go = (d) => () => {
    settings.diff = d; save({ settings });
    audio.init(); applyLoadout(loadoutFor(12)); P.score = 0; P.lives = 3; P.nades = 3; P.coins = 0; P.upg = { dmg: 0, run: 0 };
    G.endless = { depth: 1 }; startLevel(endlessPick(), true);
  };
  showMenu('m-title', [{ label: '輕鬆', act: go('easy') }, { label: '普通', act: go('normal') }, { label: '困難', act: go('hard') }, { label: '返回', act: () => toTitleMenu() }]);
}
function endlessNext() { G.endless.depth++; startLevel(endlessPick(), false); }
function startLevel(i, fresh) {
  $('fade').style.opacity = 1;
  G.mode = 'loading'; audio.stop(0.4);
  setTimeout(async () => {
    await prefetch(LEVELS[i].theme, `${lvLabel(i)}　${LEVELS[i].name}`);
    loadWorld(i);
    $('load-b').style.width = '100%'; await raf2();
    G.snapshot = { weapons: { ...P.weapons }, mag: { ...P.mag }, ammo: { ...P.ammo }, hp: Math.max(P.hp, 60), armor: P.armor, cur: P.cur, nades: P.nades || 0 };
    P.hp = Math.max(P.hp, 60); P.ammo.bullets = Math.max(P.ammo.bullets, 40);
    G.snapshot.ammo = { ...P.ammo }; G.snapshot.hp = P.hp;
    if (!G.endless && i > 0) save({ level: i, score: P.score, coins: P.coins, upg: P.upg, kit: { ...G.snapshot, lives: P.lives, armor: P.armor } });
    G.mode = 'playing';
    populate(fresh);
    vm.show(P.cur); vm.next = null; vm.switchT = 1; vm.reloadT = 0;
    hideScreens(); setHudVisible(true);
    $('lvname').textContent = lvLabel(i); $('boss').classList.toggle('on', false);
    toast(`${lvLabel(i)}　${G.lv.cfg.name}`);
    if (i === 0 && fresh) setTimeout(() => toast('找到金色/銀色鑰匙，打開鎖住的門'), 600);
    audio.play(G.lv.cfg.theme, LEVELS[i].boss ? 0.5 : 0.22, MUSIC_FOR[i] ?? (i % 6));
    $('fade').style.opacity = 0;
    requestLock();
  }, 650);
}
function retryLevel() {
  const s = G.snapshot; applyLoadout(s); P.nades = s.nades ?? P.nades; startLevel(G.levelIndex, false);
}
// ======================= 商店 =======================
const PR = (n) => Math.round(n * diffK().price / 50) * 50;
const SHOP = [
  { id: 'ammo', nm: '補充子彈', ds: '+40 發（手槍、衝鋒槍）', price: () => PR(900), max: () => P.ammo.bullets >= AMMO_CAP.bullets, buy: () => { P.ammo.bullets = Math.min(AMMO_CAP.bullets, P.ammo.bullets + 40); } },
  { id: 'shells', nm: '補充散彈', ds: '+12 發', price: () => PR(900), why: () => !P.weapons.shotgun && '還沒有散彈槍', max: () => !P.weapons.shotgun || P.ammo.shells >= AMMO_CAP.shells, buy: () => { P.ammo.shells = Math.min(AMMO_CAP.shells, P.ammo.shells + 12); } },
  { id: 'rounds', nm: '步槍子彈', ds: '+10 發', price: () => PR(1200), why: () => !P.weapons.rifle && '還沒有步槍', max: () => !P.weapons.rifle || P.ammo.rounds >= AMMO_CAP.rounds, buy: () => { P.ammo.rounds = Math.min(AMMO_CAP.rounds, P.ammo.rounds + 10); } },
  { id: 'snipe', nm: '狙擊子彈', ds: '+5 發', price: () => PR(1800), why: () => !P.weapons.sniper && '還沒有狙擊槍', max: () => !P.weapons.sniper || P.ammo.snipe >= AMMO_CAP.snipe, buy: () => { P.ammo.snipe = Math.min(AMMO_CAP.snipe, P.ammo.snipe + 5); } },
  { id: 'nade', nm: '手榴彈 +2', ds: '最多帶 4 顆（按 G 丟）', price: () => PR(1500), max: () => (P.nades || 0) >= 4, buy: () => { P.nades = Math.min(4, (P.nades || 0) + 2); } },
  { id: 'armor', nm: '護甲 +50', ds: '最多 100', price: () => PR(1500), max: () => P.armor >= 100, buy: () => { P.armor = Math.min(100, P.armor + 50); } },
  { id: 'heal', nm: '體力 +50', ds: '最多 100', price: () => PR(1200), max: () => P.hp >= 100, buy: () => { P.hp = Math.min(100, P.hp + 50); } },
  { id: 'dmg', nm: () => `武器強化 Lv ${P.upg.dmg}/3`, ds: '所有武器傷害 +15%', price: () => PR([5000, 9000, 14000][P.upg.dmg] || 0), max: () => P.upg.dmg >= 3, buy: () => { P.upg.dmg++; } },
  { id: 'run', nm: () => `輕裝跑鞋 Lv ${P.upg.run}/3`, ds: '移動速度 +8%', price: () => PR([4000, 7000, 11000][P.upg.run] || 0), max: () => P.upg.run >= 3, buy: () => { P.upg.run++; } },
  { id: 'life', nm: '多一條命', ds: '最多 5 條', price: () => PR(8000), max: () => P.lives >= 5, buy: () => { P.lives++; } },
];
const SHOP_LIMIT = 2;
let shopSel = 0, shopChk = new Set(), shopBought = 0;
const fmt = (n) => Number(n).toLocaleString('en-US');
function shopTotal() { let t = 0; for (const i of shopChk) t += SHOP[i].price(); return t; }
function renderShop() {
  $('shop-coins').textContent = fmt(P.coins);
  $('shop-rows').innerHTML = SHOP.map((it, i) => {
    const mx = it.max(), pr = it.price(), nm = typeof it.nm === 'function' ? it.nm() : it.nm;
    return `<div class="srow${i === shopSel ? ' cur' : ''}${shopChk.has(i) ? ' on' : ''}${mx ? ' max' : ''}${!mx && pr > P.coins ? ' no' : ''}" data-i="${i}"><span class="chk"></span><span class="nm">${nm}<small>${mx ? ((it.why && it.why()) || '已達上限') : it.ds}</small></span><span class="pr">${mx ? '—' : fmt(pr)}</span></div>`;
  }).join('');
  $('shop-tot').textContent = `已選 ${shopChk.size} 項　合計 ${fmt(shopTotal())}　（還能買 ${SHOP_LIMIT - shopBought} 樣）`;
  document.querySelectorAll('#shop-rows .srow').forEach((el) => { el.onclick = () => { shopSel = +el.dataset.i; toggleShop(shopSel); }; });
}
function toggleShop(i) {
  if (SHOP[i].max()) { audio.sfx('locked'); return; }
  if (shopChk.has(i)) shopChk.delete(i); else shopChk.add(i);
  audio.sfx('ui'); renderShop();
}
function buyShop() {
  const sel = [...shopChk].filter((i) => !SHOP[i].max()); if (!sel.length) return false;
  if (shopBought + sel.length > SHOP_LIMIT) { audio.sfx('locked'); toast(`每次補給最多買 ${SHOP_LIMIT} 樣`, 'bad'); return true; }
  // 同一個強化只買一次；依序檢查是否買得起
  const total = sel.reduce((a, i) => a + SHOP[i].price(), 0);
  if (total > P.coins) { audio.sfx('locked'); toast('金幣不夠', 'bad'); renderShop(); return true; }
  for (const i of sel) { const it = SHOP[i]; P.coins -= it.price(); it.buy(); shopBought++; }
  shopChk.clear(); audio.sfx('treasure'); save({ coins: P.coins, upg: P.upg }); renderShop(); return true;
}
function openShop() {
  G.mode = 'shop'; shopSel = 0; shopChk = new Set(); shopBought = 0; renderShop(); showScreen('s-shop');
  $('shop-buy').onclick = () => buyShop(); $('shop-go').onclick = () => closeShop();
}
function closeShop() { hideScreens(); nextLevel(); }
function shopKey(c) {
  if (c === 'ArrowDown') { shopSel = (shopSel + 1) % SHOP.length; audio.sfx('ui'); renderShop(); }
  else if (c === 'ArrowUp') { shopSel = (shopSel + SHOP.length - 1) % SHOP.length; audio.sfx('ui'); renderShop(); }
  else if (c === 'Space') toggleShop(shopSel);
  else if (c === 'Enter' || c === 'NumpadEnter') { if (!buyShop()) closeShop(); }
}
function nextLevel() {
  if (G.endless) { endlessNext(); return; }
  if (G.levelIndex >= LEVELS.length - 1) { victory(); return; }
  startLevel(G.levelIndex + 1, false);
}

function pauseGame() {
  setScope(false);
  if (G.mode !== 'playing') return;
  G.mode = 'paused'; if (document.pointerLockElement) document.exitPointerLock();
  $('r-music').value = settings.music; $('r-sfx').value = settings.sfx; $('r-sens').value = settings.sens;
  for (const k of ['music', 'sfx', 'sens']) $('v-' + k).textContent = settings[k];
  paintQuality(); paintDiff();
  showMenu('m-pause', [{ label: '繼續遊戲', act: resumeGame }, { label: '重玩本關', act: () => { retryLevel(); } }, { label: '操作說明', act: () => { G.prevMode = 'paused'; showHelp(); } }, { label: '回主選單', act: toTitle }]);
  showScreen('s-pause'); $('hud').style.display = '';
}
function resumeGame() { if (G.mode !== 'paused') return; G.mode = 'playing'; hideScreens(); setHudVisible(true); requestLock(); }
function requestLock() {
  let p; try { p = canvas.requestPointerLock && canvas.requestPointerLock(); } catch (e) { /* ignore */ }
  if (p && p.catch) p.catch(() => { if (G.mode === 'playing' && !navigator.webdriver) pauseGame(); });
}
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === canvas;
  if (G.locked) $('click').classList.remove('on');
  else if (G.mode === 'playing') pauseGame();
});
$('click').addEventListener('click', () => { requestLock(); });
$('s-help').querySelector('.btn').addEventListener('click', () => closeHelp());

// 設定
const sv = { music: 'r-music', sfx: 'r-sfx', sens: 'r-sens' };
for (const k in sv) $(sv[k]).addEventListener('input', (e) => {
  settings[k] = Number(e.target.value); $('v-' + k).textContent = settings[k];
  applyVol(); save({ settings });
});
function paintDiff() { [...$('seg-d').children].forEach((b) => b.classList.toggle('on', b.dataset.d === settings.diff)); }
function paintQuality() { [...$('seg-q').children].forEach((b) => b.classList.toggle('on', b.dataset.q === settings.quality)); }
$('seg-d').addEventListener('click', (e) => { const d = e.target.dataset && e.target.dataset.d; if (!d) return; settings.diff = d; paintDiff(); save({ settings }); });
$('seg-q').addEventListener('click', (e) => { const q = e.target.dataset && e.target.dataset.q; if (!q) return; settings.quality = q; eng.setQuality(q); paintQuality(); save({ settings }); if (G.world) G.world.applyQuality(q); });

// ======================= 輸入 =======================
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) { toggleMusic(); return; }
  if (e.repeat && !['ArrowDown', 'ArrowUp'].includes(e.code)) { if (G.mode === 'playing') e.preventDefault(); return; }
  audio.init();
  const c = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c)) e.preventDefault();
  if (G.mode === 'title') { menuKey(c); return; }
  if (G.mode === 'help') { if (c === 'Enter' || c === 'Escape' || c === 'Space' || c === 'Backspace') closeHelp(); return; }
  if (G.mode === 'sum') { if (c === 'Enter' || c === 'Space') { if (!G.endless && G.levelIndex >= LEVELS.length - 1) { hideScreens(); nextLevel(); } else openShop(); } return; }
  if (G.mode === 'shop') { shopKey(c); return; }
  if (G.mode === 'win') { menuKey(c); return; }
  if (G.mode === 'dead') { if (c === 'Enter' || c === 'Space') retryLevel(); else menuKey(c); return; }
  if (G.mode === 'paused') { if (c === 'Escape') resumeGame(); else menuKey(c); return; }
  if (G.mode !== 'playing') return;
  keys.add(c);
  if (c === 'Escape') { pauseGame(); return; }
  if (c === 'KeyE' || c === 'Space') interact();
  if (c === 'KeyR') startReload();
  if (c === 'KeyG' && !e.repeat && P.alive && (P.nades || 0) > 0 && !G.nadeCharge) G.nadeCharge = 0.001;
  if (c === 'KeyM' || c === 'Tab') toggleMap();
  if (c === 'KeyF') mouseDown = true;
  if (c.startsWith('Digit')) { const n = Number(c.slice(5)); const id = WEAPON_ORDER[n - 1]; if (id) switchWeapon(id); }
  if (c === 'KeyQ') cycleWeapon(-1);
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyG' && G.nadeCharge) throwNade(); if (e.code === 'KeyF') mouseDown = false; });
window.addEventListener('blur', () => { keys.clear(); mouseDown = false; if (G.mode === 'playing') pauseGame(); });
canvas.addEventListener('mousedown', (e) => { audio.init(); if (G.mode === 'playing') { if (!G.locked) { requestLock(); return; } if (e.button === 0) mouseDown = true; if (e.button === 2 && P.cur === 'sniper' && P.reload <= 0) setScope(!P.scoped); } });
window.addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; });
document.addEventListener('mousemove', (e) => {
  if (G.mode !== 'playing' || !G.locked) return;
  const k = 0.0022 * settings.sens / 100 * (P.scoped ? 0.28 : 1);
  P.yaw += e.movementX * k; P.pitch -= e.movementY * k;
});
window.addEventListener('wheel', (e) => { if (G.mode === 'playing') { e.preventDefault(); cycleWeapon(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
window.addEventListener('contextmenu', (e) => e.preventDefault());

// ======================= 地圖 =======================
let mapOn = false;
function toggleMap() { mapOn = !mapOn; $('map').classList.toggle('on', mapOn); if (mapOn) { $('mapt').textContent = `${lvLabel()}　${G.lv.cfg.name}`; drawMap(ui.mapc, false); } }
function markSeen() {
  const w = G.world, W = w.W, gx = Math.floor(P.x / CELL), gz = Math.floor(P.z / CELL), R = 7;
  for (let z = gz - R; z <= gz + R; z++) for (let x = gx - R; x <= gx + R; x++) {
    if (!w.inb(x, z)) continue;
    if (w.cells[z * W + x] === 1 && !w.solidCell(x, z)) { /* 隱藏牆保持牆樣 */ }
    const cx = (x + 0.5) * CELL, cz = (z + 0.5) * CELL;
    if (w.cells[z * W + x] === 1) { // 牆：只要鄰近可見的地板被看到
      let vis = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (w.inb(nx, nz) && G.mapSeen[nz * W + nx] === 1 && w.cells[nz * W + nx] === 0) vis = true; }
      if (vis && (x - gx) ** 2 + (z - gz) ** 2 < R * R) G.mapSeen[z * W + x] = 1;
    } else if ((x - gx) ** 2 + (z - gz) ** 2 <= R * R && w.los(P.x, P.z, cx, cz)) G.mapSeen[z * W + x] = 1;
  }
}
function drawMap(cv, mini) {
  const w = G.world, lv = G.lv, W = w.W, H = w.H, c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  let x0 = 0, z0 = 0, vw = W, vh = H;
  if (mini) { const R = 10, gx = Math.floor(P.x / CELL), gz = Math.floor(P.z / CELL); x0 = gx - R; z0 = gz - R; vw = vh = R * 2 + 1; }
  const cs = Math.floor(Math.min(cv.width / vw, cv.height / vh));
  const ox = Math.floor((cv.width - cs * vw) / 2), oy = Math.floor((cv.height - cs * vh) / 2);
  for (let z = 0; z < vh; z++) for (let x = 0; x < vw; x++) {
    const gx = x0 + x, gz = z0 + z; if (!w.inb(gx, gz)) continue; const i = gz * W + gx; if (!G.mapSeen[i]) continue;
    const solid = w.cells[i] === 1; const door = w.doorAt.get(i);
    c.fillStyle = door ? (door.kind === 'gold' ? '#e8c040' : door.kind === 'silver' ? '#c8d8f0' : '#9a6a30') : solid ? '#6a6258' : '#2c241c';
    if (lv.exit.x === gx && lv.exit.z === gz) c.fillStyle = '#4ad06a';
    c.fillRect(ox + x * cs, oy + z * cs, cs, cs);
    if (!solid && !door) { c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(ox + x * cs, oy + z * cs, cs - 1, cs - 1); }
  }
  // 已看過區域的寶物、鑰匙、道具
  for (const it of G.items) {
    if (it.taken || !it.obj) continue; const gx = Math.floor(it.x / CELL), gz = Math.floor(it.z / CELL);
    if (!w.inb(gx, gz) || !G.mapSeen[gz * W + gx] || gx < x0 || gz < z0 || gx >= x0 + vw || gz >= z0 + vh) continue;
    c.fillStyle = it.type === 'key_gold' ? '#ffd040' : it.type === 'key_silver' ? '#d8e8ff' : it.type === 'treasure' ? '#ffb020' : null;
    if (!c.fillStyle || c.fillStyle === '#000000') continue;
    c.beginPath(); c.arc(ox + (it.x / CELL - x0) * cs, oy + (it.z / CELL - z0) * cs, Math.max(2, cs * (it.type.startsWith('key') ? 0.45 : 0.3)), 0, 6.283); c.fill();
  }
  // 玩家
  const px = ox + (P.x / CELL - x0) * cs, pz = oy + (P.z / CELL - z0) * cs;
  c.save(); c.translate(px, pz); c.rotate(P.yaw); c.fillStyle = '#ff5a3a'; c.beginPath(); c.moveTo(0, -cs * 0.9); c.lineTo(cs * 0.6, cs * 0.6); c.lineTo(0, cs * 0.25); c.lineTo(-cs * 0.6, cs * 0.6); c.closePath(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); c.restore();
}

// ======================= HUD 更新 =======================
const lastHud = {};
function setTxt(id, v, key = id) { if (lastHud[key] !== v) { lastHud[key] = v; $(id).textContent = v; } }
function updateHud(dt) {
  setTxt('hp', Math.ceil(P.hp)); $('hp').classList.toggle('low', P.hp > 0 && P.hp <= 25);
  setTxt('ar', Math.ceil(P.armor));
  const W = WEAPONS[P.cur]; setTxt('wname', W.name, 'wn');
  const am = W.melee ? '—' : `${P.mag[P.cur]}`; const rs = W.melee ? '' : ` / ${P.ammo[W.ammo]}`;
  const key = am + rs + (P.reload > 0 ? 'r' : ''); if (lastHud.ammo !== key) { lastHud.ammo = key; $('ammo').innerHTML = `${am}<span style="font-size:.5em;color:#bba773">${rs}${P.reload > 0 ? '　換彈中' : ''}</span>`; $('ammo').classList.toggle('low', !W.melee && P.mag[P.cur] === 0 && P.ammo[W.ammo] === 0); }
  if (lastHud.cur !== P.cur) { lastHud.cur = P.cur; refreshWeaponList(); }
  setTxt('lives', P.lives); setTxt('score', P.score); setTxt('kills', `${G.kills}/${G.lv ? G.lv.enemyCount : 0}`);
  $('kg').classList.toggle('on', P.keys.gold); $('ks').classList.toggle('on', P.keys.silver);
  // 臉
  P.lookT -= dt; if (P.lookT <= 0) { P.lookT = 0.8 + Math.random() * 1.8; P.look = [-1, 0, 0, 1][Math.floor(Math.random() * 4)]; }
  if (P.moodT > 0) { P.moodT -= dt; if (P.moodT <= 0 && P.alive) P.mood = 'normal'; }
  const fc = ui.face, hpf = Math.max(0, P.hp / 100);
  const fk = !P.alive || P.mood === 'dead' ? 'dead' : hpf < 0.6 ? 'bad' : 'ok';
  if (fc.dataset.k !== fk) { fc.dataset.k = fk; fc.src = FACES[fk]; }
  fc.className = P.mood === 'hurt' ? 'hurt' : '';
  fc.style.filter = P.mood === 'hurt' ? '' : (fk === 'bad' && hpf < 0.3) ? 'drop-shadow(0 0 10px rgba(255,60,40,.7))' : '';
  $('hpbar').style.width = (hpf * 100) + '%'; $('arbar').style.width = Math.min(100, P.armor) + '%';
  gun2d();
}
const GD = { pistol: [0.94, 0.34], smg: [0.86, 0.51], shotgun: [0.8, 0.6], rifle: [0.95, 0.32], knife: [0.6, 0.8] };
let gunCur = '';
function gun2d() {
  const a = vm.anim, show = !!a && P.alive;
  const root = $('gun2d'); if (root.style.visibility !== (show ? 'visible' : 'hidden')) root.style.visibility = show ? 'visible' : 'hidden';
  if (!show) return;
  if (a.cur !== gunCur) { if (gunCur) $('g2-' + gunCur).classList.remove('on'); gunCur = a.cur; $('g2-' + gunCur).classList.add('on'); }
  const el = $('g2-' + gunCur), H = innerHeight, K = H * 2.3, d = GUNCFG[gunCur].d || GD[gunCur];
  let x = a.dx * K, y = -a.dy * K, rot = -a.rz * 30;
  // 後座力：沿槍管往後退並微微上抬
  const rc = a.k * H * (gunCur === 'shotgun' ? 0.05 : gunCur === 'rifle' ? 0.04 : 0.03);
  x += d[0] * rc; y += d[1] * rc; rot -= a.k * (gunCur === 'shotgun' ? 2.6 : 1.6);
  if (a.pump >= 0.25 && a.pump < 0.7 && gunCur === 'shotgun') { const p = Math.sin((a.pump - 0.25) / 0.45 * Math.PI); x += p * H * 0.04; y += p * H * 0.05; }
  if (gunCur === 'knife') { const e = a.swing; x -= e * H * 0.3; y -= e * H * 0.2; rot -= e * 30; }
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(rot + (GUNCFG[gunCur].rot || 0)).toFixed(2)}deg)`;
  const fl = el.querySelector('.fl'); if (fl) fl.style.opacity = a.flash ? (0.85 + Math.random() * 0.15) : 0;
}
let prompt = '';
function updatePrompt() {
  let t = '';
  if (G.mode === 'playing' && P.alive) {
    const h = G.world.findInteract(P.x, P.z, P.yaw, 3.0);
    if (hostageNear()) t = '按 <kbd>E</kbd> 解開繩子，救出人質';
    else if (h) {
      if (h.type === 'door') { const d = h.door; t = d.kind === 'gold' && !P.keys.gold ? '需要 金鑰匙' : d.kind === 'silver' && !P.keys.silver ? '需要 銀鑰匙' : '按 <kbd>E</kbd> 開門'; }
      else if (h.type === 'exit') t = exitBlock() ? exitBlock().replace('！', '').replace('還有人質沒救出來', '先救出人質') : G.levelIndex === LEVELS.length - 1 && !G.bossDead ? '先打倒統領' : '按 <kbd>E</kbd> 搭電梯離開';
    }
  }
  if (t !== prompt) { prompt = t; const el = $('prompt'); el.innerHTML = t; el.classList.toggle('on', !!t); }
}

// ======================= 主迴圈 =======================
let lowT = 0;
function autoQuality() {
  const q = settings.quality === 'high' ? 'mid' : 'low';
  settings.quality = q; eng.setQuality(q); paintQuality(); save({ settings }); lowT = 0;
  if (G.world) G.world.applyQuality(q);
  toast(`畫面有點卡，已自動改成「${q === 'mid' ? '中' : '低'}」畫質（可在暫停選單調回）`);
}
let last = performance.now(), fpsEma = 1 / 60, slowT = 0, titleT = 0, musicT = 0, mapT = 0, bossShown = false;
function frame(now, dtOv) {
  if (dtOv === undefined) { requestAnimationFrame(frame); if (G.manual) return; }
  const rawDt = dtOv !== undefined ? dtOv : Math.min(0.5, (now - last) / 1000);
  let dt = Math.min(0.05, rawDt); last = now; G.time += dt;
  fpsEma += (rawDt - fpsEma) * 0.05;
  slowT += rawDt; if (slowT > 2) { slowT = 0; if (fpsEma > 1 / 30 && eng.scale > 0.56 && (G.mode === 'playing' || G.mode === 'title')) eng.setScale(eng.scale - 0.12);
    if (G.mode === 'playing' && fpsEma > 1 / 40 && settings.quality !== 'low') { lowT += 2; if (lowT >= 6) autoQuality(); } else lowT = 0; }
  if (G.mode === 'loading') return;
  const w = G.world; if (!w || (!G.enemies && G.mode !== 'title' && G.mode !== 'help')) { eng.composer.render(); return; }
  const g = eng.grade.uniforms;
  if (G.mode === 'title' || G.mode === 'help' && G.prevMode === 'title') {
    titleT += dt; G.titleYaw += dt * 0.12;
    camera.position.set(P.x, EYE, P.z); camera.rotation.set(-0.02, -G.titleYaw, 0);
    w.update(dt, camera); w.updateDoors(dt, []);
    audio.setListener(P.x, P.z, G.titleYaw);
  } else if (G.mode === 'playing' || G.mode === 'dying' || G.mode === 'paused' || G.mode === 'sum' || G.mode === 'win' || G.mode === 'dead' || G.mode === 'help') {
    const run = G.mode === 'playing' || G.mode === 'dying';
    if (G.mode === 'playing') {
      G.levelTime += dt;
      updatePlayer(dt);
      P.cd = Math.max(0, P.cd - dt); updateReload(dt);
      if (P.meleeT > 0) { P.meleeT -= dt; if (P.meleeT <= 0) meleeStrike(); }
      if ((mouseDown) && (WEAPONS[P.cur].auto || !P.fireLatch)) { if (fire() && !WEAPONS[P.cur].auto) P.fireLatch = true; }
      if (!mouseDown) P.fireLatch = false;
      updateItems(dt); updateHostage(dt); updateScope(dt); if (G.traps) G.traps.update(dt); if (G.breakables) G.breakables.update(dt); if (G.nades) G.nades.update(dt); updateNadeHud(dt); updateBuffs(dt); updateMode(dt); updateAmbush();
      updatePrompt();
      mapT -= dt; if (mapT <= 0) { mapT = 0.2; markSeen(); if (mapOn) drawMap(ui.mapc, false); }
      musicT -= dt;
      if (musicT <= 0) { musicT = 0.5; let danger = 0; for (const e of G.enemies.list) if (!e.dead && (e.state === 'chase' || e.state === 'attack') && Math.hypot(e.x - P.x, e.z - P.z) < 28) danger = Math.max(danger, e.boss ? 1 : 0.85); const base = LEVELS[G.levelIndex].boss ? 0.5 : 0.2; audio.setIntensity(Math.max(base, danger)); }
      if (G.bossDead) { G.winT -= dt; if (G.winT <= 0) { G.bossDead = false; finishLevel(); } }
    }
    if (G.mode === 'dying') { G.deadT += dt; if (G.deadT > 1.7) { G.mode = 'dead'; P.lives--; const over = P.lives < 0; $('dead-t').textContent = over ? '遊戲結束' : '你倒下了'; $('dead-s').textContent = over ? '三條命都用完了' : `還剩 ${P.lives} 條命`; showMenu('m-dead', over ? [{ label: '從第 1 關重來', act: () => newGame(0, 0) }, { label: '回主選單', act: toTitle }] : [{ label: '再試一次', act: retryLevel }, { label: '回主選單', act: toTitle }]); showScreen('s-dead'); setHudVisible(false); } }
    if (G.mode !== 'help' && G.mode !== 'paused') {
      G.enemies.update(dt, { x: P.x, z: P.z, alive: P.alive, moving: P.moving, firing: P.firing });
      w.updateDoors(dt, [{ x: P.x, z: P.z }, ...G.enemies.list.filter((e) => !e.dead)]);
      w.update(dt, camera);
    }
    // 攝影機
    P.shake = Math.max(0, P.shake - dt * 3.2); P.hurtFlash = Math.max(0, P.hurtFlash - dt * 1.6); P.flash = Math.max(0, P.flash - dt * 2.6);
    const bobY = P.moving ? Math.sin(P.bob) * 0.045 : Math.sin(P.bob) * 0.006;
    let cy = EYE + bobY, roll = P.moving ? Math.sin(P.bob * 0.5) * 0.004 : 0;
    let pitch = P.pitch;
    if (G.mode === 'dying' || G.mode === 'dead') { const k = Math.min(1, G.deadT / 0.9); cy = EYE - k * 1.1; roll = k * 0.7; pitch = P.pitch * (1 - k) + 0.25 * k; }
    camera.position.set(P.x + (Math.random() - 0.5) * P.shake * 0.03, cy + (Math.random() - 0.5) * P.shake * 0.03, P.z);
    camera.rotation.set(pitch + (Math.random() - 0.5) * P.shake * 0.01, -P.yaw, roll);
    vm.update(dt, P.moving, 1);
    updateFx(dt);
    audio.setListener(P.x, P.z, P.yaw);
    // HUD
    if (G.mode === 'playing' || G.mode === 'dying') updateHud(dt);
    if (G.mode === 'playing') drawMap(ui.mini, true);
    // Boss bar
    const boss = G.enemies.list.find((e) => e.boss);
    const showBoss = !!boss && !boss.dead && boss.state !== 'idle';
    if (showBoss !== bossShown) { bossShown = showBoss; $('boss').classList.toggle('on', showBoss); if (boss) $('boss').querySelector('.nm').textContent = boss.bossName || '城堡統領'; }
    if (boss && showBoss) $('boss').querySelector('.bar div').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
  }
  g.hurt.value = P.hurtFlash * (G.mode === 'title' ? 0 : 1); g.flash.value.set(P.flash * 0.22, P.flash * 0.17, P.flash * 0.05); g.time.value = G.time % 100;
  vm.root.visible = G.mode === 'playing' || G.mode === 'paused' || G.mode === 'sum';
  vm.light.visible = vm.root.visible;
  if (!(dtOv !== undefined && G.noRender)) eng.composer.render();
}

// 啟動
G.mode = 'loading';
requestAnimationFrame(frame);
(async () => { showScreen('s-load'); await loadPhotos(); await prefetch('courtyard', '載入中…'); toTitle(); })();

// 測試／除錯接口
window.__g = { startEndless, endlessNext, throwNade, openShop, freeHostage, step: (dt) => frame(performance.now(), dt), G, P, keys, camera, eng, vm, fire, interact, startLevel, newGame, toTitle, pauseGame, switchWeapon, finishLevel, victory, damagePlayer, audio, WEAPONS, TYPES, settings, drawMap };
