// 바리케이드 스나이퍼 — 1:1 저격 vs 숨기 대결
import * as THREE from 'three';
import { makeRenderer, buildWorld, makeCurtain } from './world.js';
import { Barricade } from './barricade.js';
import { FX } from './fx.js';
import { Avatar, rayZones, SKIN_COLORS, HATS, loadAvatarAssets } from './avatar.js';
import { Match } from './match.js';
import { Bot } from './bot.js';
import { connect } from './net.js';
import { initAudio, sfx } from './audio.js';
import { RULES, DAMAGE, PART_NAME, MAP } from './config.js';
import { clamp, damp, rand } from './util.js';
import { Touch } from './touch.js';
import { dotTex } from './textures.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
const EYE = new THREE.Vector3(...MAP.SNIPER_EYE);
const ZOOMS = [26, 11, 5.5]; // 조준경 배율별 시야각(도)
const BASE_PITCH = Math.atan2(1.2 - EYE.y, EYE.z);

// ---- 저장된 설정 ----
const prefs = JSON.parse(localStorage.getItem('bsniper_prefs') || '{}');
const savePrefs = () => localStorage.setItem('bsniper_prefs', JSON.stringify(prefs));
prefs.name ??= ''; prefs.color ??= SKIN_COLORS[0]; prefs.hat ??= 'cap';

class Game {
  constructor() {
    this.renderer = makeRenderer($('#app'), qs.get('q') || 'high');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 4000);
    this.env = buildWorld(this.scene, this.renderer);
    this.fx = new FX(this.scene);
    // 바리케이드는 사람마다 따로 (숨는 사람의 것을 보여 준다)
    this.barricades = { A: new Barricade(this.scene, this.fx), B: new Barricade(this.scene, this.fx) }; this.built = {};
    this.curtain = makeCurtain(); this.scene.add(this.curtain); this.curtainA = 0;
    // 레이저
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beamGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: 0xff2a2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.dot.scale.setScalar(0.22);
    this.scene.add(this.beam, this.beamGlow, this.dot);
    this.laserPoint = null;

    this.avatars = { A: new Avatar({ color: prefs.color, hat: prefs.hat }), B: new Avatar({ color: SKIN_COLORS[1], hat: 'beanie' }) };
    for (const a of Object.values(this.avatars)) this.scene.add(a.group);
    this.names = { A: '나', B: '상대' };
    this.state = null; this.phaseEnd = 0;
    this.me = 'A'; this.host = true; this.link = null; this.bot = null; this.match = null;
    // 숨는 사람 조작
    this.hx = 0; this.hz = MAP.HIDER_START[1]; this.hry = 0; this.crouch = false; this.hy = 0; this.vy = 0; this.jumpReq = false; this.stepT = 0;
    this.remote = { x: 0, z: MAP.HIDER_START[1], ry: 0, c: 0, s: 0, h: 0 };
    // 저격수 조작
    this.yaw = 0; this.pitch = BASE_PITCH; this.zoom = 1; this.bolt = 0; this.recoil = 0;
    this.remoteAim = new THREE.Vector3(0, 0, -1); this.aimSmooth = new THREE.Vector3(0, 0, -1);
    this.keys = new Set(); this.sendT = 0; this.shake = 0; this.camX = 0;
    this.mode = 'title';
    this.barricades.A.build(12345); this.barricades.B.setVisible(false);
    this.input();
    this.touch = new Touch(this);
    addEventListener('resize', () => { this.renderer.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.loop());
  }

  // ===== 역할 =====
  get barricade() { return this.barricades[this.hiderId() || 'A']; }
  get opp() { return this.me === 'A' ? 'B' : 'A'; }
  get myRole() { return this.state ? (this.state.sniper === this.me ? 'sniper' : 'hider') : 'none'; }
  sniperId() { return this.state?.sniper; }
  hiderId() { return this.state ? (this.state.sniper === 'A' ? 'B' : 'A') : null; }
  hiderAvatar() { const h = this.hiderId(); return h ? this.avatars[h] : null; }

  send(m) { if (this.bot) return; this.link?.send(m); }

  // ===== 매치 시작 =====
  startSolo(level) {
    this.me = 'A'; this.host = true;
    this.names = { A: prefs.name || '나', B: 'BOT 깡총이' };
    this.avatars.B.setColor(SKIN_COLORS.find((c) => c !== prefs.color && c !== '#f4f4f4') ); this.avatars.B.setHat('bunny');
    this.bot = new Bot(this, 'B', level);
    this.beginMatch();
  }
  beginMatch() {
    this.match = new Match((s) => this.broadcastState(s), { first: qs.get('first') || (Math.random() < 0.5 ? 'A' : 'B') });
    this.state = null;
    this.match.start();
  }
  broadcastState(s) { this.applyState(s); this.send({ t: 'state', s }); }

