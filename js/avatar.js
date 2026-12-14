// 캐릭터: Quaternius Universal Animation Library (CC0) 인체 모델과 모션
// 대기 · 걷기 · 뛰기 · 웅크려 걷기 · 점프 · 피격 · 사망 모션을 쓴다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let asset = null; let loading = null;
export function loadAvatarAssets() {
  if (asset) return Promise.resolve(asset);
  if (loading) return loading;
  loading = new GLTFLoader().loadAsync(new URL('../models/mannequin.glb', import.meta.url).href).then((gltf) => {
    for (const c of gltf.animations) c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale'));
    const box = new THREE.Box3().setFromObject(gltf.scene);
    asset = { scene: gltf.scene, clips: Object.fromEntries(gltf.animations.map((c) => [c.name, c])), height: box.max.y - box.min.y };
    return asset;
  });
  return loading;
}

// ---- 스킨 ----
export const SKIN_COLORS = ['#3fa7ff', '#ff7a45', '#ff5d8f', '#8bd450', '#ffd23f', '#a77bff', '#2ed1c4', '#f4f4f4'];
export const HATS = [
  { id: 'none', name: '없음' }, { id: 'cap', name: '야구모자' }, { id: 'beanie', name: '털모자' }, { id: 'hardhat', name: '안전모' },
  { id: 'tophat', name: '실크햇' }, { id: 'cone', name: '교통콘' }, { id: 'crown', name: '왕관' }, { id: 'bunny', name: '토끼 귀' },
  { id: 'flower', name: '꽃' }, { id: 'halo', name: '천사 고리' }, { id: 'bucket', name: '양동이' }, { id: 'chef', name: '요리사 모자' },
];
function makeHat(id, color) {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const team = new THREE.Color(color);
  switch (id) {
    case 'cap': { const m = M(team); const d = add(new THREE.SphereGeometry(0.135, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.0); d.scale.set(1, 0.8, 1.08); const v = add(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 20, 1, false, -Math.PI / 2, Math.PI), m, 0, 0.005, 0.07); v.scale.z = 1.2; add(new THREE.SphereGeometry(0.018, 8, 6), M(0xffffff), 0, 0.105); break; }
    case 'beanie': { const m = M(team, { roughness: 1 }); const d = add(new THREE.SphereGeometry(0.14, 20, 12, 0, Math.PI * 2, 0, Math.PI / 1.8), m, 0, -0.01); d.scale.y = 1.05; add(new THREE.TorusGeometry(0.135, 0.03, 8, 24).rotateX(Math.PI / 2), M(0xffffff, { roughness: 1 }), 0, -0.02); add(new THREE.SphereGeometry(0.05, 10, 8), M(0xffffff, { roughness: 1 }), 0, 0.15); break; }
    case 'hardhat': { const y = M(0xffc21a, { roughness: 0.35 }); const d = add(new THREE.SphereGeometry(0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), y, 0, 0.02); d.scale.set(1, 0.85, 1.1); add(new THREE.CylinderGeometry(0.19, 0.19, 0.015, 20), y, 0, 0.02, 0.02); break; }
    case 'tophat': { const k = M(0x1d1b22); add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20), k, 0, 0.02); add(new THREE.CylinderGeometry(0.12, 0.13, 0.26, 20), k, 0, 0.15); add(new THREE.CylinderGeometry(0.131, 0.131, 0.04, 20), M(team), 0, 0.06); break; }
    case 'cone': { add(new THREE.ConeGeometry(0.15, 0.42, 16), M(0xff6a10), 0, 0.22); add(new THREE.CylinderGeometry(0.095, 0.11, 0.07, 16), M(0xffffff), 0, 0.17); break; }
    case 'crown': { const gold = M(0xffc830, { metalness: 0.85, roughness: 0.25 }); add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16, 1, true), M(0xffc830, { metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide }), 0, 0.05); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(new THREE.ConeGeometry(0.025, 0.07, 6), gold, Math.cos(a) * 0.13, 0.12, Math.sin(a) * 0.13); } add(new THREE.SphereGeometry(0.022, 8, 6), M(0xff3050, { emissive: 0x600010 }), 0, 0.05, 0.13); break; }
    case 'bunny': { const w = M(0xffffff, { roughness: 0.9 }), pk = M(0xffa0c0); for (const s of [-1, 1]) { const e = add(new THREE.CapsuleGeometry(0.035, 0.22, 4, 10), w, s * 0.06, 0.16, -0.01); e.rotation.z = -s * 0.2; const i = add(new THREE.CapsuleGeometry(0.018, 0.16, 4, 8), pk, s * 0.064, 0.16, 0.02); i.rotation.z = -s * 0.2; } add(new THREE.TorusGeometry(0.13, 0.012, 6, 20, Math.PI).rotateY(Math.PI / 2), M(team), 0, 0.02); break; }
    case 'flower': { const c = [0xff5d8f, 0xffd23f, 0xffffff][0]; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(new THREE.SphereGeometry(0.035, 8, 6), M(c), 0.08 + Math.cos(a) * 0.045, 0.08, 0.02 + Math.sin(a) * 0.045).scale.y = 0.5; } add(new THREE.SphereGeometry(0.03, 8, 6), M(0xffd23f), 0.08, 0.09, 0.02); break; }
    case 'halo': add(new THREE.TorusGeometry(0.13, 0.016, 8, 24).rotateX(Math.PI / 2), M(0xfff0b0, { emissive: 0xffd060, emissiveIntensity: 1.6 }), 0, 0.24); break;
    case 'bucket': { add(new THREE.CylinderGeometry(0.15, 0.18, 0.26, 16, 1, true), M(0x9aa4ae, { metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }), 0, 0.06); add(new THREE.CylinderGeometry(0.15, 0.15, 0.01, 16), M(0x8a949e, { metalness: 0.7 }), 0, 0.19); break; }
    case 'chef': { const w = M(0xffffff, { roughness: 0.9 }); add(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 18), w, 0, 0.04); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(new THREE.SphereGeometry(0.09, 12, 8), w, Math.cos(a) * 0.07, 0.16, Math.sin(a) * 0.07); } add(new THREE.SphereGeometry(0.09, 12, 8), w, 0, 0.2, 0); break; }
  }
  return g;
}

