// 일자 바리케이드: 판자벽 · 문 구멍 · 포대자루 · 끝의 상자 더미와 드럼통
// - 배치는 시드로 만들어 양쪽 화면이 같다
// - 총알에 맞은 조각은 부서진다: three.js ConvexObjectBreaker로 쪼개고 cannon-es 물리로 튄다
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ConvexObjectBreaker } from 'three/addons/misc/ConvexObjectBreaker.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodTex, crateTex, burlapTex } from './textures.js';
import { mulberry32 } from './util.js';

const PLANK_W = 0.27, PLANK_GAP = 0.035, PLANK_T = 0.06;
const BAG = { w: 0.64, h: 0.25, d: 0.38 };
const DRUM_COLORS = [0xe8504a, 0x3f8fe8, 0xf2c230, 0x4cbf6a];

export class Barricade {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx;
    this.root = new THREE.Group(); scene.add(this.root);
    this.debrisRoot = new THREE.Group(); scene.add(this.debrisRoot);
    this.pieces = new Map(); this.debris = []; this.falling = [];
    this.breaker = new ConvexObjectBreaker(0.12);
    // 물리
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.8, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.5; this.world.defaultContactMaterial.restitution = 0.25;
    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); this.world.addBody(ground);
    // 재질
    const wood = woodTex();
    this.mat = {
      plank: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.8 }),
      plankDark: new THREE.MeshStandardMaterial({ map: wood, color: 0xd9c2a8, roughness: 0.85 }),
      post: new THREE.MeshStandardMaterial({ map: wood, color: 0xb08868, roughness: 0.85 }),
      crate: new THREE.MeshStandardMaterial({ map: crateTex(), roughness: 0.75 }),
      bag: new THREE.MeshStandardMaterial({ map: burlapTex(), roughness: 0.95 }),
      bagDark: new THREE.MeshStandardMaterial({ map: burlapTex(), color: 0xe6dcc4, roughness: 0.95 }),
      splinter: new THREE.MeshStandardMaterial({ color: 0xc98f52, roughness: 0.85 }),
      splinterIn: new THREE.MeshStandardMaterial({ color: 0xf0cf9a, roughness: 0.9 }),
      bagFrag: new THREE.MeshStandardMaterial({ color: 0xd2bc8a, roughness: 1 }),
      crateFrag: new THREE.MeshStandardMaterial({ color: 0xd39a5a, roughness: 0.85 }),
      drums: DRUM_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.35 })),
      drumRim: new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.3, metalness: 0.8 }),
      nail: new THREE.MeshStandardMaterial({ color: 0x8a7a6a, roughness: 0.7 }),
    };
  }

  clear() {
    for (const p of this.pieces.values()) this.removePiece(p, false);
    this.pieces.clear();
    for (const d of this.debris) { this.debrisRoot.remove(d.mesh); if (d.body) this.world.removeBody(d.body); }
    this.debris = []; this.falling = [];
    this.root.clear();
  }

  // 시드로 바리케이드를 새로 짓는다
  build(seed) {
    this.clear();
    const r = mulberry32(seed);
    this.nid = 0;
    // 양 끝: 상자 더미 + 드럼통 뭉치
    this.endPile(-14.3, -10.7, r, -1);
    this.endPile(10.7, 14.3, r, 1);
    // 가운데: 판자벽 / 문 구멍 / 포대자루 구간을 섞는다
    let x = -10.7;
    const segs = [];
    const mid = r() * 2.4 - 1.2; // 가운데 포대자루 구간 위치
    while (x < 10.7 - 0.01) {
      let type, w;
      if (x < mid - 1.2 && x + 3.6 > mid - 1.2 && !segs.includes('bags')) { type = 'bags'; w = 2.2 + r() * 0.8; }
      else {
        const k = r();
        type = k < 0.62 ? 'planks' : k < 0.86 ? 'door' : 'bags';
        if (segs[segs.length - 1] === 'door' && type === 'door') type = 'planks';
        if (segs[segs.length - 1] === 'bags' && type === 'bags') type = 'planks';
        w = type === 'planks' ? 2.0 + r() * 1.8 : type === 'door' ? 1.05 + r() * 0.2 : 1.8 + r() * 1.2;
      }
      w = Math.min(w, 10.7 - x);
      if (w < 0.8) { type = 'planks'; }
      segs.push(type);
      if (type === 'planks') this.plankWall(x, x + w, r);
      else if (type === 'door') this.door(x, x + w, r);
      else this.bagWall(x, x + w, r, 5);
      // 구간 경계 기둥
      this.post(x);
      x += w;
    }
    this.post(10.7);
    this.settle(true);
  }

  id() { return 'p' + (this.nid++); }

  addPiece(type, mesh, extra = {}) {
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.root.add(mesh);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const p = { id: extra.id || this.id(), type, mesh, box, alive: true, ...extra };
    // 정적 물리 몸체 (부서진 조각이 그 위에 떨어지도록)
    const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
    p.body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2)), position: new CANNON.Vec3(c.x, c.y, c.z) });
    this.world.addBody(p.body);
    this.pieces.set(p.id, p);
    return p;
  }
  refreshBox(p) {
    p.mesh.updateMatrixWorld(true); p.box.setFromObject(p.mesh);
    const c = p.box.getCenter(new THREE.Vector3()); p.body.position.set(c.x, c.y, c.z);
  }
  removePiece(p, fromMap = true) {
    p.alive = false; this.root.remove(p.mesh);
    if (p.extras) for (const e of p.extras) this.root.remove(e);
    if (p.body) { this.world.removeBody(p.body); p.body = null; }
    if (fromMap) this.pieces.delete(p.id);
  }

  post(x) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 0.14), this.mat.post);
    m.position.set(x, 1.225, -0.09);
    this.addPiece('post', m);
  }
  // 세로 판자 벽 (판자 사이로 아주 얇은 틈)
  plankWall(x0, x1, r) {
    const n = Math.max(1, Math.round((x1 - x0) / (PLANK_W + PLANK_GAP)));
    const w = (x1 - x0) / n - PLANK_GAP;
    for (let i = 0; i < n; i++) {
      const h = 2.15 + r() * 0.22; const cx = x0 + (i + 0.5) * (w + PLANK_GAP);
      this.plank(cx, w, 0.04 + r() * 0.04, h, r() < 0.3 ? this.mat.plankDark : this.mat.plank, (r() - 0.5) * 0.03);
    }
    // 뒤쪽 가로대 (장식)
    for (const y of [0.45, 1.75]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.12, 0.05), this.mat.post);
      b.position.set((x0 + x1) / 2, y, -0.07); b.castShadow = true; this.root.add(b);
    }
  }
  plank(cx, w, y0, y1, mat, tilt = 0, id) {
    const h = y1 - y0;
    const geo = new THREE.BoxGeometry(w, h, PLANK_T);
    // 판자 텍스처가 길이에 맞게
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (h / 2.3) + y0 / 2.3);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(cx, y0 + h / 2, 0); m.rotation.z = tilt;
    return this.addPiece('plank', m, { id, cx, w, y0, y1, pmat: mat });
  }
  // 문 모양 구멍: 위에 가로 판자, 50%는 낮은 포대자루로 막혀 있다
  door(x0, x1, r) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.1, 0.32, PLANK_T), this.mat.plank);
    head.position.set((x0 + x1) / 2, 2.12, 0); this.addPiece('plank', head, { cx: (x0 + x1) / 2, w: x1 - x0 + 0.1, y0: 1.96, y1: 2.28, pmat: this.mat.plank, fixed: true });
    if (r() < 0.5) this.bagWall(x0 + 0.02, x1 - 0.02, r, 5);
  }
  // 포대자루 벽 (벽돌처럼 엇갈려 쌓음)
  bagWall(x0, x1, r, rows) {
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? BAG.w / 2 : 0;
      let x = x0 - off;
      while (x < x1 - 0.12) {
        const a = Math.max(x, x0), b = Math.min(x + BAG.w, x1);
        if (b - a > 0.18) this.bag((a + b) / 2, b - a, row, r);
        x += BAG.w;
      }
    }
  }
  bag(cx, w, row, r) {
    const geo = new RoundedBoxGeometry(w - 0.02, BAG.h, BAG.d, 3, 0.08);
    // 볼록하게 부풀린 자루 모양
    const pos = geo.attributes.position; const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const k = 1 - (v.x / (w / 2)) ** 2 * 0.5;
      v.y *= 0.82 + 0.18 * k; v.z *= 0.88 + 0.12 * k;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, r() < 0.4 ? this.mat.bagDark : this.mat.bag);
    m.position.set(cx, BAG.h / 2 + row * (BAG.h - 0.012), (r() - 0.5) * 0.05); m.rotation.y = (r() - 0.5) * 0.06;
    return this.addPiece('bag', m, { stack: true, w: w - 0.02, h: BAG.h - 0.012, d: BAG.d });
  }
  crate(x, y, s, r) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), this.mat.crate);
    m.position.set(x, y + s / 2, (r() - 0.5) * 0.08); m.rotation.y = (r() - 0.5) * 0.12;
    return this.addPiece('crate', m, { stack: true, w: s, h: s, d: s });
  }
  drum(x, y, r) {
    const g = new THREE.Group();
    const mat = this.mat.drums[Math.floor(r() * this.mat.drums.length)];
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 24), mat); body.castShadow = true; body.receiveShadow = true; g.add(body);
    for (const yy of [-0.44, -0.15, 0.15, 0.44]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 6, 24), this.mat.drumRim); rim.rotation.x = Math.PI / 2; rim.position.y = yy; g.add(rim); }
    const lid = new THREE.Mesh(new THREE.CircleGeometry(0.29, 24), this.mat.drumRim); lid.rotation.x = -Math.PI / 2; lid.position.y = 0.451; g.add(lid);
    // 하얀 띠
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.302, 0.302, 0.12, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })); g.add(band);
    g.position.set(x, y + 0.45, (r() - 0.5) * 0.06); g.rotation.y = r() * 6;
    return this.addPiece('drum', g, { stack: true, w: 0.6, h: 0.9, d: 0.6, mat });
  }
  // 끝의 상자 더미 + 드럼통 뭉치 (dir: 바깥 방향)
  endPile(x0, x1, r, dir) {
    const items = [];
    let x = x0;
    const order = r() < 0.5 ? ['crate', 'drums', 'crate'] : ['drums', 'crate', 'crate'];
    if (dir > 0) order.reverse();
    for (const t of order) {
      if (t === 'crate') {
        const s = 0.95 + r() * 0.15;
        if (x + s > x1 + 0.05) continue;
        this.crate(x + s / 2, 0, s, r); items.push({ x: x + s / 2, top: s, s });
        x += s + 0.02;
      } else {
        const n = 2;
        for (let i = 0; i < n && x + 0.6 <= x1 + 0.05; i++) { this.drum(x + 0.3, 0, r); items.push({ x: x + 0.3, top: 0.9, drum: true }); x += 0.62; }
      }
    }
    // 위에 한 층 더 쌓기
    for (const it of items) {
      if (it.drum) { if (r() < 0.5) this.drum(it.x, 0.9, r); else if (r() < 0.5) this.crate(it.x, 0.9, 0.62, r); }
      else if (r() < 0.75) this.crate(it.x + (r() - 0.5) * 0.15, it.top, 0.75 + r() * 0.2, r);
    }
  }

  // 받침이 사라진 쌓인 물건을 떨어뜨린다 (instant: 애니메이션 없이)
  settle(instant = false) {
    const st = [...this.pieces.values()].filter((p) => p.alive && p.stack && !p.dynamic).sort((a, b) => a.box.min.y - b.box.min.y);
    for (const p of st) {
      let support = 0;
      for (const q of st) {
        if (q === p || q.box.max.y > p.box.min.y + 0.05) continue;
        const ox = Math.min(p.box.max.x, q.box.max.x) - Math.max(p.box.min.x, q.box.min.x);
        if (ox > Math.min(p.box.max.x - p.box.min.x, q.box.max.x - q.box.min.x) * 0.25) support = Math.max(support, q.box.max.y);
      }
      const drop = p.box.min.y - support;
      if (drop > 0.02) {
        p.mesh.position.y -= drop; p.box.min.y -= drop; p.box.max.y -= drop;
        const c = p.box.getCenter(new THREE.Vector3()); p.body.position.set(c.x, c.y, c.z);
        if (!instant) { p.mesh.position.y += drop; this.falling.push({ p, target: p.mesh.position.y - drop, v: 0 }); }
      }
    }
  }

  // 광선과 부딪히는 조각 (가까운 순)
  raycast(ray, maxDist = 200) {
    const hits = []; const v = new THREE.Vector3();
    for (const p of this.pieces.values()) {
      if (!p.alive) continue;
      if (ray.intersectBox(p.box, v)) { const t = v.distanceTo(ray.origin); if (t < maxDist) hits.push({ piece: p, t, point: v.clone() }); }
    }
    return hits.sort((a, b) => a.t - b.t);
  }

  // 총알에 맞음: 양쪽 화면에서 같은 결과가 나오게 id와 맞은 점만으로 처리
  breakPiece(id, point, dir) {
    const p = this.pieces.get(id); if (!p || !p.alive) return;
    const P = new THREE.Vector3(...point); const D = new THREE.Vector3(...dir).normalize();
    switch (p.type) {
      case 'plank': return this.breakPlank(p, P, D);
      case 'bag': this.fx.sand(P, D); this.shatter(p, P, D, this.mat.bagFrag, 6, 2.5); this.removePiece(p); this.settle(); return 'sand';
      case 'crate': this.fx.splinters(P, D, 26); this.shatter(p, P, D, this.mat.crateFrag, 8, 5); this.removePiece(p); this.settle(); return 'wood';
      case 'drum': return this.knockDrum(p, P, D);
      case 'post': this.fx.splinters(P, D, 8); return 'wood';
    }
  }

  breakPlank(p, P, D) {
    this.fx.splinters(P, D, 22);
    const HALF = 0.3;
    const a = Math.max(p.y0, P.y - HALF), b = Math.min(p.y1, P.y + HALF);
    // 부서지는 가운데 부분: 조각내서 날려 보낸다
    const mid = new THREE.Mesh(new THREE.BoxGeometry(p.w, b - a, PLANK_T), this.mat.splinter);
    mid.position.set(p.cx, (a + b) / 2, 0);
    this.removePiece(p);
    this.shatterMesh(mid, P, D, this.mat.splinter, 4, 5, 7);
    if (p.fixed) return 'wood';
    // 남은 위·아래 토막 (못에 걸려 남는다)
    let k = 0;
    if (a - p.y0 > 0.16) this.plank(p.cx, p.w, p.y0, a, p.pmat, 0, p.id + 'a'), k++;
    if (p.y1 - b > 0.16) this.plank(p.cx, p.w, b, p.y1, p.pmat, (Math.random() - 0.5) * 0.08, p.id + 'b'), k++;
    return 'wood';
  }

  knockDrum(p, P, D) {
    this.fx.sparks(P, D);
    this.removePiece(p);
    // 움직이는 물리 드럼통 (가림막 역할은 끝)
    const g = p.mesh; this.debrisRoot.add(g);
    const body = new CANNON.Body({ mass: 18, shape: new CANNON.Cylinder(0.3, 0.3, 0.9, 12), position: new CANNON.Vec3(g.position.x, g.position.y, g.position.z) });
    body.quaternion.set(g.quaternion.x, g.quaternion.y, g.quaternion.z, g.quaternion.w);
    body.applyImpulse(new CANNON.Vec3(D.x * 70, 25, D.z * 70), new CANNON.Vec3(P.x - g.position.x, P.y - g.position.y + 0.25, P.z - g.position.z));
    this.world.addBody(body);
    this.debris.push({ mesh: g, body, life: 9999, drum: true });
    this.settle();
    return 'metal';
  }

  shatter(p, P, D, mat, radial, random) {
    const src = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d * 0.9), mat);
    src.position.copy(p.mesh.position); src.quaternion.copy(p.mesh.quaternion);
    if (p.type === 'crate') src.position.y = p.box.min.y + p.h / 2;
    this.shatterMesh(src, P, D, mat, radial, random, p.type === 'crate' ? 6 : 3.5);
  }

  // ConvexObjectBreaker로 쪼개 물리 조각으로 만든다
  shatterMesh(mesh, P, D, mat, radial, random, speed) {
    mesh.updateMatrixWorld(true);
    this.breaker.prepareBreakableObject(mesh, 1, new THREE.Vector3(), new THREE.Vector3(), true);
    let frags = [];
    try { frags = this.breaker.subdivideByImpact(mesh, P, D.clone().negate(), radial, random); } catch { frags = [mesh]; }
    if (!frags.length) frags = [mesh];
    for (const f of frags) {
      f.material = mat; f.castShadow = true; f.receiveShadow = true;
      f.geometry.computeBoundingSphere();
      const rad = f.geometry.boundingSphere.radius;
      const shape = this.convexShape(f.geometry);
      if (shape._off) f.geometry.translate(-shape._off.x, -shape._off.y, -shape._off.z), f.position.add(new THREE.Vector3(shape._off.x, shape._off.y, shape._off.z).applyQuaternion(f.quaternion));
      const body = new CANNON.Body({ mass: Math.max(0.05, rad * 4), shape, position: new CANNON.Vec3(f.position.x, f.position.y, f.position.z) });
      body.quaternion.set(f.quaternion.x, f.quaternion.y, f.quaternion.z, f.quaternion.w);
      // 총알 방향으로 튀고, 맞은 점에서 멀수록 덜 튄다
      const away = f.position.clone().sub(P); const dist = away.length(); away.normalize();
      const s = speed * (0.4 + Math.random() * 0.8) / (1 + dist * 2);
      body.velocity.set(D.x * s + away.x * s * 0.6, D.y * s + away.y * s * 0.6 + 1.5 + Math.random() * 2, D.z * s + away.z * s * 0.6);
      body.angularVelocity.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
      body.linearDamping = 0.05; body.angularDamping = 0.2; body.sleepSpeedLimit = 0.3;
      this.world.addBody(body); this.debrisRoot.add(f);
      this.debris.push({ mesh: f, body, life: 7 + Math.random() * 3 });
    }
    // 너무 많으면 오래된 것부터 정리
    while (this.debris.filter((d) => !d.drum).length > 160) {
      const i = this.debris.findIndex((d) => !d.drum); const d = this.debris[i];
      this.debrisRoot.remove(d.mesh); this.world.removeBody(d.body); this.debris.splice(i, 1);
    }
  }

  convexShape(geo) {
    try {
      const g = geo.clone(); g.deleteAttribute('normal'); g.deleteAttribute('uv');
      const m = mergeVertices(g, 1e-4);
      const pos = m.attributes.position; const idx = m.index;
      if (pos.count > 40 || !idx) throw 0;
      const verts = []; for (let i = 0; i < pos.count; i++) verts.push(new CANNON.Vec3(pos.getX(i), pos.getY(i), pos.getZ(i)));
      const cen = new CANNON.Vec3(); for (const v of verts) cen.vadd(v, cen); cen.scale(1 / verts.length, cen);
      const faces = [];
      const e1 = new CANNON.Vec3(), e2 = new CANNON.Vec3(), n = new CANNON.Vec3(), fc = new CANNON.Vec3();
      for (let i = 0; i < idx.count; i += 3) {
        const f = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
        const [a, b, c] = f.map((k) => verts[k]);
        b.vsub(a, e1); c.vsub(a, e2); e1.cross(e2, n);
        if (n.lengthSquared() < 1e-12) continue; // 넓이 없는 삼각형
        fc.set((a.x + b.x + c.x) / 3 - cen.x, (a.y + b.y + c.y) / 3 - cen.y, (a.z + b.z + c.z) / 3 - cen.z);
        if (n.dot(fc) < 0) f.reverse(); // 바깥을 향하도록
        faces.push(f);
      }
      // 원점이 무게중심이 되게 옮긴다
      for (const v of verts) v.vsub(cen, v);
      if (faces.length < 4) throw 0;
      const shape = new CANNON.ConvexPolyhedron({ vertices: verts, faces });
      shape._off = cen;
      return shape;
    } catch {
      geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3());
      return new CANNON.Box(new CANNON.Vec3(Math.max(0.01, s.x / 2), Math.max(0.01, s.y / 2), Math.max(0.01, s.z / 2)));
    }
  }

  update(dt) {
    this.world.step(1 / 60, Math.min(dt, 0.05), 3);
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.mesh.position.copy(d.body.position); d.mesh.quaternion.copy(d.body.quaternion);
      d.life -= dt;
      if (d.life < 1) d.mesh.scale.setScalar(Math.max(0.001, d.life));
      if (d.life <= 0) { this.debrisRoot.remove(d.mesh); this.world.removeBody(d.body); this.debris.splice(i, 1); }
    }
    // 받침이 사라진 물건 떨어뜨리기
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.v += 9.8 * dt; f.p.mesh.position.y -= f.v * dt;
      if (f.p.mesh.position.y <= f.target) { f.p.mesh.position.y = f.target; this.falling.splice(i, 1); this.fx.dust(new THREE.Vector3(f.p.mesh.position.x, f.target - (f.p.h || 0.5) / 2, 0.2)); }
    }
  }
}
