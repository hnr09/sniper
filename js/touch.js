// 모바일 조작: 왼쪽 조이스틱(숨기), 화면 드래그(조준), 버튼
const $ = (s) => document.querySelector(s);
export class Touch {
  constructor(game) {
    this.g = game; this.move = null; this.run = false; this.look = null; this.breath = false;
    this.enabled = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
    const root = $('#touch');
    if (!this.enabled) { root.remove(); return; }
    document.body.classList.add('touch');
    const joy = $('#joy'), knob = $('#joyKnob');
    let jid = null, c = null;
    joy.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; jid = t.identifier; const r = joy.getBoundingClientRect(); c = { x: r.left + r.width / 2, y: r.top + r.height / 2, R: r.width / 2 }; this.jmove(t, c, knob); e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === jid) this.jmove(t, c, knob);
        if (t.identifier === this.lid) { const dx = t.clientX - this.lx, dy = t.clientY - this.ly; this.lx = t.clientX; this.ly = t.clientY; this.look = { x: (this.look?.x || 0) + dx * 1.3, y: (this.look?.y || 0) + dy * 1.3 }; }
      }
    }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === jid) { jid = null; this.move = null; knob.style.transform = ''; } if (t.identifier === this.lid) this.lid = null; } };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
    // 조준 드래그 (저격수)
    $('#lookPad').addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; this.lid = t.identifier; this.lx = t.clientX; this.ly = t.clientY; e.preventDefault(); }, { passive: false });
    const btn = (id, down, up) => { const b = $(id); b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); down(); }, { passive: false }); b.addEventListener('touchend', (e) => { e.preventDefault(); b.classList.remove('on'); up?.(); }); };
    btn('#tCrouch', () => { this.g.crouch = !this.g.crouch; });
    btn('#tRun', () => { this.run = true; }, () => { this.run = false; });
    btn('#tHeal', () => this.g.useKit());
    btn('#tFire', () => this.g.fire());
    btn('#tZoom', () => this.g.cycleZoom(1));
    btn('#tBreath', () => { this.breath = true; }, () => { this.breath = false; });
  }
  jmove(t, c, knob) {
    let dx = t.clientX - c.x, dy = t.clientY - c.y; const d = Math.hypot(dx, dy);
    if (d > c.R) { dx *= c.R / d; dy *= c.R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    this.move = { x: dx / c.R, y: dy / c.R };
  }
  setRole(role) { if (!this.enabled) return; document.body.dataset.role = role; }
  update() { if (this.enabled) $('#tCrouch')?.classList.toggle('active', this.g.crouch); }
}
