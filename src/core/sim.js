// Thế giới vật lý: sân, pin/cup, lồng chồng, loader, roller. Chạy được cả trong trình duyệt lẫn Node.
import RAPIER from '@dimforge/rapier3d-compat';
import { HALF, WALL_H, WALL_T, GOALS, LOADERS, ROLLERS, GOAL_BASE, LOADER_D, LOADER_W, LOADER_FLOOR, STEP, PIN_LEN, PIN_R, CUP_LEN, CUP_R,
  PIN_MASS, CUP_MASS, SUPPLY, ZONE_X, clamp, other } from './constants.js';
import { initialObjects, loaderSlot, pinnacle, pin, cup } from './layout.js';
import { Robot, quatY, rectHitsBox, corners } from './robot.js';

export const DT = 1 / 120;
let ready; export const initPhysics = () => (ready ??= RAPIER.init());

const half = el => (el.kind === 'pin' ? PIN_LEN : CUP_LEN) / 2;
const rad = el => (el.kind === 'pin' ? PIN_R : CUP_R);
const G = (member, filter) => ((member << 16) | filter) >>> 0;
const fits = (below, above) => below !== above; // pin lồng cup, cup lồng pin

// Điểm bao lồi của pin: thân 3 cạnh thuôn hai đầu, gờ giữa
function pinHull() {
  const pts = [], ring = (r, y) => { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; pts.push(r * Math.cos(a), y, r * Math.sin(a)); } };
  ring(PIN_R, 0.35); ring(PIN_R, -0.35); ring(0.78, PIN_LEN / 2); ring(0.78, -PIN_LEN / 2);
  return new Float32Array(pts);
}

export class Sim {
  constructor() {
    this.R = RAPIER; this.groups = { field: G(1, 0xff), obj: G(2, 1 | 2 | 4), robot: G(4, 1 | 2 | 4) };
    this.listeners = new Set(); this.reset();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data = {}) { const e = { type, t: this.time, ...data }; for (const f of this.listeners) f(e); }

  reset() {
    this.world?.free();
    const w = this.world = new RAPIER.World({ x: 0, y: -386, z: 0 });
    w.timestep = DT; w.integrationParameters.lengthUnit = 39.37; w.integrationParameters.normalizedPredictionDistance = 0.005; // mặc định 0.02 (0,8 inch) khiến goal đẩy robot khi chưa chạm
    this.owner = new Map(); this.robots = []; this.asms = new Map(); this.nextId = 1; this.time = 0;
    this.goals = Object.fromEntries(GOALS.map(g => [g.id, null]));
    this.loaders = Object.fromEntries(LOADERS.map(l => [l.id, { asm: null, pending: null }]));
    this.supply = { red: this._supply(), blue: this._supply() };
    this.rollers = Object.fromEntries(ROLLERS.map(r => [r.id, { angle: 0, driven: 0 }]));
    this._field();
    for (const o of initialObjects()) {
      if (o.goal) { const g = GOALS.find(v => v.id === o.goal); this._mount(g, o.items); }
      else if (o.lie) this.addFree(o.items, { x: o.x, y: PIN_R + 0.05, z: o.z }, lieQuat(o.lie));
      else this.addFree(o.items, { x: o.x, y: half(o.items[0].el) + 0.02, z: o.z });
    }
  }
  _supply() { return { cup: SUPPLY.cup, ally: SUPPLY.allianceYellow, yy: SUPPLY.yellowYellow, preload: SUPPLY.preload }; }

