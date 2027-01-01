// Lái tay: bàn phím, tay cầm (Gamepad API) và cảm ứng. Cùng một bộ nút giả lập V5 Controller cho chương trình của người dùng.
import { CLAW_CLOSED } from '../core/robot.js';
import { CLEAR } from '../core/ai.js';
import { liftTFor } from '../core/spec.js';
import { GOALS, LOADERS, STEP, DEG, wrap } from '../core/constants.js';

const KB = { L1: 'KeyR', L2: 'KeyF', R1: 'KeyT', R2: 'KeyG', Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight', X: 'KeyZ', B: 'KeyX', Y: 'KeyC', A: 'KeyV' };
export const KEYS = [['W S', 'tiến, lùi'], ['A D', 'quay trái, phải'], ['Q E', 'đi ngang (mecanum, X-drive)'], ['R F', 'nâng, hạ tay'], ['Space', 'đóng, mở kẹp'], ['X', 'lật vật 180°'], ['C', 'xoay cổ kẹp 90°'], ['G', 'nâng vừa tầm goal gần nhất'], ['H', 'hạ về tầm gắp'], ['V B', 'xoay roller'], ['1 2', 'nạp pinnacle vào loader 1, 2'], ['Shift', 'chạy chậm để căn'], ['K', 'đổi góc nhìn']];
export const PADS = [['L1 L2', 'R F'], ['R1 R2', 'T G'], ['↑ ↓ ← →', 'phím mũi tên'], ['X B Y A', 'Z X C V'], ['Trục 3, 1, 4', 'W S, A D, Q E']];
export class Input {
  constructor() { this.keys = new Set(); this.hit = new Set(); this.touch = { f: 0, w: 0, s: 0, b: new Set() }; this.pad = null; this.padWas = {};
    const typing = e => e.target.closest?.('input,textarea,select,.cm-editor,.blocklyWidgetDiv,.blocklyHtmlInput,[contenteditable],dialog');
    addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (!this.active?.()) return; if (e.code === 'Space' || e.code.startsWith('Arrow')) { e.preventDefault(); if (e.target.tagName === 'BUTTON') e.target.blur(); } if (!e.repeat) this.hit.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear()); }
  read() {
    const k = c => this.keys.has(c), ax = (p, n) => (k(p) ? 1 : 0) - (k(n) ? 1 : 0), slow = k('ShiftLeft') || k('ShiftRight') ? 0.38 : 1, T = this.touch; let f = ax('KeyW', 'KeyS') * slow + T.f, w = ax('KeyD', 'KeyA') * slow + T.w, s = ax('KeyE', 'KeyQ') * slow + T.s, a2 = 0; const btn = {}; for (const b in KB) btn[b] = k(KB[b]);
    const p = [...(navigator.getGamepads?.() || [])].find(Boolean); this.pad = p?.id || null; const edge = {};
    if (p) { const z = v => (Math.abs(v) < 0.08 ? 0 : v); f -= z(p.axes[1] || 0); s += z(p.axes[0] || 0); w += z(p.axes[2] || 0); a2 = -z(p.axes[3] || 0); const m = { A: 0, B: 1, X: 2, Y: 3, L1: 4, R1: 5, L2: 6, R2: 7, Up: 12, Down: 13, Left: 14, Right: 15 }; for (const b in m) { const v = !!p.buttons[m[b]]?.pressed; edge[b] = v && !this.padWas[b]; this.padWas[b] = v; btn[b] ||= v; } }
    const c = v => Math.max(-1, Math.min(1, v)); this.edge = edge; this.padBtn = p ? this.padWas : {}; return { axes: { 1: c(w), 2: c(a2), 3: c(f), 4: c(s) }, buttons: btn };
  }
}
export const manualFactory = ui => (r, match) => {
  const I = ui.input, arm = h => r.arm.to(r.spec.lift.deg * liftTFor(r.spec, h), 100); let manual = false, turnBusy = false, tip = '';
  const act = {
    claw: () => r.claw.to(r.claw.mode === 'pos' ? (r.claw.target > CLAW_CLOSED / 2 ? 0 : CLAW_CLOSED) : (r.held || r.claw.pos > CLAW_CLOSED / 2 ? 0 : CLAW_CLOSED), 100),
    flip: d => { if (!r.spec.claw.wrist) { ui.toast('Robot này không có cổ xoay'); return; } const base = r.held ? r.held.wrist0 || 0 : 0; if (r.held && r.h < 4.6 + (r.held.items.length - 1) * STEP) arm(4.8 + (r.held.items.length - 1) * STEP); let t = (r.wrist.mode === 'pos' ? r.wrist.target : r.wrist.pos) + d; if (t > 180) t -= 360; if (t < -180) t += 360; r.wrist.to(t, 100); void base; },
    auto: () => { // nâng vừa tầm goal gần nhất theo hướng nhìn
      let best = null; for (const g of GOALS) { const dx = g.x - r.x, dz = g.z - r.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(dx, -dz) - r.heading)); const c = d + a * 25; if (a < 1.3 && (!best || c < best.c)) best = { g, c }; } const g = best?.g; if (!g) { ui.toast('Hãy quay mặt về phía một goal'); return; }
      const st = r.sim.goals[g.id], h = g.h + (st ? st.items.length * STEP : 0) + (r.held ? CLEAR : 0) - (r.held ? 0 : STEP); if (h > r.spec.lift.hmax) ui.toast(`Chồng trên ${g.name} cao ${h.toFixed(0)}", vượt tầm nâng ${r.spec.lift.hmax}"`); arm(h); ui.toast(`Nâng vừa tầm ${g.name}`); },
    low: () => arm(3.7), load: i => { const l = LOADERS.filter(x => x.color === r.color)[i], e = match.load(l.id, ui.loadKind()); ui.toast(e || `Đã nạp vào ${l.name}`); },
  };
  ui.act = act;
  return { step() {
    const k = c => I.keys.has(c), inp = r.input || { axes: {}, buttons: {} }, A = inp.axes, P = I.padBtn || {}, E = I.edge || {}, T = I.touch.b;
    r.setDrive(A[3] || 0, (A[1] || 0) * 0.8, A[4] || 0);
    const up = k('KeyR') || P.R1 || T.has('up'), dn = k('KeyF') || P.R2 || T.has('down'); if (up || dn) { r.arm.spin(up ? 1 : -1, k('ShiftLeft') ? 45 : 100); manual = true; } else if (manual) { r.arm.halt(); manual = false; }
    const hit = (c, b) => { const v = I.hit.has(c) || (b && E[b]); I.hit.delete(c); if (b) E[b] = false; return v; };
    if (hit('Space', 'L1')) act.claw(); if (hit('KeyX', 'A')) act.flip(180); if (hit('KeyC', 'B')) act.flip(90); if (hit('KeyG', 'Y')) act.auto(); if (hit('KeyH', 'Down')) act.low(); if (hit('Digit1', 'Left')) act.load(0); if (hit('Digit2', 'Right')) act.load(1);
    r.rollerM.pct = 100; r.rollerM.spin = k('KeyV') || P.X || T.has('roll') ? 1 : k('KeyB') ? -1 : 0; void turnBusy; void tip;
  }, stop() { r.rollerM.spin = 0; } };
};
void DEG;
