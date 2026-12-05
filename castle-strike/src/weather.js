// 天氣粒子：雨、雪、火星、孢子；跟著鏡頭移動
import * as THREE from 'three';
import { sprites } from './textures.js';

const BOX = 26, HY = 9;

export class Weather {
  constructor(group, kind, color) {
    this.kind = kind; this.group = group; this.t = 0;
    if (kind === 'rain') this.makeRain();
    else if (kind === 'snow') this.makePoints(1400, 0.09, 0xf2f6ff, 0.85, false);
    else if (kind === 'embers') this.makePoints(260, 0.12, 0xff8a30, 0.9, true);
    else if (kind === 'spores') this.makePoints(420, 0.07, color ?? 0x9adf6a, 0.55, true);
    else if (kind === 'dust') this.makePoints(360, 0.05, color ?? 0xffd8a0, 0.45, true);
  }
  makeRain() {
    const N = 1600, pos = new Float32Array(N * 6);
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * BOX; this.drops[i * 3 + 1] = Math.random() * HY; this.drops[i * 3 + 2] = (Math.random() - 0.5) * BOX; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa8bcdc, transparent: true, opacity: 0.42, depthWrite: false }));
    this.obj.frustumCulled = false; this.group.add(this.obj); this.N = N;
  }
  makePoints(N, size, color, op, additive) {
    const pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * BOX; pos[i * 3 + 1] = Math.random() * HY; pos[i * 3 + 2] = (Math.random() - 0.5) * BOX;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.4; this.vel[i * 3 + 1] = this.kind === 'snow' ? -(0.6 + Math.random() * 0.6) : (0.15 + Math.random() * 0.5); this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ size, color, transparent: true, opacity: op, depthWrite: false, map: sprites().glow, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.obj = new THREE.Points(g, m); this.obj.frustumCulled = false; this.group.add(this.obj); this.N = N; this.local = pos;
  }
  update(dt, cam) {
    if (!this.obj) return;
    this.t += dt;
    const cx = cam.position.x, cz = cam.position.z, wrap = (v, c) => { const d = v - c; return d > BOX / 2 ? v - BOX : d < -BOX / 2 ? v + BOX : v; };
    if (this.kind === 'rain') {
      const a = this.obj.geometry.attributes.position.array, d = this.drops, wind = 1.2;
      for (let i = 0; i < this.N; i++) {
        let x = d[i * 3], y = d[i * 3 + 1] - dt * 16, z = d[i * 3 + 2];
        x += wind * dt; if (y < 0) { y += HY; }
        x = wrap(x + cx, cx) - cx; z = wrap(z + cz, cz) - cz;
        d[i * 3] = x; d[i * 3 + 1] = y; d[i * 3 + 2] = z;
        const wx = x + cx, wz = z + cz;
        a[i * 6] = wx; a[i * 6 + 1] = y; a[i * 6 + 2] = wz; a[i * 6 + 3] = wx - wind * 0.04; a[i * 6 + 4] = y + 0.55; a[i * 6 + 5] = wz;
      }
      this.obj.geometry.attributes.position.needsUpdate = true;
      return;
    }
    const p = this.local, v = this.vel;
    for (let i = 0; i < this.N; i++) {
      let x = p[i * 3] + (v[i * 3] + Math.sin(this.t * 0.7 + i) * 0.25) * dt, y = p[i * 3 + 1] + v[i * 3 + 1] * dt, z = p[i * 3 + 2] + v[i * 3 + 2] * dt;
      if (y < 0) y += HY; if (y > HY) y -= HY;
      p[i * 3] = wrap(x, cx); p[i * 3 + 1] = y; p[i * 3 + 2] = wrap(z, cz);
    }
    this.obj.geometry.attributes.position.needsUpdate = true;
  }
}