  _field() {
    const w = this.world, R = RAPIER, fix = (hx, hy, hz, x, y, z, fr = 0.5) => w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(fr).setCollisionGroups(this.groups.field));
    fix(HALF + 30, 1, HALF + 30, 0, -1, 0, 0.9);
    const t = WALL_T / 2, y = WALL_H / 2;
    fix(HALF + WALL_T, y, t, 0, y, -HALF - t, 0.1); fix(HALF + WALL_T, y, t, 0, y, HALF + t, 0.1);
    fix(t, y, HALF, -HALF - t, y, 0, 0.1); fix(t, y, HALF, HALF + t, y, 0, 0.1);
    for (const g of GOALS) fix(GOAL_BASE / 2, g.h / 2, GOAL_BASE / 2, g.x, g.h / 2, g.z, 0.2);
    for (const l of LOADERS) fix(LOADER_D / 2, 1.6, LOADER_W / 2, l.x + l.dir * LOADER_D / 2, 1.6, l.z, 0.1);
  }

  // ---- cụm vật (assembly) ----
  _colliders(body, items) {
    const y0 = -(items.length - 1) * STEP / 2;
    items.forEach((it, i) => {
      const isPin = it.el.kind === 'pin';
      const d = (isPin ? RAPIER.ColliderDesc.convexHull(pinHull()) : RAPIER.ColliderDesc.cylinder(CUP_LEN / 2, CUP_R))
        .setTranslation(0, y0 + i * STEP, 0).setMass(isPin ? PIN_MASS : CUP_MASS).setFriction(0.55).setRestitution(0.08).setCollisionGroups(this.groups.obj);
      this.world.createCollider(d, body);
    });
  }
  addFree(items, p, q = { x: 0, y: 0, z: 0, w: 1 }, v, w) { // p: tâm vật dưới cùng
    const up = rotUp(q), k = (items.length - 1) * STEP / 2;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x + up.x * k, p.y + up.y * k, p.z + up.z * k).setRotation(q)
      .setLinearDamping(0.25).setAngularDamping(1.6).setCcdEnabled(true));
    this._colliders(body, items);
    if (v) body.setLinvel(v, true); if (w) body.setAngvel(w, true);
    const a = { id: this.nextId++, items, state: 'free', body }; this.asms.set(a.id, a); return a;
  }
  _mount(goal, items) {
    const k = (items.length - 1) * STEP / 2;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(goal.x, goal.h + k, goal.z));
    this._colliders(body, items);
    const a = { id: this.nextId++, items, state: 'goal', goal: goal.id, body }; this.asms.set(a.id, a); this.goals[goal.id] = a; return a;
  }
  _remove(a) { this.world.removeRigidBody(a.body); this.asms.delete(a.id); if (a.state === 'goal') this.goals[a.goal] = null; if (a.state === 'loader') this.loaders[a.loader].asm = null; }

  itemPos(a, i) {
    const t = a.body.translation(), up = rotUp(a.body.rotation()), y = (i - (a.items.length - 1) / 2) * STEP;
    return { x: t.x + up.x * y, y: t.y + up.y * y, z: t.z + up.z * y, up };
  }

  // ---- kẹp ----
  candidates(r) {
    const out = [];
    for (const a of this.asms.values()) {
      const up = rotUp(a.body.rotation()).y; if (a.state === 'free' && up > 0.35 && up < 0.94) continue;
      a.items.forEach((it, i) => {
        const p = this.itemPos(a, i), dx = p.x - r.gx, dz = p.z - r.gz, f = dx * r.fx + dz * r.fz, s = dx * r.rx + dz * r.rz, dy = p.y - r.h;
        const lying = Math.abs(up) < 0.5;
        if (Math.abs(f) > 2.7 || Math.abs(s) > 2.6 || Math.abs(dy) > (lying ? 2.3 : 2.0)) return;
        out.push({ a, i, d: Math.hypot(f, s) + Math.abs(dy) * 0.9 });
      });
    }
    return out.sort((p, q) => p.d - q.d);
  }
  grab(r) {
    const c = this.candidates(r)[0]; if (!c) return false;
    const { a, i } = c, up = rotUp(a.body.rotation()), from = a.state, loaderId = a.loader, goalId = a.goal;
    if (from === 'loader' && this.loaders[loaderId].hand > 0) return false; // 3.3.4: phải buông tay trước
    const p0 = this.itemPos(a, i);
    let items, rest, roll;
    if (Math.abs(up.y) > 0.9) {
      const inv = up.y < 0, list = inv ? [...a.items].reverse().map(flip) : a.items, k = inv ? a.items.length - 1 - i : i;
      items = list.slice(k); rest = list.slice(0, k); roll = 0;
    } else { // đang nằm: căn trục theo phương ngang của kẹp
      if (a.items.length > 2) return false;
      items = a.items; rest = [];
      let s = up.x * r.rx + up.z * r.rz; if (Math.abs(s) < 0.3) s = up.x * r.fx + up.z * r.fz;
      roll = s >= 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const base = this.itemPos(a, Math.abs(up.y) > 0.9 && up.y < 0 ? a.items.length - 1 : 0), goal = GOALS.find(g => g.id === goalId);
    this._remove(a);
    if (rest.length) { if (from === 'goal') this._mount(goal, rest); else this.addFree(rest, { x: base.x, y: base.y, z: base.z }); }
    r.held = { items, roll, wrist0: r.wrist.pos, blend: 0, from: p0 };
    this.emit('grab', { robot: r, from, goal, count: items.length, loader: loaderId });
    return true;
  }

  // đích lồng hợp lệ cho vật dưới cùng đang giữ
  nestTarget(r, items = this.upright(r)?.items, bottomY = this.upright(r)?.y, maxLat = 1.4) {
    if (!items) return null;
    const kind = items[0].el.kind; let best = null;
    const test = (x, z, seat, t) => { const d = Math.hypot(x - r.gx, z - r.gz), gap = bottomY - seat; if (d <= maxLat && gap > -0.9 && gap < 4.5 && (!best || gap < best.gap)) best = { ...t, x, z, seat, gap, d }; };
    for (const g of GOALS) {
      const a = this.goals[g.id];
      if (!a) { if (kind === 'pin') test(g.x, g.z, g.h, { goal: g }); continue; }
      if (fits(a.items.at(-1).el.kind, kind)) test(g.x, g.z, g.h + a.items.length * STEP, { goal: g, a });
    }
    for (const a of this.asms.values()) {
      if (a.state !== 'free' || Math.abs(rotUp(a.body.rotation()).y) < 0.96) continue;
      const inv = rotUp(a.body.rotation()).y < 0, top = this.itemPos(a, inv ? 0 : a.items.length - 1);
      if (fits(a.items[inv ? 0 : a.items.length - 1].el.kind, kind)) test(top.x, top.z, top.y + STEP, { a, inv });
    }
    return best;
  }
  upright(r) { // chuẩn hóa chồng đang giữ theo chiều thẳng đứng; null nếu đang nghiêng
    if (!r.held) return null; const c = Math.cos(r.tilt), it = r.held.items;
    if (Math.abs(c) < 0.94) return null;
    return c > 0 ? { items: it, y: r.h } : { items: [...it].reverse().map(flip), y: r.h - (it.length - 1) * STEP };
  }
  release(r) {
    const u = this.upright(r), held = r.held; r.held = null;
    if (!u) { // thả khi đang nghiêng
      const t = wrapTilt(held, r), ax = { x: Math.sin(t) * r.rx, y: Math.cos(t), z: Math.sin(t) * r.rz };
      this.addFree(held.items, { x: r.gx, y: r.h, z: r.gz }, quatFromUp(ax), { x: r.vf * r.fx, y: 0, z: r.vf * r.fz });
      this.emit('release', { robot: r, nested: false }); return;
    }
    const t = this.nestTarget(r, u.items, u.y);
    if (t?.goal) {
      const all = [...(t.a ? t.a.items : []), ...u.items]; if (t.a) this._remove(t.a);
      this._mount(t.goal, all); this.emit('score', { robot: r, goal: t.goal, count: u.items.length });
    } else if (t) {
      const b = t.inv ? [...t.a.items].reverse().map(flip) : t.a.items, p = this.itemPos(t.a, t.inv ? t.a.items.length - 1 : 0);
      this._remove(t.a); this.addFree([...b, ...u.items], { x: p.x, y: half(b[0].el) + 0.02, z: p.z }); this.emit('nest', { robot: r });
    } else {
      this.addFree(u.items, { x: r.gx, y: u.y, z: r.gz }, quatY(-r.heading), { x: this._vx(r), y: 0, z: this._vz(r) });
      this.emit('release', { robot: r, nested: false });
    }
  }
  _vx(r) { const v = r.body.linvel(), w = r.body.angvel().y; return v.x + w * (r.gz - r.z); }
  _vz(r) { const v = r.body.linvel(), w = r.body.angvel().y; return v.z - w * (r.gx - r.x); }

  // cao độ tối thiểu của tâm kẹp khi đang giữ vật
  supportHeight(r) {
    const it = r.held.items, n = it.length, c = Math.cos(r.tilt), s = Math.abs(Math.sin(r.tilt));
    const ext = c >= 0 ? half(it[0].el) * c : half(it.at(-1).el) * -c + (n - 1) * STEP * -c;
    const low = ext + s * rad(it[0].el); let need = low + 0.02;
    const u = this.upright(r); if (!u) return need;
    const drop = r.h - u.y, seat = this.nestTarget(r, u.items, u.y, 1.4);
    if (seat) need = Math.max(need, seat.seat + drop);
    else {
      for (const g of GOALS) { // đặt lên mép goal khi không khớp lỗ
        const d = Math.max(Math.abs(g.x - r.gx), Math.abs(g.z - r.gz)); if (d > GOAL_BASE / 2 + 0.6) continue;
        const a = this.goals[g.id], top = a ? g.h + (a.items.length - 1) * STEP + STEP : g.h, y = top + half(u.items[0].el) + drop;
        if (y - r.h < 0.7) need = Math.max(need, y);
      }
    }
    return need;
  }
  emptySupport(r) {
    for (const g of GOALS) if (Math.max(Math.abs(g.x - r.gx), Math.abs(g.z - r.gz)) < GOAL_BASE / 2 + 0.5) return Math.min(g.h + 0.6, r.h + 0.7);
    return 0;
  }

  // vật đang giữ quẹt vào vật khác: đẩy vật tự do, hất đổ chồng trên goal
  _heldCollide(r) {
    const u = this.upright(r), n = r.held.items.length;
    const aligned = this.nestTarget(r, u?.items, u?.y, 1.5)?.a;
    for (const a of [...this.asms.values()]) {
      if (a === aligned || a.state === 'loader') continue;
      if (a.state === 'free') { const t = a.body.translation(); if (Math.abs(t.x - r.gx) > 20 || Math.abs(t.z - r.gz) > 20) continue; }
      hit: for (let i = 0; i < a.items.length; i++) {
        const p = this.itemPos(a, i);
        for (let k = 0; k < n; k++) {
          const h = r.heldPose(k), dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz), lim = Math.abs(p.up.y) > 0.7 ? 2.9 : 3.6;
          if (d > lim || Math.abs(p.y - h.y) > (Math.abs(p.up.y) > 0.7 ? STEP * 1.75 : 4.2)) continue;
          const nx = dx / (d || 1), nz = dz / (d || 1), vn = this._vx(r) * nx + this._vz(r) * nz;
          if (a.state === 'free') {
            const v = a.body.linvel(), want = Math.max(vn, 0) + (lim - d) * 6, dv = want - (v.x * nx + v.z * nz);
            if (dv > 0) a.body.applyImpulseAtPoint({ x: nx * dv * a.body.mass() * 0.6, y: 0, z: nz * dv * a.body.mass() * 0.6 }, { x: p.x, y: p.y, z: p.z }, true);
          } else if (vn > 9 && a.items.length > 1) this.knock(a, Math.max(1, i), { x: nx * vn, y: 0, z: nz * vn }, r);
          break hit;
        }
      }
    }
  }
  knock(a, i, v, r) {
    const goal = GOALS.find(g => g.id === a.goal), keep = a.items.slice(0, i), gone = a.items.slice(i), y = goal.h + i * STEP;
    this._remove(a); this._mount(goal, keep);
    this.addFree(gone, { x: goal.x, y: y + 0.3, z: goal.z }, undefined, v, { x: v.z * 0.15, y: 0, z: -v.x * 0.15 });
    this.emit('knock', { robot: r, goal, count: gone.length });
  }

  // ---- loader & kho ----
  // what: {kind:'pinnacle'|'pin'|'cup', pin:'ally'|'yy', up:'red'|'blue'|'yellow', gray:'down'|'up'}
  canLoad(id, what) {
    const l = LOADERS.find(v => v.id === id), s = this.supply[l.color], st = this.loaders[id];
    if (st.asm || st.pending) return 'Loader đang có vật';
    if (what.kind !== 'pin' && s.cup < 1) return 'Hết cup trong kho';
    if (what.kind !== 'cup' && s[what.pin === 'yy' ? 'yy' : 'ally'] < 1) return 'Hết loại pin này trong kho';
    return null;
  }
  load(id, what = {}, delay = 0.9) {
    what = { kind: 'pinnacle', pin: 'ally', gray: 'down', ...what };
    const why = this.canLoad(id, what); if (why) return why;
    const l = LOADERS.find(v => v.id === id), s = this.supply[l.color], top = what.pin === 'yy' ? 'yellow' : (what.up || l.color), items = [];
    if (what.kind !== 'pin') { s.cup--; items.push({ el: what.gray === 'down' ? cup('clear', 'gray') : cup('gray', 'clear'), up: true }); }
    if (what.kind !== 'cup') { s[what.pin === 'yy' ? 'yy' : 'ally']--; items.push({ el: pin(top, what.pin === 'yy' ? 'yellow' : top === 'yellow' ? l.color : 'yellow'), up: true }); }
    this.loaders[id].pending = { t: delay, items }; return null;
  }
  _loaders(dt) {
    for (const l of LOADERS) {
      const st = this.loaders[l.id]; if (!st.pending) continue;
      if ((st.pending.t -= dt) > 0) continue;
      const p = loaderSlot(l), busy = [...this.robots].some(r => Math.hypot(r.gx - p.x, r.gz - p.z) < 2.6 && r.h < 9);
      if (busy) continue; // không thả vật khi kẹp đang ở trong loader
      const k = (st.pending.items.length - 1) * STEP / 2, body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, LOADER_FLOOR + CUP_LEN / 2 + k, p.z));
      const a = { id: this.nextId++, items: st.pending.items, state: 'loader', loader: l.id, body }; this.asms.set(a.id, a); st.asm = a; st.pending = null;
      this.emit('loaded', { loader: l });
    }
  }

  // ---- roller ----
  spinRoller(id, deg, robot) { const r = this.rollers[id]; r.angle += deg; r.driven = 0.12; r.by = robot; }
  rollerColor(id) {
    const r = this.rollers[id], f = ROLLERS.find(v => v.id === id).faces, k = ((Math.round(r.angle / 120) % 3) + 3) % 3;
    return f[(3 - k) % 3]; // +120°: mặt dưới (chỉ số 2) lên trên; +240°: mặt ngoài (1)
  }
  _rollers(dt) {
    for (const id in this.rollers) {
      const r = this.rollers[id]; if (r.driven > 0) { r.driven -= dt; continue; }
      const e = Math.round(r.angle / 120) * 120 - r.angle; r.angle += Math.abs(e) < 0.5 ? e : clamp(e * 12, -400, 400) * dt;
    }
  }

  addRobot(o) { const r = new Robot(this, o); this.robots.push(r); return r; }

  step() {
    this.time += DT;
    for (const r of this.robots) r.step(DT);
    for (const r of this.robots) if (r.held) this._heldCollide(r);
    this._loaders(DT); this._rollers(DT);
    this.world.step();
    if ((this._tick = (this._tick || 0) + 1) % 6 === 0) this._housekeep();
  }

  _housekeep() {
    for (const a of [...this.asms.values()]) {
      if (a.state !== 'free') continue;
      const t = a.body.translation(), up = rotUp(a.body.rotation());
      if (Math.abs(t.x) > HALF + 1 || Math.abs(t.z) > HALF + 1 || t.y < -5) { // 3.3.3: trả lại sát thành sân
        const x = clamp(t.x, -HALF + 3, HALF - 3), z = clamp(t.z, -HALF + 3, HALF - 3);
        let near = null; for (const r of this.robots) if (!near || Math.hypot(r.x - x, r.z - z) < Math.hypot(near.x - x, near.z - z)) near = r;
        const items = a.items; this._remove(a); let y = CUP_LEN / 2 + 0.1; this.addFree(items, { x, y, z });
        this.emit('out', { robot: near, count: items.length }); continue;
      }
      if (a.items.length > 2 && Math.abs(up.y) < 0.55) { // chồng cao đổ thì rời thành từng bộ
        const q = a.body.rotation(), v = a.body.linvel(), w = a.body.angvel(), pos = a.items.map((_, i) => this.itemPos(a, i)), items = a.items;
        this._remove(a);
        for (let i = 0; i < items.length; i += 2) this.addFree(items.slice(i, i + 2), { ...pos[i], y: Math.max(pos[i].y, 1.7) }, q, v, w);
      }
    }
  }

  // ---- truy vấn cho chấm điểm / trọng tài ----
  parkedAt(r) { // loader cùng màu mà robot đang chạm (dung sai nhỏ theo 5.1.4)
    const e = 0.45;
    return LOADERS.find(l => l.color === r.color && r.rects().some(b => rectHitsBox(b, Math.min(l.x, l.x + l.dir * (LOADER_D + e)), Math.max(l.x, l.x + l.dir * (LOADER_D + e)), l.z - LOADER_W / 2 - e, l.z + LOADER_W / 2 + e)))?.id || null;
  }
  zoneTouch(r, color) { // robot chạm vùng liên minh `color`? 'full' nếu nằm trọn bên trong
    const s = color === 'red' ? -1 : 1, xs = r.rects().flatMap(corners).map(c => c[0] * s);
    return { touch: Math.max(...xs) > ZONE_X + 0.3, full: Math.min(...xs) > ZONE_X };
  }
  scoringState() {
    const goals = GOALS.filter(g => this.goals[g.id]).map(g => ({ goal: g, items: this.goals[g.id].items })), floor = [];
    for (const a of this.asms.values()) {
      if (a.state !== 'free' || a.items.length < 3) continue;
      const up = rotUp(a.body.rotation()).y, inv = up < 0, t = a.body.translation(), items = inv ? [...a.items].reverse().map(flip) : a.items;
      const base = this.itemPos(a, inv ? a.items.length - 1 : 0), onFloor = Math.abs(base.y - half(items[0].el)) < 0.4;
      const zone = t.x - CUP_R > ZONE_X ? 'blue' : t.x + CUP_R < -ZONE_X ? 'red' : null;
      floor.push({ items, upright: Math.abs(up) > 0.985 && onFloor, zone, x: t.x, z: t.z });
    }
    const parked = { red: 0, blue: 0 }, seen = new Set();
    for (const r of this.robots) { const p = this.parkedAt(r); if (p && !seen.has(p)) { seen.add(p); parked[r.color]++; } }
    return { goals, floor, rollers: ROLLERS.map(r => ({ id: r.id, name: r.name.replace('Roller ', ''), color: this.rollerColor(r.id) })), parked };
  }

  // tia đo khoảng cách (bỏ qua chính robot)
  ray(r, ox, oy, oz, dx, dy, dz, max) {
    const hit = this.world.castRay(new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }), max, true, undefined, undefined, undefined, r.body);
    return hit ? hit.timeOfImpact ?? hit.toi : null;
  }
}

export const flip = it => ({ el: it.el, up: !it.up });
const wrapTilt = (held, r) => held.roll + (r.wrist.pos - (held.wrist0 || 0)) * Math.PI / 180;
export const rotUp = q => ({ x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) });
export function quatFromUp(u) { // quay (0,1,0) -> u
  const d = u.y; if (d < -0.99999) return { x: 1, y: 0, z: 0, w: 0 };
  const q = { x: u.z, y: 0, z: -u.x, w: 1 + d }, l = Math.hypot(q.x, q.z, q.w); return { x: q.x / l, y: 0, z: q.z / l, w: q.w / l };
}
const lieQuat = ([x, z]) => quatFromUp({ x, y: 0, z });
export { half, rad, other, pinnacle };