// 저격총 (조준경 + 레이저 조준기)
export function makeRifle() {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, ...o });
  const wood = M(0x9c5a2c, { roughness: 0.6 }), metal = M(0x2b2f36, { metalness: 0.7, roughness: 0.35 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  add(new RoundedBoxGeometry(0.07, 0.12, 0.55, 2, 0.02), wood, 0, -0.03, -0.12);       // 개머리판~몸통
  add(new RoundedBoxGeometry(0.06, 0.06, 0.4, 2, 0.02), wood, 0, -0.01, 0.3);           // 총열 덮개
  add(new THREE.CylinderGeometry(0.014, 0.016, 0.75, 10).rotateX(Math.PI / 2), metal, 0, 0.02, 0.62); // 총열
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 14).rotateX(Math.PI / 2), metal, 0, 0.1, 0.12);   // 조준경
  add(new THREE.CylinderGeometry(0.04, 0.03, 0.06, 14).rotateX(Math.PI / 2), metal, 0, 0.1, 0.29);
  const lens = add(new THREE.CircleGeometry(0.035, 14), M(0x9fe0ff, { emissive: 0x5fb8ff, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.05 }), 0, 0.1, 0.321);
  add(new THREE.BoxGeometry(0.03, 0.03, 0.08), M(0xd03030), 0, -0.035, 0.5); // 레이저 모듈
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, 1.0); g.add(muzzle);
  const laser = new THREE.Object3D(); laser.position.set(0, -0.035, 0.55); g.add(laser);
  g.userData = { muzzle, laser, lens };
  return g;
}

const BN = (n) => THREE.PropertyBinding.sanitizeNodeName(n);

export class Avatar {
  constructor({ color = '#3fa7ff', hat = 'none', name = '' } = {}) {
    this.group = new THREE.Group();
    this.color = color; this.hatId = hat; this.name = name;
    this.ready = false; this.dead = false; this.cur = null; this.gestureT = 0; this.mode = 'hider';
    this.aimDir = new THREE.Vector3(0, 0, -1); this.wasAir = false; this.airT = 0; this.landT = 0;
    this.ready$ = loadAvatarAssets().then(() => this.init());
  }