  // ===== 상태 반영 =====
  applyState(s) {
    const prev = this.state; this.state = s;
    this.phaseEnd = performance.now() / 1000 + s.left;
    this.bot?.onState(s, prev);
    if (!prev || prev.turn !== s.turn || (prev.phase === 'over' && s.phase !== 'over')) this.setupTurn(s);
    if (!prev || prev.phase !== s.phase) this.onPhase(s, prev);
    this.hud();
  }

  setupTurn(s) {
    this.mode = 'play';
    $('#title').classList.add('hidden'); $('#lobby').classList.add('hidden'); $('#over').classList.add('hidden'); $('#hud').classList.remove('hidden');
    // 바리케이드는 매치 처음에만 새로 짓고, 부서진 상태는 다음 턴에도 그대로
    // 내 바리케이드와 상대 바리케이드는 따로다. 숨는 사람의 것을 보여 주고, 처음 쓸 때만 짓는다
    for (const id of ['A', 'B']) {
      const b = this.barricades[id];
      if (this.built[id] !== s.seeds[id]) { b.build(s.seeds[id]); this.built[id] = s.seeds[id]; }
      b.setVisible(id === this.hiderId());
    }
    const sn = this.avatars[s.sniper], hd = this.avatars[this.hiderId()];
    sn.revive(); hd.revive(); sn.group.visible = hd.group.visible = true;
    sn.setMode('sniper'); hd.setMode('hider');
    sn.group.position.set(0, 6.12, MAP.TOWER_Z + 0.35); sn.group.rotation.y = Math.PI;
    hd.group.position.set(MAP.HIDER_START[0], 0, MAP.HIDER_START[1]); hd.group.rotation.y = 0;
    this.hx = MAP.HIDER_START[0]; this.hz = MAP.HIDER_START[1]; this.hry = 0; this.crouch = false; this.hy = 0; this.vy = 0; this.jumpReq = false; this.stam = RULES.STAMINA; this.tired = false;
    this.remote = { x: this.hx, z: this.hz, y: 0, ry: 0, c: 0, s: 0, a: 0 };
    this.yaw = 0; this.pitch = BASE_PITCH; this.zoom = 1; this.bolt = 0; this.recoil = 0;
    this.remoteAim.set(0, Math.sin(BASE_PITCH), -Math.cos(BASE_PITCH)); this.aimSmooth.copy(this.remoteAim);
    this.curtainA = 1; this.curtain.visible = true;
    this.camX = 0;
    if (document.pointerLockElement && this.myRole !== 'sniper') document.exitPointerLock();
  }

  onPhase(s, prev) {
    const me = this.myRole;
    const nm = (id) => `<b style="color:${this.avatars[id].color}">${esc(this.names[id])}</b>`;
    switch (s.phase) {
      case 'intro':
        sfx.swap();
        this.banner(me === 'sniper' ? '🎯 당신이 저격수!' : '🛡️ 당신이 숨을 차례!', `${s.turn}번째 턴 · 저격수 ${nm(s.sniper)} · ${nm(this.hiderId())}의 바리케이드`, RULES.INTRO);
        break;
      case 'hide':
        sfx.shimmer();
        this.banner(me === 'sniper' ? '상대가 숨는 중…' : '빛이 가려 줄 때 숨으세요!', me === 'sniper' ? '빛의 가림막이 걷히면 저격 시작' : '판자 뒤 · 포대자루 뒤(웅크리기) · 상자 더미', 2.4);
        break;
      case 'shoot':
        sfx.go();
        this.banner(me === 'sniper' ? '저격 개시!' : '버텨라!', me === 'sniper' ? `총알 ${RULES.SHOTS}발 · 판자는 뚫린다` : '빨간 레이저를 보고 피하세요', 1.8);
        break;
      case 'after':
        this.banner('턴 종료', '역할을 바꿉니다', RULES.AFTER);
        break;
      case 'dead':
        this.hiderAvatar()?.die();
        this.banner(me === 'sniper' ? '명중! 쓰러뜨렸다!' : '쓰러졌다…', '', 3);
        break;
      case 'over': this.showOver(s); break;
    }
  }

  showOver(s) {
    if (document.pointerLockElement) document.exitPointerLock();
    const w = s.winner; const win = w === this.me;
    if (w === 'draw') sfx.swap(); else if (win) sfx.win(); else sfx.lose();
    $('#overTitle').textContent = w === 'draw' ? '무승부!' : win ? '승리! 🎉' : '패배…';
    $('#overTitle').className = w === 'draw' ? '' : win ? 'win' : 'lose';
    $('#overSub').innerHTML = `${esc(this.names.A)} <b>${s.hp.A}</b> : <b>${s.hp.B}</b> ${esc(this.names.B)}`;
    $('#again').classList.toggle('hidden', !this.host);
    $('#overWait').classList.toggle('hidden', this.host);
    $('#over').classList.remove('hidden');
    // 이긴 쪽을 보여준다
    const loser = w === 'A' ? 'B' : 'A';
    if (w !== 'draw') this.avatars[loser].die();
  }

