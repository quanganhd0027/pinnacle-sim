// Một robot trong mô phỏng: truyền động, tay nâng, kẹp, cổ xoay, con lăn, cảm biến.
import { clamp, wrap, STEP, HALF, GOALS, ROLLERS, ROLLER_LEN, PIN_R } from './constants.js';
import { derive, DRIVES, liftPose, liftTFor, towerHeight } from './spec.js';

export const CLAW_CLOSED = 467;           // độ, theo tài liệu Flex
const G_IN = 386;

// Motor cơ cấu: điều khiển vận tốc hoặc vị trí, đơn vị độ motor
class Mech {
  constructor(min, max, maxDps) { Object.assign(this, { min, max, maxDps, pos: min, vel: 0, zero: 0, mode: 'hold', target: 0, pct: 50, stop: 'hold' }); }
  spin(dir, pct = this.pct) { this.mode = 'vel'; this.v = clamp(dir * pct / 100, -1, 1); }
  to(pos, pct = this.pct) { this.mode = 'pos'; this.target = clamp(pos, this.min, this.max); this.sp = clamp(Math.abs(pct) / 100, 0.02, 1); }
  halt() { this.mode = 'hold'; }
  get done() { return this.mode !== 'pos' || Math.abs(this.target - this.pos) < 2; }
  step(dt, scale = 1) {
    let v = 0; const m = this.maxDps * scale;
    if (this.mode === 'vel') v = this.v * m;
    else if (this.mode === 'pos') { const e = this.target - this.pos; v = clamp(e / dt, -m * this.sp, m * this.sp); }
    const a = m * 8 * dt; this.vel += clamp(v - this.vel, -a, a);
    if (this.mode === 'pos' && Math.abs(v) < Math.abs(this.vel)) this.vel = v;
    const p = clamp(this.pos + this.vel * dt, this.min, this.max);
    this.vel = (p - this.pos) / dt; this.pos = p;
  }
}

export class Robot {
  constructor(sim, { spec, color, slot, x, z, heading, preload }) {
    Object.assign(this, { sim, spec, color, slot, id: slot });
    this.d = derive(spec); this.D = DRIVES[spec.drive.type];
    const s = spec, d = this.d;
    this.arm = new Mech(0, s.lift.deg, s.lift.deg / d.liftTime);
    this.claw = new Mech(0, CLAW_CLOSED, s.claw.drive === 'pneumatic' ? 4200 : 1200 * (s.claw.watt / 11 * 0.5 + 0.5));
    this.wrist = new Mech(-180, 180, 420); this.wrist.pos = 0;
    this.rollerM = { spin: 0, pos: 0, pct: 100 };
    this.claw.pct = this.arm.pct = this.wrist.pct = 100;
    this.cmd = { f: 0, s: 0, w: 0 };      // lệnh -1..1
    this.auto = null;                     // lệnh chuyển động tự khép vòng
    this.brake = 'brake';
    this.enc = { f: 0, l: 0, r: 0, s: 0 }; this.rot = 0; this.headingZero = 0;
    this.enabled = false; this.held = null; this.touched = new Set();
    this.drivePct = 50; this.turnPct = 50; this.moved = false;
    this._build(x, z, heading);
    if (preload) { this.held = { items: preload, roll: 0, blend: 1 }; this.claw.pos = CLAW_CLOSED; this.arm.pos = s.lift.deg * liftTFor(s, 3.6); }
    this._clawWas = this.claw.pos;
  }

