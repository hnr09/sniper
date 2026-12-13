// 렌더러와 밝은 야외 환경: 하늘, 햇빛, 잔디, 감시탑, 나무, 구름
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { grassTex, dirtTex, woodTex, dotTex } from './textures.js';
import { mulberry32 } from './util.js';
import { MAP } from './config.js';

export function makeRenderer(container, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });

export function buildWorld(scene, renderer) {
  const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(200));

  // 하늘 (Preetham 모델, three.js Sky)
  const sky = new Sky(); sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  u.turbidity.value = 2.2; u.rayleigh.value = 1.1; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(SUN_DIR);
  scene.add(sky);
  // 하늘을 환경광(반사)으로
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(1000);
  Object.keys(u).forEach((k) => { sky2.material.uniforms[k].value = u[k].value; });
  envScene.add(sky2);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.55;
  scene.fog = new THREE.Fog(0xcfe6f5, 70, 260);

  // 햇빛
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  sun.position.copy(SUN_DIR).multiplyScalar(80).add(new THREE.Vector3(0, 0, 18));
  sun.target.position.set(0, 0, 18);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 40, bottom: -40, near: 1, far: 200 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x6a9a4a, 0.9));

  // 땅: 잔디 + 흙길
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), M(0xffffff, { map: grassTex(), roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const pathTex = dirtTex().clone(); pathTex.needsUpdate = true; pathTex.repeat.set(10, 1.2);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(40, 9), M(0xffffff, { map: pathTex, roughness: 1 }));
  strip.rotation.x = -Math.PI / 2; strip.position.set(0, 0.01, -2.4); strip.receiveShadow = true; scene.add(strip);
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(5, 44), M(0xffffff, { map: dirtTex(), roughness: 1 }));
  lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.008, 24); lane.receiveShadow = true; scene.add(lane);

  buildTower(scene);
  const deco = buildDecor(scene);
  return { sky, sun, ground, deco };
}

// 저격수가 올라가는 나무 감시탑 (밝은 색으로 칠한)
function buildTower(scene) {
  const g = new THREE.Group(); g.position.set(0, 0, MAP.TOWER_Z); scene.add(g);
  const wood = M(0xffffff, { map: woodTex() });
  const paint = M(0xfff4e0, { roughness: 0.6 });
  const roof = M(0xe8504a, { roughness: 0.5 });
  const add = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) add(new THREE.BoxGeometry(0.28, 6, 0.28), wood, x * 1.08, 3, z * 1.08, z * 0.025, -x * 0.025);
  // X자 버팀목
  for (const side of [-1, 1]) {
    for (const k of [-1, 1]) {
      add(new THREE.BoxGeometry(0.12, 4.6, 0.12), wood, side * 1.6, 2.6, 0, k * 0.68, 0);
      add(new THREE.BoxGeometry(0.12, 4.6, 0.12), wood, 0, 2.6, side * 1.6, 0, k * 0.68);
    }
  }
  add(new THREE.BoxGeometry(3.8, 0.25, 3.8), wood, 0, 6, 0);
  // 난간: 앞쪽은 낮아서 조준경이 넘어 볼 수 있다
  add(new THREE.BoxGeometry(3.8, 0.7, 0.1), paint, 0, 6.45, -1.85);
  add(new THREE.BoxGeometry(3.8, 1.0, 0.1), paint, 0, 6.6, 1.85);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.1, 1.0, 3.8), paint, s * 1.85, 6.6, 0);
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) add(new THREE.BoxGeometry(0.16, 2.9, 0.16), wood, x, 7.45, z);
  const r = add(new THREE.ConeGeometry(3.3, 1.5, 4), roof, 0, 9.6, 0); r.rotation.y = Math.PI / 4;
  // 사다리
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.08, 6.4, 0.08), wood, s * 0.3, 3.1, 2.15, -0.12, 0);
  for (let i = 0; i < 14; i++) add(new THREE.BoxGeometry(0.6, 0.06, 0.06), wood, 0, 0.4 + i * 0.42, 2.05 + i * 0.05 * 0.84 - 0.35);
  // 깃발
  add(new THREE.CylinderGeometry(0.03, 0.03, 1.8), M(0xdddddd, { metalness: 0.6 }), 0, 11.1, 0);
  const flag = add(new THREE.PlaneGeometry(1.0, 0.6, 8, 1), M(0xffd23f, { side: THREE.DoubleSide }), 0.5, 11.7, 0);
  flag.userData.flag = true; g.userData.flag = flag;
  scene.userData.flag = flag;
}

