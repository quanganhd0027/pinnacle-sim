// Lớp vẽ đường đi trên sân: nét đường, mũi tên, số thứ tự, khung robot; và đổi chỗ bấm trên màn hình thành chỗ trên sân.
import { THREE } from './geo.js';
import { GOALS, ROLLERS, ROLLER_Y } from '../core/constants.js';
import { where } from '../path/plan.js';
const C = { fwd: '#0b63ce', rev: '#8a5a00', hit: '#d0111b', go: '#0b63ce', act: '#1b365c', sel: '#16202c' };
const flat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide, toneMapped: false, ...o });
function badge(text, color, sel) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), font = `700 ${text.length > 1 ? 58 : 68}px "Roboto Variable", Roboto, Arial`; x.font = font; const w = Math.max(128, Math.ceil(x.measureText(text).width) + 62); c.width = w; c.height = 128; x.beginPath(); x.roundRect(10, 10, w - 20, 108, 54); x.fillStyle = sel ? '#ffd400' : color; x.fill(); x.lineWidth = 9; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = sel ? '#16202c' : '#fff'; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 69); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { t, k: w / 128 };
}
export class PathLayer {
  constructor(view) { this.view = view; this.g = new THREE.Group(); this.g.visible = false; view.field.add(this.g); this.ray = new THREE.Raycaster(); this.marks = []; }
  clear() { for (const o of [...this.g.children]) { this.g.remove(o); if (!o.isSprite) o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } this.marks = []; }
  strip(a, b, w, color, y, order, o) { const s = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s < 0.05) return; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, s).rotateX(-Math.PI / 2), flat(color, o)); m.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); m.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); m.renderOrder = order; this.g.add(m); }
  arrow(a, b, color) { const s = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s < 7) return; const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1.1, 0, -1.1, 1.1, 0, -1.1, 0, 0, 1.5], 3)), m = new THREE.Mesh(g, flat(color)); m.position.set((a[0] + b[0]) / 2, 0.3, (a[1] + b[1]) / 2); m.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); m.renderOrder = 12; this.g.add(m); }
  frame(spec, p, color, o) { const w = spec.chassis.w / 2, l = spec.chassis.l / 2, h = p.h * Math.PI / 180, s = Math.sin(h), c = Math.cos(h), q = (a, b) => [p.x + c * a + s * b, p.z + s * a - c * b], k = [q(-w, -l), q(w, -l), q(w, l), q(-w, l)]; for (let i = 0; i < 4; i++) this.strip(k[i], k[(i + 1) % 4], i === 2 ? 0.7 : 0.3, color, 0.25, 11, o); }
  // plan: kết quả tính đường; sel: bước đang chọn
  draw(plan, spec, sel, run) {
    this.clear(); const same = new Map(), big = this.view.cv.clientWidth < 600 ? 1.35 : 1; // màn hình nhỏ: số và nét to hơn cho dễ đọc
    for (const s of plan.steps) for (const l of s.legs) { const c = l.bad ? C.hit : l.rev ? C.rev : C.fwd; this.strip(l.a, l.b, 0.95 * big, '#fff', 0.18, 10, { opacity: 0.7 }); this.strip(l.a, l.b, 0.5 * big, c, 0.22, 11); this.arrow(l.a, l.b, c); }
    const s = plan.steps[sel]; if (s) this.frame(spec, s.to, s.bad ? C.hit : C.sel); else if (plan.steps.length) this.frame(spec, plan.steps.at(-1).to, C.act, { opacity: 0.55 });
    // nhiều bước ở cùng một chỗ dùng chung một nhãn: 1·3·5
    plan.steps.forEach((s, i) => { const w = where(s.p), k = `${Math.round(w.x / 2)},${Math.round(w.z / 2)}`; if (!same.has(k)) same.set(k, { x: w.x, z: w.z, list: [] }); same.get(k).list.push(i); });
    for (const { x, z, list: l } of same.values()) { const on = l.includes(sel) || l.includes(run), n = l.map(i => i + 1), top = plan.steps[l[0]].p.t === 'go', b = badge(n.length > 3 ? `${n[0]}…${n.at(-2)}·${n.at(-1)}` : n.join('·'), l.some(i => plan.steps[i].bad) ? C.hit : top ? C.go : C.act, on), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: b.t, depthTest: false, toneMapped: false })), q = (on ? 6.2 : 5.2) * (top && !on ? 0.8 : 1) * big; m.position.set(x, 1, z); m.scale.set(q * b.k, q, 1); m.renderOrder = 20 + l.at(-1); this.g.add(m); this.marks.push({ x, z, list: l, i: l.includes(sel) ? sel : l.at(-1) }); }
  }
  aim(e) { this.view.cam.updateMatrixWorld(); const b = this.view.cv.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.view.cam); const { origin: o, direction: d } = this.ray.ray; return y => { const t = (y - o.y) / d.y; return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null; }; }
  // chỗ trên sân ứng với con trỏ; vật cao thì tính theo thân vật chứ không theo bóng của nó trên thảm
  spot(e) {
    const at = this.aim(e); for (let y = 12; y >= 2; y -= 2) { const p = at(y), g = p && GOALS.find(g => y < g.h + 9 && Math.hypot(g.x - p[0], g.z - p[1]) < 2.8); if (g) return { x: g.x, z: g.z }; }
    const r = at(ROLLER_Y), q = r && ROLLERS.find(o => Math.abs(o.z - r[1]) < 2.2 && Math.abs(o.x - r[0]) < 12.6); if (q) return { x: r[0], z: q.z }; const p = at(0.2); return p && Math.max(Math.abs(p[0]), Math.abs(p[1])) < 76 ? { x: p[0], z: p[1] } : null;
  }
  mark(e, px = 20) { this.view.cam.updateMatrixWorld(); const b = this.view.cv.getBoundingClientRect(), v = new THREE.Vector3(); let best = null; for (const m of this.marks) { v.set(m.x, 1, m.z).project(this.view.cam); const d = Math.hypot((v.x + 1) / 2 * b.width + b.left - e.clientX, (1 - v.y) / 2 * b.height + b.top - e.clientY); if (d < px && (!best || d <= best.d)) best = { ...m, d }; } return best; }
}