  _build(x, z, heading) {
    const { R, world } = this.sim, s = this.spec, c = s.chassis;
    const q = quatY(-heading);
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 0, z).setRotation(q)
      .enabledRotations(false, true, false).enabledTranslations(true, false, true).setCanSleep(false).setLinearDamping(0).setAngularDamping(0).setCcdEnabled(true));
    const col = (hx, hy, hz, px, py, pz, mass = 0) => {
      const k = world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(px, py, pz).setMass(mass).setFriction(0.25).setRestitution(0.05)
        .setCollisionGroups(this.sim.groups.robot), this.body);
      this.sim.owner.set(k.handle, this); return k;
    };
    col(c.w / 2, 1.6, c.l / 2, 0, 2.4, 0, this.d.mass);
    const th = Math.min(18, towerHeight(s));
    col(c.w * 0.36, (th - 4) / 2, c.l * 0.28, 0, 4 + (th - 4) / 2, c.l * 0.18);
    for (const p of s.parts) { // chi tiết gắn thêm cũng va chạm
      const k = world.createCollider(R.ColliderDesc.cuboid(...p.size.map(v => Math.max(0.1, v / 2))).setTranslation(...p.pos).setRotation(quatEuler(p.rot || [0, 0, 0])).setMass(0.01)
        .setCollisionGroups(this.sim.groups.robot), this.body);
      this.sim.owner.set(k.handle, this);
    }
    this.hist = { x, z, h: heading };
    this._sync();
  }

  _sync() {
    const t = this.body.translation(), r = this.body.rotation(), v = this.body.linvel();
    this.x = t.x; this.z = t.z;
    const phi = 2 * Math.atan2(r.y, r.w); this.heading = wrap(-phi);
    this.fx = Math.sin(this.heading); this.fz = -Math.cos(this.heading);
    this.rx = Math.cos(this.heading); this.rz = Math.sin(this.heading);
    this.vf = v.x * this.fx + v.z * this.fz; this.vs = v.x * this.rx + v.z * this.rz;
    this.om = -this.body.angvel().y;
    const p = liftPose(this.spec, this.arm.pos / this.spec.lift.deg);
    this.h = p.h; this.gf = p.f;
    this.gx = this.x + this.fx * p.f; this.gz = this.z + this.fz * p.f;
  }

  // ---- lệnh tự động khép vòng (dùng chung cho API, block và AI) ----
  driveFor(dist, pct = this.drivePct) { this.auto = { k: 'drive', from: this.enc.f, dist, v: Math.abs(pct) / 100, h: this.heading, t: 0 }; return this.auto; }
  strafeFor(dist, pct = this.drivePct) { this.auto = { k: 'strafe', from: this.enc.s, dist, v: Math.abs(pct) / 100, h: this.heading, t: 0 }; return this.auto; }
  turnBy(rad, pct = this.turnPct) { this.auto = { k: 'turn', to: this.rot + rad, v: Math.abs(pct) / 100, t: 0 }; return this.auto; }
  turnTo(h, pct) { return this.turnBy(wrap(h - this.heading), pct); }
  // đưa một điểm trên robot (off trước tâm) tới (x,z); rev = chạy lùi
  goTo(x, z, { pct = 100, off = 0, rev = false, tol = 0.6, slow = true } = {}) { this.auto = { k: 'goto', x, z, v: pct / 100, off, rev, tol, slow, t: 0 }; return this.auto; }
  stopAuto() { if (this.auto) this.auto.done = true; this.auto = null; }
  setDrive(f, w, s = 0) { this.stopAuto(); this.cmd = { f: clamp(f, -1, 1), w: clamp(w, -1, 1), s: clamp(s, -1, 1) }; }

  _autoStep(dt) {
    const a = this.auto; if (!a) return; a.t += dt;
    const d = this.d, acc = Math.min(d.accel, this.D.mu * G_IN) * 0.55, vmax = d.vmax * a.v;
    const prof = (e, lim) => Math.sign(e) * Math.min(lim, Math.sqrt(2 * acc * Math.abs(e)) * 0.9, Math.abs(e) * 14 + 0.6);
    const wmaxAll = d.vmax / d.halfTrack, aAcc = acc / d.halfTrack * 1.2;
    const wprof = (e, lim) => Math.sign(e) * Math.min(lim, Math.sqrt(2 * aAcc * Math.abs(e)) * 0.85, Math.abs(e) * 14 + 0.03);
    const fin = () => { a.done = true; this.auto = null; this.cmd = { f: 0, s: 0, w: 0 }; };
    const out = (vf, w, vs = 0) => { this.cmd = { f: vf / d.vmax, w: w / wmaxAll, s: d.vmax * this.D.strafe ? vs / (d.vmax * this.D.strafe) : 0 }; };
    if (a.k === 'drive' || a.k === 'strafe') {
      const e = a.dist - ((a.k === 'drive' ? this.enc.f : this.enc.s) - a.from);
      if (Math.abs(e) < 0.12 && Math.abs(a.k === 'drive' ? this.vf : this.vs) < 2.5) return fin();
      const w = clamp(wrap(a.h - this.heading) * 6, -2, 2);
      a.k === 'drive' ? out(prof(e, vmax), w) : out(0, w, prof(e, vmax * this.D.strafe));
    } else if (a.k === 'turn') {
      const e = a.to - this.rot; if (Math.abs(e) < 0.010 && Math.abs(this.om) < 0.15) return fin();
      out(0, wprof(e, wmaxAll * a.v));
    } else if (a.k === 'goto') {
      const dx = a.x - this.x, dz = a.z - this.z, dist = Math.hypot(dx, dz);
      const along = dist - a.off; // còn lại theo hướng nhìn mục tiêu
      let h = Math.atan2(dx, -dz); if (a.rev) h += Math.PI; const e = wrap(h - this.heading);
      const near = a.off ? Math.abs(along) < a.tol && Math.abs(e) * a.off < a.tol : dist < a.tol;
      if (near && (!a.slow || Math.abs(this.vf) < 6)) return fin();
      if (!a.off && dist < 2.5 && Math.abs(e) > 1.2) { a.miss = (a.miss || 0) + dt; if (a.miss > 0.25) return fin(); }
      const c = Math.cos(e), gate = Math.abs(e) > 0.7 ? 0 : Math.pow(Math.max(0, c), 3);
      const sp = a.slow ? prof(along, vmax) : Math.sign(along) * vmax;
      out(sp * gate * (a.rev ? -1 : 1), wprof(e, wmaxAll * 0.9));
    }
  }

  step(dt) {
    this._sync();
    if (!this.enabled) { this.cmd = { f: 0, s: 0, w: 0 }; this.rollerM.spin = 0; for (const m of [this.arm, this.claw, this.wrist]) if (m.mode !== 'hold') m.halt(); }
    else this._autoStep(dt);
    this._drive(dt);
    const load = this.held ? this.held.items.length * 0.17 : 0;
    this.arm.step(dt, 1 / (1 + load * 0.08)); this.wrist.step(dt); this.claw.step(dt);
    this._sync(); this._support();
    const closeAt = CLAW_CLOSED * 0.62, openAt = CLAW_CLOSED * 0.5;
    if (!this.held && this._clawWas < closeAt && this.claw.pos >= closeAt) this.sim.grab(this);
    if (this.held && this.claw.pos <= openAt) this.sim.release(this);
    this._clawWas = this.claw.pos;
    if (this.held) this.held.blend = Math.min(1, this.held.blend + dt / 0.14);
    this._roller(dt);
  }

  _drive(dt) {
    const d = this.d, D = this.D, c = this.cmd, m = this.body.mass();
    // khử bão hòa bánh
    const k = Math.max(1, Math.abs(c.f) + Math.abs(c.w) + Math.abs(D.strafe ? c.s : 0));
    const tf = c.f / k * d.vmax, tw = c.w / k * d.vmax / d.halfTrack, ts = D.strafe ? c.s / k * d.vmax * D.strafe : 0;
    const idle = !this.auto && Math.abs(c.f) + Math.abs(c.w) + Math.abs(c.s) < 0.01;
    const a = idle && this.brake === 'coast' ? 45 : Math.min(D.mu * G_IN, d.accel * (idle ? 1.4 : 1));
    const dvf = clamp(tf - this.vf, -a * dt, a * dt);
    const al = D.lat * G_IN * (D.strafe ? 0.8 : 1), dvs = clamp(ts - this.vs, -al * dt, al * dt);
    const aw = a / d.halfTrack * 1.5, dw = clamp(tw - this.om, -aw * dt, aw * dt);
    this.body.applyImpulse({ x: (this.fx * dvf + this.rx * dvs) * m, y: 0, z: (this.fz * dvf + this.rz * dvs) * m }, true);
    const av = this.body.angvel(); this.body.setAngvel({ x: 0, y: av.y - dw, z: 0 }, true);
    // odometry
    const dx = this.x - this.hist.x, dz = this.z - this.hist.z, dh = wrap(this.heading - this.hist.h);
    const df = dx * this.fx + dz * this.fz, ds = dx * this.rx + dz * this.rz;
    this.enc.f += df; this.enc.s += ds; this.rot += dh; this.enc.l += df + dh * d.halfTrack; this.enc.r += df - dh * d.halfTrack;
    if (Math.abs(df) + Math.abs(ds) > 0.02) this.moved = true;
    this.hist = { x: this.x, z: this.z, h: this.heading };
  }

  // góc nghiêng trục vật trong kẹp: 0 = đầu a hướng lên
  get tilt() { return this.held ? wrap(this.held.roll + (this.wrist.pos - (this.held.wrist0 || 0)) * Math.PI / 180) : 0; }

  // nâng tay lên khi vật đang giữ chạm thảm hoặc chạm đỉnh chồng phía dưới
  _support() {
    const need = this.held ? this.sim.supportHeight(this) : Math.max(1.5, this.sim.emptySupport(this));
    this.blocked = false;
    if (this.h < need - 1e-3) { this.blocked = true; this.arm.pos = clamp(this.spec.lift.deg * liftTFor(this.spec, need), 0, this.spec.lift.deg); this.arm.vel = 0; if (this.arm.mode === 'pos' && this.arm.target < this.arm.pos) this.arm.mode = 'hold'; this._sync(); }
  }

  _roller(dt) {
    this.onRoller = null; if (!this.spec.roller.on) return;
    const off = this.spec.chassis.l / 2 + 0.9, bx = this.x - this.fx * off, bz = this.z - this.fz * off;
    for (const r of ROLLERS) {
      const wall = HALF - Math.abs(bz), same = Math.sign(bz) === Math.sign(r.z);
      if (!same || wall > 1.6 || Math.abs(bx - r.x) > ROLLER_LEN / 2 + 1) continue;
      if (this.fz * -Math.sign(r.z) < 0.9) continue; // lưng phải áp vào thành sân
      this.onRoller = r.id; const sp = this.rollerM.spin * this.rollerM.pct / 100;
      if (sp) this.sim.spinRoller(r.id, sp * 300 * dt, this);
    }
    this.rollerM.pos += this.rollerM.spin * this.rollerM.pct / 100 * 1200 * dt;
  }

  // khung bao trên mặt bằng: thân + kẹp
  rects() {
    const c = this.spec.chassis, rb = this.spec.roller.on ? 0.9 : 0;
    const body = rect(this.x - this.fx * rb / 2, this.z - this.fz * rb / 2, c.w / 2, (c.l + rb) / 2, this);
    const len = Math.max(0.5, this.gf + 1.9 - c.l / 2), mid = c.l / 2 + len / 2;
    return [body, rect(this.x + this.fx * mid, this.z + this.fz * mid, 2.2, len / 2, this)];
  }

  // pose thế giới của item thứ i trong kẹp
  heldPose(i = 0) {
    const t = this.tilt, up = { x: Math.sin(t) * this.rx, y: Math.cos(t), z: Math.sin(t) * this.rz };
    return { x: this.gx + up.x * STEP * i, y: this.h + up.y * STEP * i, z: this.gz + up.z * STEP * i, up };
  }

  dispose() { this.sim.world.removeRigidBody(this.body); }
}

const rect = (x, z, hw, hl, r) => ({ x, z, hw, hl, fx: r.fx, fz: r.fz, rx: r.rx, rz: r.rz });
export const corners = r => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [r.x + r.rx * r.hw * a + r.fx * r.hl * b, r.z + r.rz * r.hw * a + r.fz * r.hl * b]);
export function rectHitsBox(r, x0, x1, z0, z1) { // SAT giữa hình chữ nhật xoay và hộp trục thẳng
  const c = corners(r), b = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  for (const [ax, az] of [[1, 0], [0, 1], [r.fx, r.fz], [r.rx, r.rz]]) {
    const p = c.map(v => v[0] * ax + v[1] * az), q = b.map(v => v[0] * ax + v[1] * az);
    if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false;
  }
  return true;
}
export const quatY = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
export function quatEuler([a, b, c]) { // XYZ, độ (khớp three.js)
  const k = Math.PI / 360, c1 = Math.cos(a * k), c2 = Math.cos(b * k), c3 = Math.cos(c * k), s1 = Math.sin(a * k), s2 = Math.sin(b * k), s3 = Math.sin(c * k);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 };
}
