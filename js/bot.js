// 혼자 할 때의 상대 BOT. 네트워크 상대와 똑같은 메시지(pose/aim/shot)를 만든다.
import * as THREE from 'three';
import { MAP, RULES } from './config.js';
import { clamp, rand } from './util.js';

export class Bot {
  constructor(game, id = 'B', level = 'normal') {
    this.g = game; this.id = id; this.level = level;
    this.x = 0; this.z = MAP.HIDER_START[1]; this.crouch = false; this.speed = 0; this.ry = 0;
    this.target = null; this.think = 0; this.dodgeT = 0;
    this.aim = new THREE.Vector3(0, 1.2, 0); this.aimGoal = this.aim.clone(); this.dwell = 0; this.bolt = 0; this.sendT = 0;
  }
  send(m) { this.g.onRemote({ ...m, _bot: true }); }

  // 상태가 바뀔 때
  onState(s, prev) {
    if (!prev || prev.turn !== s.turn) {
      this.x = MAP.HIDER_START[0]; this.z = MAP.HIDER_START[1]; this.crouch = false; this.target = null; this.stam = RULES.STAMINA; this.tired = false;
      this.aim.set(rand(-6, 6), 1.2, 0); this.aimGoal.copy(this.aim); this.dwell = rand(1.5, 3); this.plan = null;
    }
  }

  // x에서 바닥부터 이어진 가림막 높이
  coverAt(x) {
    const list = [];
    for (const p of this.g.barricade.pieces.values()) if (p.alive && p.box.min.x <= x && p.box.max.x >= x) list.push(p.box);
    list.sort((a, b) => a.min.y - b.min.y);
    let h = 0; for (const b of list) { if (b.min.y <= h + 0.06) h = Math.max(h, b.max.y); }
    return h;
  }
  pickSpot(avoidX = null) {
    const c = [];
    for (let x = -MAP.HIDE_X + 0.3; x <= MAP.HIDE_X - 0.3; x += 0.35) {
      const h = Math.min(this.coverAt(x - 0.25), this.coverAt(x), this.coverAt(x + 0.25));
      if (h < 1.1) continue;
      let w = h >= 2 ? 1 : 0.8;
      if (avoidX != null) w *= clamp(Math.abs(x - avoidX) / 4, 0.05, 1.5);
      w *= 1 / (1 + Math.abs(x - this.x) * 0.08);
      c.push({ x, crouch: h < 1.9, w: w * (0.5 + Math.random()) });
    }
    c.sort((a, b) => b.w - a.w);
    return c[0] || { x: 0, crouch: true };
  }

  update(dt) {
    const s = this.g.state; if (!s || s.phase === 'over') return;
    const amSniper = s.sniper === this.id;
    if (amSniper) this.sniper(dt, s); else this.hider(dt, s);
  }

  hider(dt, s) {
    if (s.phase === 'intro' || s.phase === 'dead') { this.pose(0); return; }
    if (this.g.state.hp[this.id] <= 0) return;
    const laser = this.g.laserPoint; // 저격수 레이저가 닿은 곳
    this.think -= dt;
    if (!this.target) this.target = this.pickSpot();
    // 레이저가 가까이 오면 피한다 (반응 시간 있음)
    if (s.phase === 'shoot' && laser && Math.abs(laser.x - this.x) < 1.5 && laser.z < 1 && this.think <= 0) {
      this.think = rand(0.35, 0.8) * (this.level === 'hard' ? 0.6 : 1);
      if (Math.random() < 0.75) this.target = this.pickSpot(laser.x);
    }
    const dx = this.target.x - this.x;
    if (this.stam == null) this.stam = RULES.STAMINA;
    if (this.stam <= 0) this.tired = true;
    if (this.tired && this.stam >= RULES.STAMINA_MIN) this.tired = false;
    const run = !this.tired && Math.abs(dx) > 2.5 && (s.phase === 'hide' || Math.random() < 0.02 || this.running);
    this.running = run;
    this.stam = run ? Math.max(0, this.stam - dt) : Math.min(RULES.STAMINA, this.stam + dt * RULES.STAMINA_REGEN);
    const exposed = this.coverAt(this.x) < 1.1;
    const v = Math.abs(dx) < 0.05 ? 0 : (run ? RULES.SPEED.run : exposed ? RULES.SPEED.walk : this.target.crouch ? RULES.SPEED.crouch : RULES.SPEED.walk);
    const step = Math.sign(dx) * Math.min(Math.abs(dx), v * dt);
    this.x = clamp(this.x + step, -MAP.HIDE_X, MAP.HIDE_X);
    this.z += (-1.35 - this.z) * Math.min(1, dt * 2);
    const near = Math.abs(dx) < 0.6;
    this.crouch = near ? this.target.crouch || this.coverAt(this.x) < 1.9 : (!run && this.coverAt(this.x) < 1.9 && this.coverAt(this.x) >= 1.0);
    this.ry = v > 0 ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : 0;
    this.pose(Math.abs(step) / Math.max(dt, 1e-3));
    // 가끔 자리를 옮긴다
    if (near && Math.random() < dt * 0.06) this.target = this.pickSpot(this.x);
  }
  pose(speed) {
    this.send({ t: 'pose', x: this.x, z: this.z, y: 0, ry: this.ry, c: this.crouch ? 1 : 0, s: speed, a: 0 });
  }