// 나무, 덤불, 꽃, 구름, 먼 언덕
function buildDecor(scene) {
  const r = mulberry32(42);
  const trunk = M(0x8a5a35), leafs = [M(0x58b44a), M(0x6cc456), M(0x4aa04a), M(0x8ccf5a)];
  const tree = (x, z, s) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); t.rotation.y = r() * 6;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.2, 7), trunk); tr.position.y = 1.1; tr.castShadow = true; t.add(tr);
    const leaf = leafs[Math.floor(r() * leafs.length)];
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + r() * 0.6, 1), leaf);
      b.position.set((r() - 0.5) * 1.2, 2.5 + r() * 1.4, (r() - 0.5) * 1.2); b.castShadow = true; t.add(b);
    }
    scene.add(t);
  };
  const pine = (x, z, s) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.4, 6), trunk); tr.position.y = 0.7; tr.castShadow = true; t.add(tr);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.4 - i * 0.35, 1.6, 8), M(0x3e9a52)); c.position.y = 1.6 + i * 0.9; c.castShadow = true; t.add(c); }
    scene.add(t);
  };
  for (let i = 0; i < 70; i++) {
    const side = r() < 0.5 ? -1 : 1;
    const x = side * (19 + r() * 50), z = -30 + r() * 110;
    (r() < 0.6 ? tree : pine)(x, z, 0.9 + r() * 0.8);
  }
  for (let i = 0; i < 30; i++) tree(-60 + r() * 120, 60 + r() * 40, 1 + r());
  for (let i = 0; i < 25; i++) pine(-60 + r() * 120, -30 - r() * 30, 1 + r());
  // 덤불
  const bushM = M(0x5cb84e);
  for (let i = 0; i < 40; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (16 + r() * 10), z = -10 + r() * 60;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 0.5, 1), bushM); b.position.set(x, 0.3, z); b.scale.y = 0.7; b.castShadow = true; scene.add(b);
  }
  // 꽃 (인스턴스)
  const flowerGeo = new THREE.IcosahedronGeometry(0.07, 0);
  const colors = [0xff6b9a, 0xffd23f, 0xffffff, 0xa77bff, 0xff8c42];
  for (const c of colors) {
    const n = 160; const im = new THREE.InstancedMesh(flowerGeo, M(c, { emissive: c, emissiveIntensity: 0.15 }), n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      let x = (r() - 0.5) * 70, z = -20 + r() * 90;
      if (Math.abs(x) < 15 && z > -6 && z < 3) x += Math.sign(x || 1) * 16; // 숨는 구역은 비움
      m.makeTranslation(x, 0.12, z); im.setMatrixAt(i, m);
    }
    scene.add(im);
  }
  // 먼 언덕
  const hillM = M(0x7cc46a, { roughness: 1 });
  for (let i = 0; i < 12; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(30 + r() * 30, 16, 10), hillM);
    const a = (i / 12) * Math.PI * 2; h.position.set(Math.cos(a) * 170, -18, 20 + Math.sin(a) * 170); h.scale.y = 0.6; scene.add(h);
  }
  // 뭉게구름
  const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.35, fog: false });
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + r() * 4, 2), cloudM); p.position.set(k * 5 - 10 + r() * 2, r() * 3, r() * 3); p.scale.y = 0.6; c.add(p); }
    c.position.set(-150 + r() * 300, 45 + r() * 30, -80 + r() * 260); c.scale.setScalar(0.8 + r()); scene.add(c); clouds.push(c);
  }
  // 울타리 (숨는 구역 뒤)
  const fence = M(0xfff1dd);
  for (let x = -18; x <= 18; x += 1.2) { const p = new THREE.Mesh(new RoundedBoxGeometry(0.14, 1.0, 0.08, 2, 0.03), fence); p.position.set(x, 0.5, -8.5); p.castShadow = true; scene.add(p); }
  for (const y of [0.35, 0.75]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(36.5, 0.1, 0.05), fence); rail.position.set(0, y, -8.45); rail.castShadow = true; scene.add(rail); }
  return { clouds };
}

// 처음 숨을 때 저격수 시야를 가리는 빛의 가림막
export function makeCurtain() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float t; uniform float a;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = vUv * vec2(30., 4.);
        float w = n(p * 1.3 + vec2(0., -t * 1.5)) * .6 + n(p * 3.1 + vec2(t * .7, -t * 2.6)) * .4;
        float bands = .5 + .5 * sin(vUv.x * 90. + t * 4. + w * 6.);
        vec3 c = mix(vec3(.55,.85,1.), vec3(1.,.96,.78), w);
        c = mix(c, vec3(1.), bands * .25);
        float edge = smoothstep(0., .08, vUv.y) * smoothstep(1., .82, vUv.y);
        float spark = step(.985, h(floor(p * 6.) + floor(t * 8.)));
        gl_FragColor = vec4(c + spark * .6, (.93 + .07 * w) * edge * a);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(32, 4.6), mat);
  m.position.set(0, 2.25, 1.6); m.renderOrder = 5;
  return m;
}
