// Robot 3D dựng từ cấu hình: khung, bánh, cơ cấu nâng có khớp thật, kẹp, cổ xoay, con lăn, điện tử.
import { THREE, std, perforated, channel, sheet, box, cyl, wheel, label, mergeGeometries, compact } from './geo.js';
import { mesh } from './field.js';
import { COLORS, WALL_H, DEG } from '../core/constants.js';
import { LIFTS, PARTS, liftPose, towerHeight } from '../core/spec.js';
import { CLAW_CLOSED } from '../core/robot.js';

const CART = { 100: '#c8202e', 200: '#3aa655', 600: '#2b62c9' };
export class RobotView {
  constructor(spec, color, edit = false) { this.spec = spec; this.color = color; this.root = new THREE.Group(); this.wheels = []; this.build(); const J = this.J, dyn = [this.claw, this.wr, this.rol, ...this.fing.map(f => f[0]), ...this.wheels.map(w => w.sp), ...(J.bars || []), ...(J.gears || []), ...(J.lo || []), ...(J.up || []), ...(J.mid || []), ...(J.stage || []), ...(J.cable || []), ...(edit ? this.parts || [] : [])]; for (const d of dyn) if (d) d.userData.dyn = true; compact(this.root); }
  dispose() { this.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } }); this.root.removeFromParent(); }
  add(g, m, x = 0, y = 0, z = 0, to = this.root) { const e = mesh(g, m); e.position.set(x, y, z); to.add(e); return e; }
  motor(x, y, z, axis, cart, to = this.root) { // V5 Smart Motor: thân đen, nắp hộp số màu
    const g = new THREE.Group(); g.position.set(x, y, z); const b = mesh(box(1.45, 1.5, 2.2), this.m.black); g.add(b); const c = mesh(box(0.42, 1.2, 1.3), std(CART[cart] || '#3aa655')); c.position.set(0.8, 0, -0.2); g.add(c); const s = mesh(cyl(0.34, 0.3, 14), this.m.dark); s.position.set(-0.8, 0, -0.55); g.add(s); if (axis < 0) g.rotation.y = Math.PI; to.add(g); return g;
  }
  build() {
    const s = this.spec, c = s.chassis, R = this.root, W = c.w / 2, L = c.l / 2, wr = s.drive.wheel / 2, ac = s.accent;
    this.m = { alu: perforated('#cfd3d8'), black: std('#1f2023', { roughness: 0.6 }), dark: std('#3b3d42', { roughness: 0.6 }), tire: std(s.drive.type === 'tank' ? '#34363a' : '#4a4d52', { roughness: 0.85 }), hub: std('#8f949b', { roughness: 0.55 }), acc: std(ac, { roughness: 0.42 }), accP: std(ac, { roughness: 0.4, side: THREE.DoubleSide }), steel: std('#aeb4bc', { metalness: 0.9, roughness: 0.28 }), rub: std('#2a2b2e', { roughness: 0.95 }), flag: std(this.color === 'blue' ? COLORS.blue : COLORS.red, { roughness: 0.5 }) };
    const m = this.m, yR = Math.max(wr + 0.1, 1.9), xd = s.drive.type === 'xdrive';
    // khung: 2 cặp ray dọc, xà ngang
    for (const sx of [-1, 1]) { if (!xd) { const o = this.add(channel(1, 1, c.l), m.alu, sx * (W - 0.55), yR, 0); o.rotation.z = sx * Math.PI / 2; } const i = this.add(channel(1, 1, c.l - 0.6), m.alu, sx * (W - (xd ? 3.1 : 2.75)), yR, 0); i.rotation.z = -sx * Math.PI / 2; }
    for (const z of [-L + 1.6, L - 1.2]) { const x = this.add(channel(1, 1, xd ? c.w - 6 : c.w - 1), m.alu, 0, yR + 1.05, z); x.rotation.y = Math.PI / 2; }
    this.add(sheet(c.w - 5.6, 0.08, c.l - 3.6), new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.7 }), 0, yR - 0.55, 0.3);
    // bánh xe
    const [tg, hg] = wheel(s.drive.type, s.drive.wheel), nW = xd || s.drive.type === 'mecanum' ? 2 : s.drive.motors >= 6 ? 3 : 2;
    for (const sx of [-1, 1]) for (let i = 0; i < nW; i++) {
      const z = -L + wr + 0.2 + (c.l - 2 * wr - 0.4) * i / (nW - 1), g = new THREE.Group(), sp = new THREE.Group(); g.position.set(sx * (xd ? W - 1.6 : W - 1.65), wr, xd ? (i ? L - 1.6 : -L + 1.6) : z);
      if (xd) g.rotation.y = -sx * (i ? -1 : 1) * Math.PI / 4; const t = mesh(tg, m.tire), h = mesh(hg, m.hub); if (s.drive.type === 'mecanum' && (sx > 0) !== (i > 0)) { t.scale.x = -1; m.tire.side = THREE.DoubleSide; } sp.add(t, h, mesh(cyl(0.1, 2.9, 8), m.steel)); g.add(sp); R.add(g); this.wheels.push({ sp, side: sx, row: i });
    }
    const per = s.drive.motors / 2; for (const sx of [-1, 1]) for (let i = 0; i < per; i++) this.motor(sx * (W - (xd ? 4.1 : 3.95)), yR + 0.15, per === 1 ? L - 2.6 : -L + 2.4 + (c.l - 4.8) * i / (per - 1), -sx, s.drive.cart);
    if (per > 1 || nW > 1) for (const sx of [-1, 1]) if (!xd && per < nW) { const ch = this.add(box(0.18, 0.5, c.l - 2 * wr - 0.4), m.dark, sx * (W - 2.35), wr, 0); ch.castShadow = false; }
    // bộ não, pin, ăng ten, cảm biến quán tính
    const bz = L - 2.4; const br = this.add(box(5.2, 1.15, 3.3), std('#2b2d31', { roughness: 0.5 }), 0, yR + 2.05, bz); const sc = mesh(new THREE.PlaneGeometry(3.7, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0d2b45', emissive: '#1b5f9a', emissiveIntensity: 0.5, roughness: 0.2 }), false); sc.position.y = 0.585; br.add(sc); this.add(box(5.6, 1.2, 1.9), std('#3a3d42'), 0, yR - 0.1, L - 1.7); this.add(box(1, 1.5, 0.5), m.black, W - 3.2, yR + 2.2, L - 0.9); if (s.sensors.inertial) this.add(box(1.1, 0.45, 1.5), m.black, -W + 3.4, yR + 1.7, 0.9);
    if (s.sensors.distance) { const d = this.add(box(1.5, 0.75, 0.55), m.black, 2.2, 3, -L - 0.1); for (const x of [-0.35, 0.35]) { const e = mesh(cyl(0.2, 0.06, 14, 'z'), m.steel, false); e.position.set(x, 0, -0.29); d.add(e); } }
    if (s.sensors.gps) { const gy = Math.min(16.5, towerHeight(s) - 1), gx = W - 3.4, gz = L - 0.9, ms = this.add(channel(0.5, 0.5, gy - yR), m.alu, gx, (gy + yR) / 2, gz - 0.5); ms.rotation.x = Math.PI / 2; const g = this.add(box(2.1, 0.95, 0.8), m.black, gx, gy, gz); const e = mesh(cyl(0.3, 0.14, 16, 'z'), m.dark); e.position.z = 0.44; g.add(e); }
    // biển số đội hai bên
    for (const sx of [-1, 1]) { const tx = label(s.team || '', { bg: this.color === 'blue' ? '#1688c4' : '#ed1c24', fg: '#fff', font: 62 }), p = mesh(box(0.1, 1.5, 4), [0, 1, 2, 3, 4, 5].map(i => (i === (sx > 0 ? 0 : 1) ? new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }) : m.flag))); p.position.set(sx * (W + 0.06), yR + 1.25, 0.6); R.add(p); }
    if (s.claw.drive === 'pneumatic') for (const x of [-1.2, 1.2]) { const t = this.add(new THREE.CapsuleGeometry(0.72, Math.min(4.6, c.l - 6), 6, 18).rotateX(Math.PI / 2), m.steel, x, yR + 3.5, bz - 0.6); t.castShadow = true; }
    for (const p of s.parts) this.part(p);
    this.lift(); this.clawB(); if (s.roller.on) this.rollerB();
  }
  part(p) {
    const col = p.color || PARTS[p.kind]?.color || '#ccc', [a, b, c] = p.size; let g, mt;
    if (p.kind === 'channel') { g = channel(a, b, c); mt = perforated(col); } else if (p.kind === 'wheel') { g = cyl(Math.max(b, c) / 2, a, 28); mt = std(col, { roughness: 0.85 }); } else if (p.kind === 'tank') { const r = Math.min(a, b) / 2; g = new THREE.CapsuleGeometry(r, Math.max(0.1, c - 2 * r), 6, 20).rotateX(Math.PI / 2); mt = std(col, { metalness: 0.7, roughness: 0.3 }); } else if (p.kind === 'standoff') { g = cyl(a / 2, b, 6, 'y'); mt = std(col, { metalness: 0.8, roughness: 0.35 }); } else { g = box(a, b, c); mt = std(col, { roughness: 0.45 }); }
    const e = this.add(g, mt, ...p.pos); e.rotation.set(...(p.rot || [0, 0, 0]).map(v => v * DEG)); e.userData.part = p; (this.parts ??= []).push(e); return e;
  }
  bar(len, w = 1, h = 0.5) { const g = new THREE.Group(), e = mesh(channel(w, h, len + 1), this.m.alu); e.position.z = -len / 2; g.add(e); return g; } // quay quanh gốc, hướng về trước
  lift() {
    const s = this.spec, K = LIFTS[s.lift.type], m = this.m, c = s.chassis, G = new THREE.Group(); this.root.add(G); this.J = {}; const X = Math.min(4.6, c.w / 2 - 2.4), yB = Math.max(s.drive.wheel / 2 + 0.1, 1.9) + 0.5;
    const post = (x, z, h) => { const e = this.add(channel(1, 1, h - yB), m.alu, x, yB + (h - yB) / 2, z, G); e.rotation.x = Math.PI / 2; return e; }, axle = (x, y, z, l) => this.add(cyl(0.13, l, 8), m.steel, x, y, z, G), gear = (r, x, y, z, to = G) => { const e = this.add(mergeGeometries([cyl(r, 0.35, 36), ...Array.from({ length: Math.round(r * 9) }, (_, i) => box(0.35, 0.22, 0.16).translate(0, r + 0.04, 0).rotateX(i / Math.round(r * 9) * 2 * Math.PI))].map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })), m.acc, x, y, z, to); return e; };
    if (K.arc) {
      const p = liftPose(s, 0), z0 = -p.pf, six = s.lift.type === 'sixbar', chain = s.lift.type === 'chainbar'; this.J.pf = p.pf; this.J.ph = p.ph; this.J.bars = []; const dy = chain ? 0 : 1.9;
      for (const sx of [-1, 1]) { post(sx * (X + 0.9), z0 + 0.1, p.ph + 1.4); const br = this.add(channel(1, 0.5, Math.hypot(c.l / 2 - 1.2 - z0, p.ph - yB - 1.5)), m.alu, sx * (X + 0.9), (p.ph + yB) / 2 - 0.4, (z0 + c.l / 2 - 1.2) / 2, G); br.rotation.x = Math.atan2(p.ph - yB - 1.5, c.l / 2 - 1.2 - z0);
        for (const o of chain ? [0] : [-1, 1]) { const b = this.bar(p.L); b.position.set(sx * X, p.ph + o * dy / 2, z0); b.children[0].rotation.z = -sx * Math.PI / 2; G.add(b); this.J.bars.push(b); if (six) { const k = this.add(box(0.3, 0.9, p.L * 0.5), m.accP, sx * 0.32, 0, -p.L * 0.5, b); k.castShadow = true; } }
        if (chain) { const b = this.J.bars.at(-1); for (const y of [-0.62, 0.62]) { const k = this.add(box(0.2, 0.14, p.L), m.dark, -sx * 0.75, y, -p.L / 2, b); k.castShadow = false; } this.add(cyl(0.72, 0.3, 20), m.acc, -sx * 0.75, 0, 0, b); this.add(cyl(0.72, 0.3, 20), m.acc, -sx * 0.75, 0, -p.L, b); } else { const q = gear(1.7, sx * (X + 0.45), p.ph - dy / 2, z0); this.J.gears = [...(this.J.gears || []), q]; gear(0.55, sx * (X + 0.45), p.ph - dy / 2 - 2.35, z0); } if (sx < 0 || s.lift.motors > 1) this.motor(sx * (X + 2.1 > c.w / 2 ? X - 1.4 : X + 2.1), p.ph - (chain ? 0 : dy / 2 + 2.35), z0 + 0.6, -sx, s.lift.cart, G); }
      axle(0, p.ph - dy / 2, z0, 2 * X + 2.4); const cb = this.add(channel(1, 1, 2 * X + 0.6), m.alu, 0, p.ph - 3.4, z0 + 0.7, G); cb.rotation.y = Math.PI / 2; const mid = new THREE.Group(), q = this.add(channel(1, 1, 2 * X - 0.3), m.alu, 0, 0, 0, mid); q.rotation.y = Math.PI / 2; mid.position.z = -p.L * 0.42; this.J.bars[0].add(mid); mid.position.x = X;
    } else if (s.lift.type === 'dr4b') {
      const H = s.lift.hmax - s.lift.hmin, al = 68 * DEG, Lb = Math.max(4, H / 4 / Math.sin(al)), y0 = Math.min(16, H / 4 + 5), u = c.l / 2 - 1.4, c3 = 2.6, gap = s.lift.hmin + c3 - y0 + H / 2; Object.assign(this.J, { H, Lb, y0, u, gap, c3, lo: [], up: [], mid: [] });
      for (const sx of [-1, 1]) { post(sx * (X + 0.9), -u, y0 + 1.2); const br = this.add(channel(1, 0.5, Math.hypot(c.l / 2 - 1.2 + u, y0 - yB - 2)), m.alu, sx * (X + 0.9), (y0 + yB) / 2 - 0.6, (c.l / 2 - 1.2 - u) / 2, G); br.rotation.x = Math.atan2(y0 - yB - 2, c.l / 2 - 1.2 + u);
        for (const o of [-1, 1]) { const a = this.bar(Lb); a.userData.dy = o * 0.75; a.children[0].rotation.z = -sx * Math.PI / 2; a.position.x = sx * X; G.add(a); this.J.lo.push(a); const b = this.bar(Lb); b.userData.dy = o * 0.75; b.children[0].rotation.z = sx * Math.PI / 2; b.position.x = sx * (X - 1.1); G.add(b); this.J.up.push(b); }
        const md = new THREE.Group(); const pl = mesh(sheet(0.1, Math.abs(gap) + 2.6, 1.9), m.accP); pl.position.set(sx * (X - 0.55), gap / 2, 0); md.add(pl); this.J.mid.push(md); G.add(md); gear(1.3, 0, 0, 0, md).position.set(sx * (X - 0.3), 0.75, 0); gear(1.3, 0, 0, 0, md).position.set(sx * (X - 0.3), gap - 0.75, 0);
        const g = gear(1.9, sx * (X + 0.45), y0 - 0.75, -u); this.J.gears = [...(this.J.gears || []), g]; gear(0.55, sx * (X + 0.45), y0 - 3.3, -u); if (sx < 0 || s.lift.motors > 1) this.motor(sx * (X - 1.4), y0 - 3.3, -u + 0.6, -sx, s.lift.cart, G); }
      axle(0, y0 - 0.75, -u, 2 * X + 2.4); const cb = this.add(channel(1, 1, 2 * X + 0.6), m.alu, 0, y0 - 5, -u + 0.7, G); cb.rotation.y = Math.PI / 2; const mb = new THREE.Group(), q = this.add(channel(1, 1, 2 * X - 1.4), m.alu, 0, gap / 2, 0, mb); q.rotation.y = Math.PI / 2; this.J.mid.push(mb); G.add(mb);
    } else {
      const H = s.lift.hmax - s.lift.hmin, N = Math.max(2, s.lift.stages || 3), Rl = H / N + 2.6, z = -c.l / 2 + 2.6; Object.assign(this.J, { H, N, Rl, stage: [], z }); // tầng 0 cố định
      for (let k = 0; k < N; k++) { const g = new THREE.Group(), w = X + 0.9 - k * 0.55; for (const sx of [-1, 1]) { const e = this.add(channel(1, 0.5, Rl), m.alu, sx * w, Rl / 2, -k * 0.62, g); e.rotation.x = Math.PI / 2; e.rotation.order = 'YXZ'; const p = this.add(box(0.5, 1.2, 0.5), m.acc, sx * w, Rl - 0.5, -k * 0.62 - 0.3, g); p.castShadow = false; } for (const y of [0.5, Rl - 0.5]) { const b = this.add(channel(1, 0.5, 2 * w), m.alu, 0, y, -k * 0.62 + 0.45, g); b.rotation.y = Math.PI / 2; } g.position.set(0, yB - 0.6, z); G.add(g); this.J.stage.push(g); }
      for (const sx of [-1, 1]) { const br = this.add(channel(1, 0.5, Math.hypot(c.l - 5, Rl - 4)), m.alu, sx * (X + 0.9), yB + Rl / 2 - 1.5, 0.6, G); br.rotation.x = Math.atan2(Rl - 4, c.l - 5); if (sx < 0 || s.lift.motors > 1) this.motor(sx * (X - 1.2), yB + 1.6, z + 1.9, -sx, s.lift.cart, G); } this.add(cyl(0.8, 3, 20), m.acc, 0, yB + 1.6, z + 1.9, G);
      this.J.cable = [-1, 1].map(sx => this.add(cyl(0.05, 1, 6, 'y'), m.black, sx * (X - 1), 0, z - 0.3, G));
    }
  }
  clawB() {
    const s = this.spec, m = this.m, g = new THREE.Group(), w = new THREE.Group(); this.claw = g; this.wr = w; this.root.add(g); g.add(w); const back = Math.min(4.6, s.claw.reach + 0.6); this.fing = [];
    // giá đỡ sau kẹp, mặt trước nằm cách tâm kẹp `back`
    const Xa = Math.min(4.6, s.chassis.w / 2 - 2.4), arc = LIFTS[s.lift.type].arc; this.add(channel(1, 1, arc ? 2 * Xa + 1 : s.lift.type === 'dr4b' ? 2 * Xa - 1.4 : 2 * Xa - 0.4), m.alu, 0, 0, back + 0.5, g).rotation.y = Math.PI / 2; if (!LIFTS[s.lift.type].arc) for (const x of [-1.9, 1.9]) { const e = this.add(channel(1, 0.5, s.lift.type === 'dr4b' ? 5.4 : 3.4), m.alu, x, 1.4, back + 0.6, g); e.rotation.x = Math.PI / 2; }
    this.add(cyl(0.34, 1.1, 14, 'z'), m.steel, 0, 0, back - 0.2, w); const pb = this.add(box(4.4, 1.7, 0.5), m.accP, 0, 0, back - 0.75, w); if (s.claw.wrist) this.motor(0, 1.35, back + 1.2, 1, 200, g).rotation.y = Math.PI / 2; if (s.claw.drive === 'motor') this.motor(0, 1.3, back - 1.2, 1, 200, w); else this.add(cyl(0.42, 2.6, 16), m.steel, 0, 1.15, back - 0.95, w);
    for (const sx of [-1, 1]) { const f = new THREE.Group(); f.position.set(sx * 1.35, 0, back - 0.85); for (const y of [-0.62, 0.62]) { const sh = new THREE.Shape(); const B = back - 0.85; sh.moveTo(-0.45, -0.5); sh.lineTo(0.5, -0.5); sh.quadraticCurveTo(sx > 0 ? 1.5 : 1.5, B * 0.55, 0.95, B + 1.55); sh.lineTo(0.5, B + 1.6); sh.quadraticCurveTo(0.72, B * 0.55, -0.3, 0.45); sh.closePath(); const e = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(sx, 1, 1), m.accP); e.position.y = y - 0.09; f.add(e); }
      const pad = mesh(box(0.3, 1.5, 2.5), m.rub); pad.position.set(sx * 0.62, 0, -(back - 0.85)); f.add(pad); this.add(cyl(0.16, 1.7, 10, 'y'), m.steel, 0, 0, 0, f); w.add(f); this.fing.push([f, sx]); }
    if (s.sensors.vision) { const v = this.add(box(2, 1.1, 0.9), m.black, 0, 2.6, back - 0.6, g); const l = mesh(cyl(0.34, 0.2, 18, 'z'), std('#0b1a2a', { roughness: 0.1 })); l.position.z = -0.5; v.add(l); this.add(box(0.4, 1.4, 0.3), m.alu, 0, 1.6, back - 0.1, g); } if (s.sensors.optical) this.add(box(0.9, 0.7, 0.5), m.black, 0, -0.2, back - 1.25, w); this.back = back; void pb;
  }
  rollerB() {
    const s = this.spec, m = this.m, L = s.chassis.l / 2, y = WALL_H + 1.3, g = new THREE.Group(); for (const sx of [-1, 1]) { const e = this.add(channel(1, 0.5, y - 2.4), m.alu, sx * 3, (y + 2.4) / 2, L - 0.7, this.root); e.rotation.x = Math.PI / 2; } this.add(cyl(0.12, 6.8, 8), m.steel, 0, 0, 0, g); for (const x of [-1.7, 0, 1.7]) { const f = mergeGeometries([cyl(0.5, 0.9, 20), ...Array.from({ length: 12 }, (_, i) => box(0.85, 0.52, 0.16).translate(0, 0.78, 0).rotateX(i * Math.PI / 6)), new THREE.TorusGeometry(1.0, 0.13, 8, 30).rotateY(Math.PI / 2).scale(3.2, 1, 1)].map(q => { const a = q.index ? q.toNonIndexed() : q; a.deleteAttribute('uv'); return a; })); const e = mesh(f, this.flex ??= std('#4fb06a', { roughness: 0.8 })); e.position.x = x; g.add(e); } g.position.set(0, y, L - 0.25); this.root.add(g); this.rol = g; this.motor(-2.0, y - 2.3, L - 1.3, 1, 200);
  }
  pose(t, claw, wristDeg = 0) { // t: 0..1 hành trình nâng; claw 0..1
    const s = this.spec, p = liftPose(s, t), J = this.J; this.claw.position.set(0, p.h, -p.f); this.wr.rotation.z = -wristDeg * DEG; const o = (1 - claw) * 0.95; for (const [f, sx] of this.fing) { f.rotation.y = -sx * o * 0.42; f.position.x = sx * (1.12 + o * 0.25); }
    if (J.bars) { const hx = this.back + 0.5; const a = Math.atan2(p.h - p.ph, p.f - hx - p.pf), len = Math.hypot(p.h - p.ph, p.f - hx - p.pf); for (const b of J.bars) { b.rotation.x = a; b.scale.z = len / p.L; } for (const g of J.gears || []) g.rotation.x = a; }
    else if (J.lo) { const dh = p.h - s.lift.hmin - J.H / 2, th = Math.asin(Math.max(-1, Math.min(1, dh / (2 * J.Lb)))), z1 = -J.u + J.Lb * Math.cos(th), y1 = J.y0 + J.Lb * Math.sin(th); const zc = -p.f + this.back + 0.9, du = z1 - zc, Lu = Math.hypot(du, J.Lb * Math.sin(th)); for (const b of J.lo) { b.position.y = J.y0 + b.userData.dy; b.position.z = -J.u; b.rotation.x = Math.PI - th; } for (const b of J.up) { b.position.y = y1 + J.gap + b.userData.dy; b.position.z = z1; b.rotation.x = Math.atan2(J.Lb * Math.sin(th), du); b.scale.z = Lu / J.Lb; } for (const g of J.mid) g.position.set(0, y1, z1); for (const g of J.gears) g.rotation.x = -th; }
    else if (J.stage) { const d = p.h - s.lift.hmin, b = J.stage[0].position.y; J.stage.forEach((g, k) => { if (k) g.position.y = b + d * k / J.N; }); J.cable.forEach(c => { const y = b + 2, h = J.stage[1].position.y + 1 - y; c.scale.y = Math.max(0.1, h); c.position.y = y + h / 2; c.visible = h > 0.5; }); }
  }
  sync(r) {
    this.root.position.set(r.x, 0, r.z); this.root.rotation.y = -r.heading; this.pose(r.arm.pos / r.spec.lift.deg, r.held ? 1 : r.claw.pos / CLAW_CLOSED, r.held ? (r.wrist.pos - (r.held.wrist0 || 0)) : ((r.wrist.pos + 90) % 180 + 180) % 180 - 90);
    const wr = r.spec.drive.wheel / 2, k = Math.SQRT2; for (const w of this.wheels) { const e = w.side < 0 ? r.enc.l : r.enc.r; const str = r.D.strafe ? r.enc.s * w.side * (w.row ? 1 : -1) * (r.spec.drive.type === 'xdrive' ? 1 / k : 1) : 0; w.sp.rotation.x = -((r.spec.drive.type === 'xdrive' ? e / k : e) - str) / wr; } if (this.rol) this.rol.rotation.x = -r.rollerM.pos * DEG;
  }
}
