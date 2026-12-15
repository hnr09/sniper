// 파티클 효과: 나뭇조각, 모래, 불꽃, 먼지, 총구 화염, 탄도선
import * as THREE from 'three';
import { dotTex, smokeTex } from './textures.js';

export class FX {
  constructor(scene) {
    this.scene = scene; this.parts = [];
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.m = {
      wood: new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.9 }),
      woodL: new THREE.MeshStandardMaterial({ color: 0xf3d6a6, roughness: 0.9 }),
      sand: new THREE.MeshStandardMaterial({ color: 0xe6cf98, roughness: 1 }),
    };
    this.spark = new THREE.SpriteMaterial({ map: dotTex(), color: 0xffd27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.smoke = smokeTex();
  }
  add(obj, o) { this.scene.add(obj); this.parts.push({ obj, ...o, age: 0 }); }

  chunk(mat, pos, vel, size, life = 2.2) {
    const m = new THREE.Mesh(this.box, mat); m.position.copy(pos.clone()); m.scale.set(...size); m.castShadow = false;
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.add(m, { vel, life, grav: 9.8, spin: new THREE.Vector3((Math.random() - 0.5) * 25, (Math.random() - 0.5) * 25, (Math.random() - 0.5) * 25), floor: true });
  }
  puff(pos, color, size, life, vel = new THREE.Vector3(), grow = 2.5, opacity = 0.7) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smoke, color, transparent: true, depthWrite: false, opacity }));
    s.position.copy(pos); s.scale.setScalar(size); s.material.rotation = Math.random() * 6;
    this.add(s, { vel, life, grow, fade: opacity, grav: -0.2 });
  }
  glow(pos, color, size, life, vel = new THREE.Vector3(), grav = 0) {
    const s = new THREE.Sprite(this.spark.clone()); s.material.color.set(color);
    s.position.copy(pos); s.scale.setScalar(size);
    this.add(s, { vel, life, grav, fade: 1, shrink: true });
  }

  splinters(P, D, n = 20) {
    for (let i = 0; i < n; i++) {
      const v = D.clone().multiplyScalar(3 + Math.random() * 6).add(new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5));
      if (Math.random() < 0.3) v.multiplyScalar(-0.5); // 맞은 면 쪽으로도 튄다
      const l = 0.04 + Math.random() * 0.16;
      this.chunk(Math.random() < 0.5 ? this.m.wood : this.m.woodL, P, v, [0.015 + Math.random() * 0.02, l, 0.012]);
    }
    for (let i = 0; i < 2; i++) this.puff(P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0)), 0xe8d3b0, 0.4, 1.1, D.clone().multiplyScalar(0.6 + Math.random()));
  }
  sand(P, D, k = 1) {
    for (let i = 0; i < Math.round(14 * k); i++) {
      const v = D.clone().multiplyScalar(1 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3.5, (Math.random() - 0.5) * 4));
      const s = 0.02 + Math.random() * 0.03; this.chunk(this.m.sand, P, v, [s, s, s], 1.6);
    }
    for (let i = 0; i < Math.max(1, Math.round(3 * k)); i++) this.puff(P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.3, (Math.random() - 0.5) * 0.4)), 0xf1dfb5, 0.6 + Math.random() * 0.4, 1.8, new THREE.Vector3((Math.random() - 0.5), 0.3, D.z * 0.6), 3);
  }
  sparks(P, D) {
    for (let i = 0; i < 8; i++) {
      const v = D.clone().multiplyScalar(-2 - Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6));
      this.glow(P, 0xffc060, 0.08 + Math.random() * 0.06, 0.35 + Math.random() * 0.3, v, 9.8);
    }
    this.glow(P, 0xfff2c0, 0.9, 0.12);
  }
  dust(P) { for (let i = 0; i < 5; i++) this.puff(P.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.4)), 0xdcc9a0, 0.5, 1.2, new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, 0)); }
  dirt(P) {
    for (let i = 0; i < 6; i++) { const v = new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3); const s = 0.03 + Math.random() * 0.04; this.chunk(this.m.sand, P, v, [s, s, s], 1.2); }
    for (let i = 0; i < 4; i++) this.puff(P, 0xcdb48a, 0.5, 1.3, new THREE.Vector3((Math.random() - 0.5), 0.8, (Math.random() - 0.5)));
  }
  // 맞음 표시: 만화풍 별 + 색종이
  hitBurst(P, head) {
    this.glow(P, head ? 0xffe14d : 0xffffff, head ? 1.6 : 1.0, 0.22);
    const cols = [0xff5d73, 0xffd23f, 0x4fc3ff, 0x8cff6a, 0xffffff];
    for (let i = 0; i < (head ? 26 : 14); i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 5);
      this.glow(P, cols[i % cols.length], 0.09 + Math.random() * 0.06, 0.7 + Math.random() * 0.4, v, 6);
    }
  }
  heal(P) {
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.4;
      const p = P.clone().add(new THREE.Vector3(Math.cos(a) * r, Math.random() * 1.6, Math.sin(a) * r));
      this.glow(p, i % 3 ? 0x7dff9a : 0xffffff, 0.12 + Math.random() * 0.1, 1 + Math.random() * 0.6, new THREE.Vector3(0, 0.8 + Math.random(), 0));
    }
  }
  muzzle(P, D) {
    this.glow(P, 0xffd28a, 1.4, 0.07);
    this.glow(P.clone().addScaledVector(D, 0.4), 0xffb050, 0.8, 0.06);
    for (let i = 0; i < 5; i++) this.puff(P.clone().addScaledVector(D, 0.3 + i * 0.25), 0xf4f0e8, 0.4 + i * 0.12, 1.6, D.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.3, 0)), 2.2, 0.55);
    const light = new THREE.PointLight(0xffc070, 40, 12); light.position.copy(P); this.add(light, { life: 0.07 });
  }
  // 폭탄 폭발: 섬광 + 불덩이 + 연기 + 불꽃
  explosion(P) {
    this.glow(P, 0xfff4c0, 7, 0.18);
    this.glow(P, 0xffa030, 4.5, 0.35);
    for (let i = 0; i < 14; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 5, 1 + Math.random() * 4, (Math.random() - 0.5) * 5);
      this.puff(P.clone().addScaledVector(v, 0.08), i % 2 ? 0xff8a2a : 0xffc04a, 0.9 + Math.random() * 0.6, 0.45 + Math.random() * 0.25, v, 3, 0.95);
    }
    for (let i = 0; i < 10; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5);
      this.puff(P.clone().add(new THREE.Vector3(0, 0.3, 0)), i % 2 ? 0x6b6560 : 0x8d8780, 1.2 + Math.random() * 0.8, 2.2 + Math.random(), v, 2.4, 0.75);
    }
    for (let i = 0; i < 26; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 14, 2 + Math.random() * 9, (Math.random() - 0.5) * 14);
      this.glow(P, 0xffc060, 0.1 + Math.random() * 0.1, 0.6 + Math.random() * 0.6, v, 9.8);
    }
    for (let i = 0; i < 6; i++) { const s = 0.05 + Math.random() * 0.08; this.chunk(this.m.sand, P, new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 5, (Math.random() - 0.5) * 8), [s, s, s], 1.4); }
    const light = new THREE.PointLight(0xffa040, 400, 30); light.position.copy(P).add(new THREE.Vector3(0, 0.6, 0)); this.add(light, { life: 0.3 });
  }
  tracer(A, B) {
    const len = A.distanceTo(B);
    const geo = new THREE.CylinderGeometry(0.025, 0.025, len, 6, 1, true); geo.translate(0, len / 2, 0); geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(A); m.lookAt(B);
    this.add(m, { life: 0.25, fade: 0.9, ownGeo: true });
  }

  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.age += dt;
      const o = p.obj;
      if (p.vel) {
        if (p.grav) p.vel.y -= p.grav * dt;
        o.position.addScaledVector(p.vel, dt);
        if (p.floor && o.position.y < 0.02) { o.position.y = 0.02; p.vel.multiplyScalar(0.3); p.vel.y = Math.abs(p.vel.y) * 0.3; if (p.spin) p.spin.multiplyScalar(0.5); }
        if (!p.floor && p.grow) p.vel.multiplyScalar(1 - dt * 1.5);
      }
      if (p.spin) { o.rotation.x += p.spin.x * dt; o.rotation.y += p.spin.y * dt; o.rotation.z += p.spin.z * dt; }
      const k = p.age / p.life;
      if (p.grow) o.scale.multiplyScalar(1 + p.grow * dt * (1 - k));
      if (p.fade != null && o.material) o.material.opacity = p.fade * (1 - k);
      if (p.shrink) { const s = o.scale.x; o.scale.setScalar(Math.max(0.001, s * (1 - dt * 1.2))); }
      if (o.isPointLight) o.intensity *= 0.6;
      if (p.floor && k > 0.75) o.scale.multiplyScalar(0.92);
      if (p.age >= p.life) { this.scene.remove(o); if (o.material && o.material !== this.m.wood && o.material !== this.m.woodL && o.material !== this.m.sand) o.material.dispose?.(); if (p.ownGeo) o.geometry.dispose(); this.parts.splice(i, 1); }
    }
  }
}