  // ===== 상대 메시지 =====
  onRemote(m) {
    const from = this.opp;
    switch (m.t) {
      case 'hello': {
        this.names[from] = String(m.name || '상대').slice(0, 12);
        // 색이 겹치면 손님(B) 쪽 색을 바꾼다 (양쪽 화면이 같게)
        const rc = SKIN_COLORS.includes(m.color) ? m.color : SKIN_COLORS[1];
        const alt = (c) => SKIN_COLORS.find((x) => x !== c);
        if (this.host) this.avatars[from].setColor(rc === prefs.color ? alt(rc) : rc);
        else { this.avatars[from].setColor(rc); if (rc === prefs.color) this.avatars[this.me].setColor(alt(rc)); }
        this.avatars[from].setHat(HATS.some((h) => h.id === m.hat) ? m.hat : 'none');
        this.gotHello = true;
        this.lobbyUpdate();
        break;
      }
      case 'state': if (!this.host) this.applyState(m.s); break;
      case 'pose': if (this.hiderId() === from) Object.assign(this.remote, m); break;
      case 'aim': if (this.sniperId() === from) this.remoteAim.fromArray(m.d).normalize(); break;
      case 'shot':
        if (this.sniperId() !== from) break;
        this.applyShot(m, true);
        if (this.host) this.match.shot(from, m.res);
        break;
      case 'full': alert('방이 가득 찼습니다 (2명)'); location.reload(); break;
    }
  }

