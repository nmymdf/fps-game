// 手榴彈：玩家按 G（按住越久丟越遠），軍官也會丟
import * as THREE from 'three';
import { sprites } from './textures.js';

const bodyGeo = new THREE.SphereGeometry(0.13, 12, 10);
const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a4a2a, roughness: 0.6, metalness: 0.4 });
const capMat = new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.4, metalness: 0.8 });

export class Grenades {
  // H: { P, world, enemies(), traps(), breakables(), hurtPlayer(d,x,z), sfx(n,x,z), fx(x,y,z,k,n), noise(x,z,r), shake(v) }
  constructor(group, H) { this.group = group; this.H = H; this.list = []; this.blasts = []; }

  throw(x, y, z, vx, vy, vz, enemy = false) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, bodyMat); b.scale.set(1, 1.25, 1); g.add(b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), capMat); c.position.y = 0.17; g.add(c);
    const lev = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.04), capMat); lev.position.set(0.08, 0.1, 0); lev.rotation.z = -0.3; g.add(lev);
    g.position.set(x, y, z); this.group.add(g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.3, 40), new THREE.MeshBasicMaterial({ color: 0xff2a10, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; this.group.add(ring);
    this.list.push({ g, ring, x, y, z, vx, vy, vz, fuse: enemy ? 2.6 : 2.4, enemy, spin: (Math.random() - 0.5) * 14 });
    this.H.sfx('throw', x, z);
  }

  explode(n) {
    const H = this.H, P = H.P, R = 5;
    this.group.remove(n.g, n.ring);
    H.sfx('explode', n.x, n.z); H.noise(n.x, n.z, 28);
    const fb = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprites().glow, color: 0xff8a30, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    fb.position.set(n.x, 0.9, n.z); this.group.add(fb); this.blasts.push({ s: fb, life: 0 });
    H.fx(n.x, 0.6, n.z, 'spark', 18); H.fx(n.x, 0.8, n.z, 'smoke', 12); H.fx(n.x, 0.3, n.z, 'dust', 6);
    const W = H.world();
    const en = H.enemies();
    if (en) for (const e of en.list) {
      if (e.dead) continue; const d = Math.hypot(e.x - n.x, e.z - n.z);
      if (d < R && W.los(n.x, n.z, e.x, e.z)) en.hurt(e, Math.round(120 * (1 - d / R) + 20), false);
    }
    const dp = Math.hypot(P.x - n.x, P.z - n.z);
    if (P.alive && dp < R && W.los(n.x, n.z, P.x, P.z)) { H.hurtPlayer(Math.round((n.enemy ? 38 : 50) * (1 - dp / R) + 6), n.x, n.z); }
    if (dp < 12) H.shake(dp < R ? 1.4 : 0.6);
    const tr = H.traps(); if (tr) for (const b of tr.barrels) if (!b.dead && b.fuse < 0 && Math.hypot(b.x - n.x, b.z - n.z) < R) b.fuse = 0.1;
    const bk = H.breakables(); if (bk) for (const b of bk.list) if (!b.broken && Math.hypot(b.x - n.x, b.z - n.z) < R * 0.8) bk.breakObj(b);
  }

  update(dt) {
    const W = this.H.world(), P = this.H.P;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i];
      n.fuse -= dt;
      if (n.fuse <= 0) { this.explode(n); this.list.splice(i, 1); continue; }
      n.vy -= 14 * dt;
      let nx = n.x + n.vx * dt, nz = n.z + n.vz * dt, ny = n.y + n.vy * dt;
      if (W.collides(nx, n.z, 0.14)) { n.vx *= -0.45; nx = n.x; this.H.sfx('tink', n.x, n.z); }
      if (W.collides(n.x, nz, 0.14)) { n.vz *= -0.45; nz = n.z; }
      if (ny < 0.14) { ny = 0.14; if (Math.abs(n.vy) > 1.5) this.H.sfx('tink', n.x, n.z); n.vy = -n.vy * 0.35; n.vx *= 0.6; n.vz *= 0.6; if (Math.abs(n.vy) < 0.8) n.vy = 0; }
      n.x = nx; n.z = nz; n.y = ny;
      n.g.position.set(n.x, n.y, n.z); n.g.rotation.z += n.spin * dt; n.spin *= 0.98;
      n.ring.position.x = n.x; n.ring.position.z = n.z;
      const near = Math.hypot(P.x - n.x, P.z - n.z) < 9;
      n.ring.material.opacity = (n.y < 0.5 && near) ? 0.35 + 0.35 * Math.abs(Math.sin(n.fuse * (n.fuse < 1 ? 18 : 9))) : 0;
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i]; b.life += dt; const k = b.life / 0.5;
      if (k >= 1) { this.group.remove(b.s); this.blasts.splice(i, 1); continue; }
      b.s.scale.setScalar(2 + k * 8); b.s.material.opacity = 1 - k * k;
    }
  }
}