  init() {
    const model = SkeletonUtils.clone(asset.scene);
    model.scale.setScalar(1.75 / asset.height);
    this.cloth = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.55 });
    this.joint = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.5 });
    model.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = (o.material.name || '').includes('Joint') ? this.joint : this.cloth; }
    });
    this.model = model; this.group.add(model);
    this.bones = {}; model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const [n, c] of Object.entries(asset.clips)) this.actions[n] = this.mixer.clipAction(c);
    for (const n of ['Death01', 'Hit_Chest', 'Hit_Head', 'Interact', 'Jump_Start', 'Jump_Land']) { const a = this.actions[n]; if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
    this.ready = true;
    this.setHat(this.hatId);
    this.play('Idle_Loop', 0);
    if (this.rifle) this.attachRifle();
  }
  b(n) { return this.bones[BN(n)] || this.bones[n]; }

  setColor(c) { this.color = c; if (this.cloth) this.cloth.color.set(c); if (this.hat) this.setHat(this.hatId); }
  setHat(id = 'none') {
    this.hatId = id;
    if (!this.ready) return;
    if (this.hat) { this.hat.parent?.remove(this.hat); this.hat = null; }
    if (id === 'none') return;
    const head = this.b('DEF-head'); if (!head) return;
    const s = this.model.scale.x;
    const h = makeHat(id, this.color); h.position.set(0, 0.2 / s, 0.01 / s); h.scale.setScalar(1.2 / s);
    head.add(h); this.hat = h;
  }

  play(name, fade = 0.2, timeScale = 1, restart = false) {
    if (!this.ready || !this.actions[name]) return;
    const a = this.actions[name];
    if (this.cur === a && !restart) { a.timeScale += (timeScale - a.timeScale) * 0.15; return; }
    const prev = this.cur;
    a.timeScale = timeScale; a.reset().play();
    if (prev && prev !== a) a.crossFadeFrom(prev, Math.max(fade, 0.1), true);
    for (const x of Object.values(this.actions)) if (x !== a && x !== prev && x.isRunning() && x.getEffectiveWeight() > 0) x.fadeOut(0.15);
    this.cur = a;
  }
  gesture(name, dur, ts = 1.4) { if (!this.ready || this.dead) return; this.gestureT = dur; this.play(name, 0.06, ts, true); }

  hit(part) { this.gesture(part === 'head' ? 'Hit_Head' : 'Hit_Chest', 0.55, 1.5); }
  die() { if (this.dead) return; this.dead = true; this.gestureT = 0; this.play('Death01', 0.12, 1.1, true); }
  revive() { this.dead = false; this.gestureT = 0; this.wasAir = false; this.landT = 0; if (this.ready) { this.cur?.stop(); this.cur = null; this.play('Idle_Loop', 0); } }

  // 저격수 모드: 무릎 꿇고 총을 든다
  setMode(mode) {
    this.mode = mode;
    if (mode === 'sniper') { if (!this.rifle) { this.rifle = makeRifle(); if (this.ready) this.attachRifle(); } }
    else if (this.rifle) { this.rifle.parent?.remove(this.rifle); this.rifle = null; }
  }
  attachRifle() { this.group.add(this.rifle); }

  // 숨는 사람: speed m/s, crouch
  animate(dt, speed, crouch, air = false) {
    if (!this.ready) return;
    this.speedS = (this.speedS ?? speed) + (speed - (this.speedS ?? speed)) * Math.min(1, dt * 10);
    const s = this.speedS;
    if (!this.dead) {
      // 점프: 도약 → 공중 → 착지
      if (air && !this.wasAir) { this.airT = 0; this.gestureT = 0; this.play('Jump_Start', 0.08, 1.8, true); }
      if (!air && this.wasAir) { this.landT = s < 2.5 ? 0.2 : 0; if (this.landT) this.play('Jump_Land', 0.06, 1.7, true); }
      this.wasAir = air;
      if (air) this.airT += dt;
      if (this.landT > 0) this.landT -= dt;
      if (air) { if (this.airT > 0.2) this.play('Jump_Loop', 0.15); }
      else if (this.landT > 0) { /* 착지 */ }
      else if (this.gestureT > 0) this.gestureT -= dt;
      else if (this.mode === 'sniper') this.play('Crouch_Idle_Loop', 0.3, 0.6);
      else if (crouch) this.play(s > 0.25 ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop', 0.22, Math.max(0.6, s / 1.0));
      else if (s < 0.3) this.play('Idle_Loop', 0.3);
      else if (s < 2.2) this.play('Walk_Loop', 0.25, Math.max(0.6, s / 1.5));
      else this.play('Jog_Fwd_Loop', 0.25, Math.max(0.7, s / 3.6));
    }
    this.mixer.update(dt);
    if (this.mode === 'sniper' && this.rifle && !this.dead) this.poseRifle();
  }

  // 총을 조준 방향으로 들고 팔을 맞춘다
  poseRifle() {
    this.group.updateMatrixWorld(true);
    const inv = new THREE.Quaternion(); this.group.getWorldQuaternion(inv).invert();
    const local = this.aimDir.clone().applyQuaternion(inv).normalize();
    const head = this.b('DEF-head'); const hp = new THREE.Vector3(); head.getWorldPosition(hp);
    const hl = this.group.worldToLocal(hp.clone());
    // 오른뺨에 개머리판을 대는 위치
    this.rifle.position.set(hl.x - 0.07, hl.y - 0.06, hl.z).addScaledVector(local, 0.05);
    this.rifle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), local);
    this.rifle.updateMatrixWorld(true);
    const grip = new THREE.Vector3(0, -0.06, -0.02).applyMatrix4(this.rifle.matrixWorld);
    const fore = new THREE.Vector3(0, -0.04, 0.35).applyMatrix4(this.rifle.matrixWorld);
    this.reach('R', grip); this.reach('L', fore);
    this.rotateTo(head, null);
  }
  // 두 뼈 팔을 목표점으로 (간단한 2단 IK)
  reach(side, target) {
    const up = this.b(`DEF-upper_arm.${side}`), fo = this.b(`DEF-forearm.${side}`), ha = this.b(`DEF-hand.${side}`);
    if (!up || !fo || !ha) return;
    const s = new THREE.Vector3(), e = new THREE.Vector3(), w = new THREE.Vector3();
    up.getWorldPosition(s); fo.getWorldPosition(e); ha.getWorldPosition(w);
    const l1 = s.distanceTo(e), l2 = e.distanceTo(w);
    const toT = target.clone().sub(s); const d = Math.min(toT.length(), (l1 + l2) * 0.999); toT.normalize();
    // 팔꿈치는 아래·바깥으로
    const outward = new THREE.Vector3(side === 'R' ? -1 : 1, -1.4, 0).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion())).normalize();
    const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d); const a = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
    const bend = outward.sub(toT.clone().multiplyScalar(outward.dot(toT))).normalize();
    const elbow = s.clone().addScaledVector(toT, Math.cos(a) * l1).addScaledVector(bend, Math.sin(a) * l1);
    this.aimBone(up, fo, elbow.clone().sub(s));
    fo.getWorldPosition(e);
    this.aimBone(fo, ha, target.clone().sub(e));
  }
  aimBone(bone, child, dirWorld) {
    const bp = new THREE.Vector3(), cp = new THREE.Vector3();
    bone.getWorldPosition(bp); child.getWorldPosition(cp);
    const q = new THREE.Quaternion().setFromUnitVectors(cp.sub(bp).normalize(), dirWorld.clone().normalize());
    const wb = bone.getWorldQuaternion(new THREE.Quaternion());
    const wp = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.copy(wp.invert().multiply(q.multiply(wb)));
    bone.updateMatrixWorld(true);
  }
  rotateTo() { /* 머리는 모션 그대로 */ }

  muzzleWorld() { if (!this.rifle) return null; this.rifle.updateMatrixWorld(true); return this.rifle.userData.muzzle.getWorldPosition(new THREE.Vector3()); }
  laserWorld() { if (!this.rifle) return null; return this.rifle.userData.laser.getWorldPosition(new THREE.Vector3()); }

  // 부위별 판정 캡슐 (월드 좌표)
  zones() {
    const out = [];
    if (!this.ready || this.dead) return out;
    this.group.updateMatrixWorld(true);
    const P = (n) => { const b = this.b(n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
    const head = P('DEF-head'), neck = P('DEF-neck'), hips = P('DEF-hips'), sp = P('DEF-spine.003');
    if (!head) return out;
    const up = head.clone().sub(neck || hips).normalize();
    out.push({ part: 'head', a: head.clone().addScaledVector(up, 0.04), b: head.clone().addScaledVector(up, 0.2), r: 0.13 });
    out.push({ part: 'torso', a: hips.clone(), b: (sp || neck).clone(), r: 0.2 });
    for (const s of ['L', 'R']) {
      out.push({ part: 'arm', a: P(`DEF-upper_arm.${s}`), b: P(`DEF-forearm.${s}`), r: 0.075 });
      out.push({ part: 'arm', a: P(`DEF-forearm.${s}`), b: P(`DEF-hand.${s}`), r: 0.065 });
      out.push({ part: 'leg', a: P(`DEF-thigh.${s}`), b: P(`DEF-shin.${s}`), r: 0.1 });
      out.push({ part: 'leg', a: P(`DEF-shin.${s}`), b: P(`DEF-foot.${s}`), r: 0.08 });
    }
    return out.filter((z) => z.a && z.b);
  }
}

// 광선과 캡슐들의 가장 가까운 교차 (t, part, point)
export function rayZones(ray, zones) {
  let best = null; const pr = new THREE.Vector3(), ps = new THREE.Vector3();
  for (const z of zones) {
    const d2 = ray.distanceSqToSegment(z.a, z.b, pr, ps);
    if (d2 > z.r * z.r) continue;
    const t = pr.distanceTo(ray.origin) - Math.sqrt(z.r * z.r - d2);
    // 머리가 다른 부위보다 우선 (겹칠 때)
    if (!best || t < best.t - (z.part === 'head' ? 0.15 : 0)) best = { t, part: z.part, point: ray.at(t, new THREE.Vector3()) };
  }
  return best;
}