  // ===== 사격 =====
  aimDir() {
    const yaw = this.yaw, pitch = this.pitch + this.recoil;
    return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).normalize();
  }

  resolveShot(o, d) {
    const ray = new THREE.Ray(o.clone(), d.clone().normalize());
    const hits = this.barricade.raycast(ray, 140);
    const hz = this.hiderAvatar(); const zone = hz ? rayZones(ray, hz.zones()) : null;
    const groundT = ray.direction.y < 0 ? -ray.origin.y / ray.direction.y : Infinity;
    let mult = 1; const breaks = []; let end = null; let stopped = false; let bomb = null;
    for (const h of hits) {
      if (zone && zone.t < h.t) break;
      if (h.t > groundT) break;
      breaks.push({ id: h.piece.id, p: h.point.toArray().map((v) => +v.toFixed(3)) });
      if (h.piece.bomb) bomb = h.piece;
      if (h.piece.type === 'plank') { mult *= RULES.PLANK_PEN; continue; }
      if (h.piece.type === 'bag') { mult *= RULES.BAG_PEN; continue; } // 포대자루도 뚫린다
      if (h.piece.type === 'crate') { mult *= RULES.CRATE_PEN; continue; } // 상자도 뚫린다
      if (h.piece.type === 'drum') { mult *= RULES.DRUM_PEN; continue; } // 드럼통도 뚫린다
      end = h.point; stopped = true; break;
    }
    let hit = null;
    if (!stopped && zone && zone.t < groundT) { hit = { part: zone.part, dmg: Math.round(DAMAGE[zone.part] * mult), p: zone.point.toArray(), pen: mult < 1 }; end = zone.point; }
    if (!end) end = groundT < 200 ? ray.at(groundT, new THREE.Vector3()) : ray.at(140, new THREE.Vector3());
    // 폭탄 드럼통: 가까이 있던 숨는 사람도 피해
    let blast = null;
    if (bomb && hz) {
      const C = bomb.box.getCenter(new THREE.Vector3());
      const T = hz.group.position.clone().add(new THREE.Vector3(0, 0.85, 0));
      const d = T.distanceTo(C);
      if (d < RULES.BLAST_R) blast = { dmg: Math.max(8, Math.round(RULES.BOMB_DMG * (1 - d / RULES.BLAST_R) ** 0.8)), p: T.toArray().map((v) => +v.toFixed(3)) };
    }
    return { breaks, hit, blast, end: end.toArray(), ground: !stopped && !hit && groundT < 200 };
  }

  fire() {
    const s = this.state;
    if (!s || this.myRole !== 'sniper' || s.phase !== 'shoot' || s.shots >= RULES.SHOTS || this.bolt > 0) return;
    const d = this.aimDir();
    const res = this.resolveShot(EYE, d);
    const m = { t: 'shot', o: EYE.toArray(), d: d.toArray(), res };
    this.bolt = RULES.BOLT; this.recoil = 0.035;
    this.applyShot(m, false);
    // 상대 화면에도 항상 보낸다 (방장이 저격수일 때 빠져 있어서 숨는 쪽 바리케이드가 안 부서지던 버그)
    this.send(m);
    if (this.host) this.match.shot(this.me, res);
    setTimeout(() => sfx.bolt(), 380);
  }

  applyShot(m, remote) {
    const res = m.res; const D = new THREE.Vector3(...m.d).normalize();
    const sn = this.avatars[this.sniperId()];
    const mz = this.myRole === 'sniper' ? EYE.clone().add(new THREE.Vector3(0, -0.15, 0)).addScaledVector(D, 0.8) : (sn.muzzleWorld() || EYE.clone());
    const end = new THREE.Vector3(...res.end);
    if (this.myRole !== 'sniper') { this.fx.muzzle(mz, D); sfx.shot(true); setTimeout(() => sfx.whoosh(), 60); this.fx.tracer(mz, end); }
    else { sfx.shot(false); this.flash(0.25, true); this.fx.tracer(mz.addScaledVector(D, 6), end); }
    let snd = null;
    for (const b of res.breaks) snd = this.barricade.breakPiece(b.id, b.p, m.d) || snd;
    if (snd) sfx[snd]?.();
    if (snd === 'boom') { this.shake = Math.max(this.shake, this.myRole === 'hider' ? 0.7 : 0.3); if (this.myRole === 'sniper') this.popupScreen('폭탄 명중! 💥', 'head'); }
    if (res.blast) {
      const P = new THREE.Vector3(...res.blast.p);
      this.hiderAvatar()?.hit('torso');
      this.popup(P.clone().add(new THREE.Vector3(0, 0.7, 0)), `폭발 -${res.blast.dmg}`, 'head');
      if (this.myRole === 'hider') { this.flash(0.9); this.shake = 0.9; sfx.hurt(); } else this.hitmarker(true);
    }
    if (res.ground) { this.fx.dirt(end); sfx.dirt(); }
    if (res.hit) {
      const hd = this.hiderAvatar(); const P = new THREE.Vector3(...res.hit.p);
      hd?.hit(res.hit.part);
      this.fx.hitBurst(P, res.hit.part === 'head');
      sfx.hit(res.hit.part === 'head');
      const label = res.hit.part === 'head' ? `헤드샷! -${res.hit.dmg}` : `${PART_NAME[res.hit.part]} -${res.hit.dmg}`;
      this.popup(P.clone().add(new THREE.Vector3(0, 0.4, 0)), label + (res.hit.pen ? ' (관통)' : ''), res.hit.part === 'head' ? 'head' : 'dmg');
      if (this.myRole === 'hider') { this.flash(res.hit.part === 'head' ? 0.9 : 0.6); this.shake = 0.5; sfx.hurt(); }
      else this.hitmarker(res.hit.part === 'head');
    } else if (this.myRole === 'hider') { this.shake = Math.max(this.shake, 0.18); }
    else if (this.myRole === 'sniper' && !res.blast && snd !== 'boom') this.popupScreen('빗나감', 'miss');
  }

  // ===== 입력 =====
  input() {
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      this.keys.add(e.code);
      if (this.mode !== 'play') return;
      if (e.code === 'KeyC') this.crouch = !this.crouch;
      if (e.code === 'KeyI') { prefs.invX = !prefs.invX; savePrefs(); syncInvert(); this.popupScreen(`조준 좌우 ${prefs.invX ? '반전' : '기본'}`, 'miss'); }
      if (e.code === 'KeyK') { prefs.invY = !prefs.invY; savePrefs(); syncInvert(); this.popupScreen(`조준 상하 ${prefs.invY ? '반전' : '기본'}`, 'miss'); }
      if (e.code === 'KeyZ' || e.code === 'KeyR') this.cycleZoom(1);
      if (e.code === 'Space' || e.code === 'KeyE') { if (this.myRole === 'sniper') this.fire(); else if (e.code === 'Space' && !e.repeat) this.jumpReq = true; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    const cv = this.renderer.domElement;
    cv.addEventListener('mousedown', (e) => {
      initAudio();
      if (this.mode !== 'play' || this.myRole !== 'sniper') return;
      if (!document.pointerLockElement) { cv.requestPointerLock?.(); return; }
      if (e.button === 0) this.fire();
      if (e.button === 2) this.cycleZoom(1);
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === cv && this.myRole === 'sniper') this.look(e.movementX, e.movementY); });
    addEventListener('wheel', (e) => { if (this.mode === 'play' && this.myRole === 'sniper') this.cycleZoom((e.deltaY < 0 ? 1 : -1) * (prefs.wheelInvert ? -1 : 1), true); }, { passive: true });
  }
  look(dx, dy) {
    const k = 0.0022 * (ZOOMS[this.zoom] / 40);
    // 마우스를 오른쪽으로 → 조준도 오른쪽 (I: 좌우 반전, K: 상하 반전)
    this.yaw = clamp(this.yaw - dx * k * (prefs.invX ? -1 : 1), -0.4, 0.4);
    this.pitch = clamp(this.pitch - dy * k * (prefs.invY ? -1 : 1), BASE_PITCH - 0.14, BASE_PITCH + 0.12);
  }
  cycleZoom(d, noWrap) {
    const n = this.zoom + d;
    this.zoom = noWrap ? clamp(n, 0, ZOOMS.length - 1) : (n + ZOOMS.length) % ZOOMS.length;
    sfx.tick();
  }

  // ===== 매 프레임 =====
  loop() {
    const t = performance.now(); const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    const s = this.state;
    if (this.match && this.host) this.match.update();
    this.bot?.update(dt);
    if (this.mode === 'title' || this.mode === 'lobby') this.titleCam(dt);
    else if (s) { this.updateHider(dt); this.updateSniper(dt); this.updateLaser(dt); this.updateCamera(dt); this.updateTimer(); }
    this.barricade.update(dt); // 지금 보이는 바리케이드만
    this.fx.update(dt);
    // 가림막
    const wantCurtain = s && ['intro', 'hide'].includes(s.phase) ? 1 : 0;
    this.curtainA = damp(this.curtainA, wantCurtain, wantCurtain ? 8 : 2.2, dt);
    this.curtain.material.uniforms.a.value = this.curtainA; this.curtain.material.uniforms.t.value = t / 1000;
    this.curtain.visible = this.curtainA > 0.01 && this.mode === 'play';
    // 구름, 깃발
    for (const c of this.env.deco.clouds) { c.position.x += dt * 0.8; if (c.position.x > 170) c.position.x = -170; }
    const flag = this.scene.userData.flag; if (flag) { const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.5; p.setZ(i, Math.sin(t / 250 + x * 5) * 0.08 * x); } p.needsUpdate = true; }
    this.renderer.render(this.scene, this.camera);
    this.touch.update();
  }

  updateHider(dt) {
    const s = this.state; const hid = this.hiderId(); const av = this.avatars[hid];
    const canMove = ['hide', 'shoot'].includes(s.phase) && !av.dead;
    if (hid === this.me) {
      let mx = 0, mz = 0;
      const K = this.keys;
      if (K.has('KeyA') || K.has('ArrowLeft')) mx += 1;   // 카메라가 +z를 보므로 왼쪽 = +x
      if (K.has('KeyD') || K.has('ArrowRight')) mx -= 1;
      if (K.has('KeyW') || K.has('ArrowUp')) mz += 1;
      if (K.has('KeyS') || K.has('ArrowDown')) mz -= 1;
      if (this.touch.move) { mx -= this.touch.move.x; mz -= this.touch.move.y; }
      // 달리기는 기력을 쓴다
      const wantRun = (K.has('ShiftLeft') || K.has('ShiftRight') || this.touch.run) && !this.crouch;
      if (this.stam <= 0) this.tired = true;
      if (this.tired && this.stam >= RULES.STAMINA_MIN) this.tired = false;
      const run = wantRun && !this.tired && Math.hypot(mx, mz) > 0.05 && canMove;
      this.stam = run ? Math.max(0, this.stam - dt) : Math.min(RULES.STAMINA, this.stam + dt * RULES.STAMINA_REGEN);
      const sb = $('#stam'); sb.firstElementChild.style.width = `${(this.stam / RULES.STAMINA) * 100}%`; sb.classList.toggle('tired', !!this.tired); sb.classList.toggle('full', this.stam >= RULES.STAMINA);
      if (!canMove) { mx = mz = 0; this.jumpReq = false; }
      // 점프
      const onGround = this.hy <= 0;
      if (this.jumpReq && onGround) { this.vy = RULES.JUMP; this.crouch = false; sfx.step(); }
      this.jumpReq = false;
      if (!onGround || this.vy > 0) { this.vy -= RULES.GRAVITY * dt; this.hy = Math.max(0, this.hy + this.vy * dt); if (this.hy <= 0) { this.vy = 0; sfx.step(); } }
      const air = this.hy > 0;
      const len = Math.hypot(mx, mz);
      const sp = this.crouch ? RULES.SPEED.crouch : run ? RULES.SPEED.run : RULES.SPEED.walk;
      let speed = 0;
      if (len > 0.05) {
        const k = Math.min(1, len);
        const vx = (mx / len) * sp * k, vz = (mz / len) * sp * k;
        this.hx = clamp(this.hx + vx * dt, -MAP.HIDE_X, MAP.HIDE_X);
        this.hz = clamp(this.hz + vz * dt, MAP.HIDE_Z0, MAP.HIDE_Z1);
        speed = sp * k;
        this.hry = Math.atan2(vx, vz);
        this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 1.1; if (!this.crouch && !air) sfx.step(); }
      } else this.hry = damp(this.hry, 0, 4, dt);
      av.group.position.set(this.hx, this.hy, this.hz);
      av.group.rotation.y = lerpAngle(av.group.rotation.y, this.hry, Math.min(1, dt * 12));
      av.crouchFlag = this.crouch;
      av.animate(dt, speed, this.crouch, air);
      this.sendT -= dt;
      if (this.sendT <= 0) { this.sendT = 0.05; this.send({ t: 'pose', x: +this.hx.toFixed(3), z: +this.hz.toFixed(3), ry: +this.hry.toFixed(2), c: this.crouch ? 1 : 0, s: +speed.toFixed(2), y: +this.hy.toFixed(3), a: air ? 1 : 0 }); }
    } else {
      const r = this.remote;
      const p = av.group.position;
      p.x = damp(p.x, r.x, 14, dt); p.z = damp(p.z, r.z, 14, dt); p.y = damp(p.y, r.y || 0, 18, dt);
      av.group.rotation.y = lerpAngle(av.group.rotation.y, r.ry, Math.min(1, dt * 12));
      av.crouchFlag = !!r.c;
      av.animate(dt, r.s, !!r.c, !!r.a);
    }
    // 저격수 아바타
    const sn = this.avatars[s.sniper];
    sn.aimDir.copy(s.sniper === this.me ? this.aimDir() : this.aimSmooth);
    sn.group.visible = s.sniper !== this.me;
    sn.animate(dt, 0, false);
  }

  updateSniper(dt) {
    const s = this.state;
    if (s.sniper === this.me) {
      if (this.touch.look) { this.look(this.touch.look.x, this.touch.look.y); this.touch.look = null; }
      this.bolt -= dt; this.recoil = damp(this.recoil, 0, 6, dt);
      this.sendT -= dt;
      if (this.sendT <= 0) { this.sendT = 0.05; const d = this.aimDir(); this.send({ t: 'aim', d: [+d.x.toFixed(4), +d.y.toFixed(4), +d.z.toFixed(4)] }); }
    } else {
      this.aimSmooth.lerp(this.remoteAim, Math.min(1, dt * 14)).normalize();
    }
  }

  updateLaser() {
    const s = this.state;
    const dir = s.sniper === this.me ? this.aimDir() : this.aimSmooth.clone();
    const ray = new THREE.Ray(EYE.clone(), dir);
    const hits = this.barricade.raycast(ray, 140);
    const hz = this.hiderAvatar(); const zone = hz ? rayZones(ray, hz.zones()) : null;
    const groundT = dir.y < 0 ? -EYE.y / dir.y : 140;
    let t = Math.min(groundT, 140);
    if (hits.length) t = Math.min(t, hits[0].t);
    if (zone) t = Math.min(t, zone.t);
    const P = ray.at(t, new THREE.Vector3());
    this.laserPoint = P;
    const sn = this.avatars[s.sniper];
    const from = s.sniper === this.me ? EYE.clone().add(new THREE.Vector3(0.05, -0.16, 0)).addScaledVector(dir, 0.6) : (sn.laserWorld() || EYE);
    const len = from.distanceTo(P);
    for (const b of [this.beam, this.beamGlow]) { b.position.copy(from); b.lookAt(P); b.scale.set(1, 1, len); }
    const on = s.phase !== 'over' && s.phase !== 'intro' && !(s.phase === 'after' && s.shots >= RULES.SHOTS) && s.phase !== 'dead';
    this.beam.visible = this.beamGlow.visible = on && s.sniper !== this.me; // 내 조준경에서는 점만
    this.dot.visible = on;
    this.dot.position.copy(P).addScaledVector(dir, -0.03);
    const pulse = 0.85 + Math.sin(performance.now() / 90) * 0.15;
    this.dot.scale.setScalar((s.sniper === this.me ? 0.12 : 0.26) * pulse);
    // 레이저가 나에게 닿고 있으면 경고
    $('#danger').classList.toggle('on', on && this.myRole === 'hider' && zone && zone.t <= t + 0.01 && s.phase === 'shoot');
  }

  updateCamera(dt) {
    const cam = this.camera;
    const sniper = this.myRole === 'sniper';
    $('#scope').classList.toggle('hidden', !sniper);
    $('#stam').classList.toggle('hidden', sniper);
    document.body.classList.toggle('as-sniper', sniper);
    if (sniper) {
      cam.position.copy(EYE);
      const d = this.aimDir();
      cam.lookAt(EYE.clone().add(d));
      const f = ZOOMS[this.zoom];
      if (Math.abs(cam.fov - f) > 0.01) { cam.fov = damp(cam.fov, f, 14, dt); cam.updateProjectionMatrix(); }
    } else {
      // 숨는 사람: 바리케이드 뒤에서 저격수 쪽을 보는 고정 시점 (좌우로만 살짝 따라감)
      const hx = this.avatars[this.hiderId()].group.position.x;
      this.camX = damp(this.camX, hx * 0.55, 3, dt);
      const portrait = innerHeight > innerWidth;
      cam.position.set(this.camX, portrait ? 5.2 : 4.3, portrait ? -15 : -12.2);
      cam.lookAt(this.camX * 0.55, 1.9, 14);
      const f = portrait ? 62 : 48;
      if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
    }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt); const k = this.shake * 0.12; cam.position.x += rand(-k, k); cam.position.y += rand(-k, k); }
  }

  titleCam(dt) {
    const a = this.avatars[this.me], o = this.avatars[this.opp];
    a.group.position.set(0, 0, -5.6); a.group.visible = true;
    a.group.rotation.y += dt * 0.6;
    a.animate(dt, 0, false);
    o.group.visible = this.mode === 'lobby' && !!this.link?.conn && !!this.gotHello;
    if (o.group.visible) { o.group.position.set(1.6, 0, -5.6); o.group.rotation.y = -0.5; o.animate(dt, 0, false); a.group.position.x = -1.2; }
    const cam = this.camera;
    const portrait = innerHeight > innerWidth;
    cam.position.set(portrait ? 0 : -1.1, portrait ? 1.5 : 1.25, portrait ? -1.2 : -1.1);
    cam.lookAt(portrait ? 0 : -2.3, portrait ? 0.55 : 0.95, -5.6);
    if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); }
    this.beam.visible = this.beamGlow.visible = this.dot.visible = false;
  }

  // ===== HUD =====
  hud() {
    const s = this.state; if (!s) return;
    for (const [el, id] of [['#pA', this.me], ['#pB', this.opp]]) {
      const box = $(el);
      box.querySelector('.nm').textContent = this.names[id] + (id === this.me && this.names[id] !== '나' ? ' (나)' : '');
      box.querySelector('.nm').style.color = this.avatars[id].color;
      box.querySelector('.fill').style.width = `${s.hp[id]}%`;
      box.querySelector('.fill').classList.toggle('low', s.hp[id] <= 35);
      box.querySelector('.num').textContent = s.hp[id];
      box.querySelector('.role').textContent = s.sniper === id ? '🎯 저격' : '🛡️ 숨기';
    }
    $('#turnInfo').textContent = `${s.turn}번째 턴`;
    const ammo = $('#ammo'); ammo.innerHTML = '';
    for (let i = 0; i < RULES.SHOTS; i++) { const b = document.createElement('i'); if (i < s.shots) b.className = 'spent'; ammo.appendChild(b); }
    $('#help').innerHTML = this.myRole === 'sniper'
      ? '<span><kbd>마우스</kbd> 조준</span><span><kbd>클릭</kbd> 발사</span><span><kbd>휠·우클릭</kbd> 배율</span><span><kbd>I</kbd> 좌우 반전</span><span><kbd>K</kbd> 상하 반전</span>'
      : '<span><kbd>A D</kbd> 좌우</span><span><kbd>W S</kbd> 앞뒤</span><span><kbd>Shift</kbd> 달리기</span><span><kbd>Space</kbd> 점프</span><span><kbd>C</kbd> 웅크리기</span>';
    this.touch.setRole(this.myRole);
  }
  updateTimer() {
    const s = this.state;
    const left = Math.max(0, this.phaseEnd - performance.now() / 1000);
    const el = $('#timer');
    if (s.phase === 'hide') { el.textContent = `숨기 ${Math.ceil(left)}`; el.className = 'hide'; }
    else if (s.phase === 'shoot') { el.textContent = `${Math.ceil(left)}`; el.className = left < 6 ? 'urgent' : ''; }
    else { el.textContent = ''; el.className = ''; }
    if (s.phase === 'hide' || (s.phase === 'shoot' && left < 6)) { const sec = Math.ceil(left); if (sec !== this.lastTick && sec <= 3 && sec > 0) { this.lastTick = sec; sfx.tick(); } }
    // 조준경 상태
    if (this.myRole === 'sniper') {
      $('#zoomTxt').textContent = ['2x', '5x', '10x'][this.zoom];
      $('#scope').classList.toggle('reloading', this.bolt > 0);
      $('#lockHint').classList.toggle('hidden', !!document.pointerLockElement || this.touch.enabled);
    }
    const sn = this.avatars[s.sniper];
    void sn;
  }

  banner(title, sub, dur) {
    const b = $('#banner'); b.innerHTML = `<div class="bt">${title}</div>${sub ? `<div class="bs">${sub}</div>` : ''}`;
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), dur * 1000);
  }
  popup(P, text, kind) {
    const v = P.clone().project(this.camera);
    if (v.z > 1) return;
    const el = document.createElement('div'); el.className = `pop ${kind}`; el.textContent = text;
    el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    $('#popups').appendChild(el); setTimeout(() => el.remove(), 1600);
  }
  popupScreen(text, kind) {
    const el = document.createElement('div'); el.className = `pop ${kind}`; el.textContent = text;
    el.style.left = '50%'; el.style.top = '58%'; $('#popups').appendChild(el); setTimeout(() => el.remove(), 1300);
  }
  hitmarker(head) { const h = $('#hitmark'); h.className = head ? 'head' : ''; void h.offsetWidth; h.classList.add('on'); }
  flash(k, white) { const f = $('#hitflash'); f.classList.toggle('white', !!white); f.style.opacity = k; setTimeout(() => { f.style.opacity = 0; }, 90); }

  // ===== 로비 (온라인) =====
  async online(room) {
    this.mode = 'lobby';
    $('#title').classList.add('hidden'); $('#lobby').classList.remove('hidden');
    $('#lobbyRoom').textContent = room;
    $('#lobbyMsg').textContent = '연결 중…';
    try {
      this.link = await connect(room, {
        onMessage: (m) => this.onRemote(m),
        onPeer: (st) => setTimeout(() => {
          if (st === 'open') { this.link.send({ t: 'hello', name: prefs.name || '플레이어', color: prefs.color, hat: prefs.hat }); this.lobbyUpdate(); }
          else { this.lobbyUpdate(); if (this.mode === 'play') { alert('상대와 연결이 끊어졌습니다'); location.reload(); } }
        }, 0),
        onStatus: (t) => { $('#lobbyMsg').textContent = t; },
      });
      this.host = this.link.host; this.me = this.host ? 'A' : 'B';
      this.names[this.me] = prefs.name || '나';
      this.avatars[this.me].setColor(prefs.color); this.avatars[this.me].setHat(prefs.hat);
      this.lobbyUpdate();
    } catch (e) { $('#lobbyMsg').textContent = e.message; }
  }
  lobbyUpdate() {
    if (this.mode !== 'lobby') return;
    const ok = !!this.link?.conn;
    $('#lobbyMsg').textContent = ok ? `상대: ${this.names[this.opp]}` : (this.link ? '상대를 기다리는 중… 친구에게 방 코드를 알려 주세요' : '연결 중…');
    $('#lobbyStart').classList.toggle('hidden', !(ok && this.host));
    $('#lobbyWait').classList.toggle('hidden', !(ok && !this.host));
  }
}