  sniper(dt, s) {
    const eye = new THREE.Vector3(...MAP.SNIPER_EYE);
    this.bolt -= dt;
    // 숨는 사람이 보이는지 (몸통/머리로 광선)
    const hider = this.g.hiderAvatar();
    let seen = null;
    if (hider && s.phase === 'shoot') {
      const zs = hider.zones().filter((z) => z.part === 'torso' || z.part === 'head');
      if (this.level !== 'hard' && Math.random() < 0.6) zs.reverse(); // 보통은 몸통을 더 노린다
      for (const z of zs) {
        const p = z.a.clone().lerp(z.b, 0.5);
        const dir = p.clone().sub(eye).normalize();
        const hits = this.g.barricade.raycast(new THREE.Ray(eye, dir), p.distanceTo(eye));
        if (!hits.length) { seen = p; break; }
      }
    }
    this.dwell -= dt;
    // 숨는 사람이 폭탄 드럼통 근처에 있으면 폭탄을 노린다
    const bomb = this.g.barricade.bomb;
    if (bomb && hider && s.phase === 'shoot' && this.plan !== 'bomb' && this.bombCool <= 0) {
      const C = bomb.box.getCenter(new THREE.Vector3());
      const d = Math.hypot(hider.group.position.x - C.x, hider.group.position.z - C.z);
      this.bombCool = 0.5; // 0.5초마다 판단
      if (d < RULES.BLAST_R * 0.8 && Math.random() < (this.level === 'hard' ? 0.9 : 0.6)) {
        this.plan = 'bomb'; this.aimGoal.copy(C); this.dwell = rand(0.35, 0.8) * (this.level === 'hard' ? 0.7 : 1);
      }
    }
    this.bombCool = (this.bombCool || 0) - dt;
    if (this.plan === 'bomb' && !bomb) this.plan = null;
    if (this.plan === 'bomb') { /* 폭탄 조준 유지 */ }
    else if (seen) {
      if (this.plan !== 'seen') { this.plan = 'seen'; this.dwell = rand(0.4, 0.8) * (this.level === 'hard' ? 0.7 : 1); }
      this.aimGoal.copy(seen);
    } else if (this.plan === 'seen') { this.plan = 'fire'; this.dwell = Math.max(this.dwell, rand(0.2, 0.5)); }
    if (this.plan !== 'seen' && this.plan !== 'fire' && this.plan !== 'bomb' && this.dwell <= 0) {
      if (s.phase === 'shoot' && this.bolt <= 0) {
        this.plan = 'fire';
        const hp = hider ? hider.group.position : new THREE.Vector3();
        const smart = Math.random() < (this.level === 'hard' ? 0.75 : 0.55);
        const crouched = hider && hider.crouchFlag;
        this.aimGoal.set(smart ? hp.x + rand(-1.1, 1.1) : rand(-MAP.HIDE_X, MAP.HIDE_X), crouched ? rand(0.6, 1.0) : rand(0.9, 1.5), 0);
        this.dwell = rand(0.6, 1.4);
      } else { this.plan = 'look'; this.aimGoal.set(rand(-12, 12), rand(0.6, 1.8), 0); this.dwell = rand(0.8, 2); }
    }
    // 레이저를 부드럽게 움직인다
    const k = this.plan === 'seen' || this.plan === 'bomb' ? 7 : 3.2;
    this.aim.lerp(this.aimGoal, Math.min(1, dt * k));
    const dir = this.aim.clone().sub(eye).normalize();
    this.send({ t: 'aim', d: [dir.x, dir.y, dir.z] });
    if ((this.plan === 'fire' || this.plan === 'seen' || this.plan === 'bomb') && this.dwell <= 0 && s.phase === 'shoot' && this.bolt <= 0 && this.aim.distanceTo(this.aimGoal) < 0.15) {
      const spread = this.plan === 'seen' ? 0.004 : 0.002;
      dir.x += rand(-spread, spread); dir.y += rand(-spread, spread); dir.normalize();
      const res = this.g.resolveShot(eye, dir);
      this.send({ t: 'shot', o: eye.toArray(), d: dir.toArray(), res });
      this.bolt = RULES.BOLT + rand(0.3, 1.2); this.plan = null; this.dwell = rand(0.6, 1.6);
    }
  }
}
