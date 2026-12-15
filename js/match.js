// 매치 진행 (방장 쪽에서만 돈다): 턴 → 숨기 → 저격 → 역할 교대 … 체력 0 또는 라운드 끝
import { RULES } from './config.js';

export class Match {
  // emit(state): 내 화면과 상대에게 상태를 보낸다
  constructor(emit, { first = 'A' } = {}) {
    this.emit = emit;
    this.s = { turn: 0, sniper: first === 'A' ? 'B' : 'A', phase: 'intro', seeds: { A: 0, B: 0 }, hp: { A: RULES.HP, B: RULES.HP }, shots: 0, winner: null };
    // 바리케이드는 사람마다 따로, 매치 동안 한 번만 짓는다 (부서진 채로 남는다)
    this.s.seeds.A = Math.floor(Math.random() * 2 ** 31);
    do { this.s.seeds.B = Math.floor(Math.random() * 2 ** 31); } while (this.s.seeds.B === this.s.seeds.A);
    this.endsAt = 0;
  }
  get hider() { return this.s.sniper === 'A' ? 'B' : 'A'; }
  start() { this.nextTurn(); }
  set(phase, dur) { this.s.phase = phase; this.endsAt = performance.now() / 1000 + dur; this.push(); }
  push() { this.emit({ ...this.s, hp: { ...this.s.hp }, seeds: { ...this.s.seeds }, left: Math.max(0, this.endsAt - performance.now() / 1000) }); }

  nextTurn() {
    const s = this.s;
    s.turn++; s.sniper = s.sniper === 'A' ? 'B' : 'A'; s.shots = 0;
    this.set('intro', RULES.INTRO);
  }
  finish(winner) {
    const s = this.s;
    if (winner === undefined) winner = s.hp.A === s.hp.B ? 'draw' : s.hp.A > s.hp.B ? 'A' : 'B';
    s.winner = winner; this.set('over', 9999);
  }

  update() {
    if (this.s.phase === 'over') return;
    if (performance.now() / 1000 < this.endsAt) return;
    switch (this.s.phase) {
      case 'intro': return this.set('hide', RULES.HIDE);
      case 'hide': return this.set('shoot', RULES.SHOOT);
      case 'shoot': return this.set('after', RULES.AFTER * 0.6);
      case 'after': return this.nextTurn();
      case 'dead': return this.finish(this.s.sniper);
    }
  }

  // 저격수의 총알 결과
  shot(by, res) {
    const s = this.s;
    if (by !== s.sniper || s.phase !== 'shoot' || s.shots >= RULES.SHOTS) return false;
    s.shots++;
    const dmg = (res.hit?.dmg || 0) + (res.blast?.dmg || 0);
    if (dmg) s.hp[this.hider] = Math.max(0, s.hp[this.hider] - dmg);
    if (s.hp[this.hider] <= 0) { this.set('dead', 3.2); return true; }
    if (s.shots >= RULES.SHOTS) this.set('after', RULES.AFTER);
    else this.push();
    return true;
  }
}