function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ===== 시작 화면 · 스킨 =====
const game = new Game();
window.game = game;

function skinUI() {
  const cp = $('#colorPick'); cp.innerHTML = '';
  for (const c of SKIN_COLORS) {
    const b = document.createElement('button'); b.className = 'sw' + (c === prefs.color ? ' on' : ''); b.style.background = c; b.title = c;
    b.onclick = () => { prefs.color = c; savePrefs(); game.avatars[game.me].setColor(c); skinUI(); };
    cp.appendChild(b);
  }
  const hp = $('#hatPick'); hp.innerHTML = '';
  for (const h of HATS) {
    const b = document.createElement('button'); b.className = 'hat' + (h.id === prefs.hat ? ' on' : ''); b.textContent = h.name;
    b.onclick = () => { prefs.hat = h.id; savePrefs(); game.avatars[game.me].setHat(h.id); skinUI(); };
    hp.appendChild(b);
  }
}
skinUI();
$('#name').value = prefs.name;
$('#wheelDir').value = prefs.wheelInvert ? 'invert' : 'normal';
function syncInvert() { $('#invX').checked = !!prefs.invX; $('#invY').checked = !!prefs.invY; }
syncInvert();
$('#invX').addEventListener('change', () => { prefs.invX = $('#invX').checked; savePrefs(); });
$('#invY').addEventListener('change', () => { prefs.invY = $('#invY').checked; savePrefs(); });
$('#wheelDir').addEventListener('change', () => { prefs.wheelInvert = $('#wheelDir').value === 'invert'; savePrefs(); });
$('#name').addEventListener('input', () => { prefs.name = $('#name').value.trim().slice(0, 12); savePrefs(); });
$('#room').value = (qs.get('room') || '').toUpperCase();
$('#soloBtn').onclick = () => { initAudio(); game.startSolo($('#level').value); };
$('#onlineBtn').onclick = () => {
  initAudio();
  let code = $('#room').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!code) code = Math.random().toString(36).slice(2, 7).toUpperCase();
  $('#room').value = code;
  history.replaceState(null, '', `?room=${code}`);
  game.online(code);
};
$('#copyLink').onclick = () => { navigator.clipboard?.writeText(location.href); $('#copyLink').textContent = '복사됨!'; setTimeout(() => { $('#copyLink').textContent = '🔗 초대 링크 복사'; }, 1500); };
$('#lobbyGo').onclick = () => { game.beginMatch(); };
$('#again').onclick = () => { game.beginMatch(); };
$('#toTitle').onclick = () => location.href = location.pathname;
loadAvatarAssets().then(() => document.body.classList.add('loaded'));

// 테스트용: ?auto=solo
if (qs.get('auto') === 'solo') setTimeout(() => game.startSolo(qs.get('level') || 'normal'), 300);
