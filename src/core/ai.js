// Chế độ tự động có sẵn: chọn việc theo điểm/giây, tìm đường A*, gắp ở loader, xếp goal, xoay roller, đỗ.
import { HALF, TILE, GOALS, LOADERS, ROLLERS, STEP, clamp, wrap, other } from './constants.js';
import { DT } from './sim.js';
import { loaderSlot } from './layout.js';
import { liftPose, liftTFor } from './spec.js';
import { scoreSolo, scoreAlliance } from './scoring.js';

export const CLEAR = 3.75; // cup phải cao hơn đầu pin 3.25" mới lướt qua được
const CELL = 3.9, N = Math.round(2 * HALF / CELL);
const toC = v => clamp(Math.floor((v + HALF) / CELL), 0, N - 1), toW = i => -HALF + (i + 0.5) * CELL;

export function planPath(sim, r, tx, tz, limitX, avoid = []) {
  const cost = new Float32Array(N * N), rad = Math.hypot(r.spec.chassis.w, r.spec.chassis.l) / 2;
  const others = sim.robots.filter(o => o !== r), loose = [...sim.asms.values()].filter(a => a.state === 'free').map(a => ({ p: a.body.translation(), tall: a.items.length > 2 }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = toW(i), z = toW(j); let c = 1; const w = HALF - Math.max(Math.abs(x), Math.abs(z)); if (w < rad) c += (rad - w) * 3;
    for (const g of GOALS) { const d = Math.hypot(g.x - x, g.z - z); if (d < rad + 3.8) c += d < rad + 1.5 ? 90 : 25; }
    for (const l of LOADERS) { const p = loaderSlot(l), d = Math.hypot(p.x - x, p.z - z); if (d < rad + 3) c += sim.loaders[l.id].asm ? 60 : 12; }
    for (const a of avoid) if (Math.hypot(a[0] - x, a[1] - z) < 7) c += 80;
    for (const o of others) { const d = Math.hypot(o.x - x, o.z - z); if (d < rad * 2 + 3) c += 45; }
    for (const a of loose) { const d = Math.hypot(a.p.x - x, a.p.z - z); if (d < rad) c += a.tall ? 30 : 2.2; }
    if (limitX && x * limitX > TILE - rad - 1) c += 400;
    cost[j * N + i] = c;
  }
  const s = toC(r.z) * N + toC(r.x), e = toC(tz) * N + toC(tx), g = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N);
  const H = k => Math.hypot((k % N) - (e % N), ((k / N) | 0) - ((e / N) | 0)); g[s] = 0; const open = [[H(s), s]];
  while (open.length) {
    let b = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[b][0]) b = i;
    const [, k] = open[b]; open[b] = open.at(-1); open.pop(); if (done[k]) continue; done[k] = 1; if (k === e) break;
    const x = k % N, y = (k / N) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const q = ny * N + nx, ng = g[k] + (dx && dy ? 1.414 : 1) * (cost[q] + cost[k]) / 2; if (ng < g[q]) { g[q] = ng; from[q] = k; open.push([ng + H(q), q]); }
    }
  }
  const pts = []; for (let k = e; k !== -1 && k !== s; k = from[k]) pts.push([toW(k % N), toW((k / N) | 0)]); pts.reverse();
  // rút gọn theo tầm nhìn thẳng
  const line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 2); let c = 0; for (let i = 0; i <= n; i++) c += cost[toC(a[1] + (b[1] - a[1]) * i / n) * N + toC(a[0] + (b[0] - a[0]) * i / n)]; return c / (n + 1) * d / CELL; };
  const out = []; let cur = [r.x, r.z], i = 0;
  while (i < pts.length) {
    let j = i; for (let k = pts.length - 1; k > i; k--) { const gc = (from[0], k); let pathC = 0; for (let m = i; m <= k; m++) pathC += cost[toC(pts[m][1]) * N + toC(pts[m][0])]; if (line(cur, pts[k]) <= pathC * 1.08 + 0.5) { j = gc; break; } }
    cur = pts[j]; out.push(cur); i = j + 1;
  }
  if (out.length) out[out.length - 1] = [tx, tz]; else out.push([tx, tz]);
  return { pts: out, cost: g[e] * CELL };
}

export class AIController {
  constructor(robot, match, phase) { Object.assign(this, { r: robot, m: match, sim: match.sim, phase }); this.status = ''; this.gen = this.main(); this.bad = {}; this.rolled = {}; }
  step() { if (!this.gen) return; if (this.gen.next().done) { this.gen = null; this.r.setDrive(0, 0); } }
  stop() { this.gen = null; for (const k in this.m.claims) if (this.m.claims[k] === this.r.slot) delete this.m.claims[k]; }
  get left() { return this.m.clock; }

  *until(fn, t = 2) { for (let k = 0; k < t; k += DT) { if (fn()) return true; yield; } return fn(); }
  *wait(t) { for (let k = 0; k < t; k += DT) yield; }
  *move(cmd, t = 3) { // chờ lệnh tự khép vòng, phát hiện kẹt
    const r = this.r; let mk = 0, p = [r.x, r.z, r.heading]; for (let k = 0; k < t; k += DT) { if (cmd.done) return true; yield; if ((mk += DT) < 0.4) continue; const still = Math.hypot(r.x - p[0], r.z - p[1]) < 0.5 && Math.abs(wrap(r.heading - p[2])) < 0.05; mk = 0; p = [r.x, r.z, r.heading]; if (still) { this.r.stopAuto(); this.r.setDrive(0, 0); return false; } }
    this.r.stopAuto(); this.r.setDrive(0, 0); return false;
  }
  limit() { return this.m.type === 'alliance' && (this.phase === 'auton' || this.left < 34) ? (this.r.color === 'red' ? 1 : -1) : 0; }
  *go(x, z) {
    const t0 = this.m.elapsed, avoid = [];
    for (let n = 0; n < 4 && this.m.elapsed - t0 < 7; n++) {
      const { pts } = planPath(this.sim, this.r, x, z, this.limit(), avoid); let ok = true;
      for (let i = 0; i < pts.length; i++) {
        const last = i === pts.length - 1, h = Math.atan2(pts[i][0] - this.r.x, -(pts[i][1] - this.r.z)), rev = Math.abs(wrap(h - this.r.heading)) > 1.9;
        if (!(yield* this.move(this.r.goTo(pts[i][0], pts[i][1], { rev, tol: last ? 2.2 : 4, slow: last }), 4))) { ok = false; const s = rev ? -1 : 1; avoid.push([this.r.x + this.r.fx * 6 * s, this.r.z + this.r.fz * 6 * s]); break; }
      }
      if (ok) return true; yield* this.move(this.r.driveFor(n % 2 ? 6 : -6, 70), 0.8);
    }
    return false;
  }
  *face(x, z) { return yield* this.move(this.r.turnTo(Math.atan2(x - this.r.x, -(z - this.r.z)), 100), 1.6); }
  arm(h) { const s = this.r.spec; this.r.arm.to(s.lift.deg * liftTFor(s, h)); }

  // điểm tăng thêm nếu đặt items lên goal g
  gain(g, items) {
    const st = this.sim.scoringState(), c = this.r.color, sc = () => { if (this.m.type === 'alliance') { const s = scoreAlliance(st); return s[c].total - s[other(c)].total; } return scoreSolo(st).total; };
    const a = sc(), e = st.goals.find(v => v.goal.id === g.id); if (e) e.items = [...e.items, ...items]; else st.goals.push({ goal: g, items }); let d = sc() - a;
    const cups = (e ? e.items : items).filter(i => i.el.kind === 'cup').length; if (g.type === 'alliance' && cups <= 3) d = Math.max(d * 0.5, 8.7); // giá trị kỳ vọng của super stack
    if (this.phase === 'auton' && g.type === 'alliance') d += 6; return d;
  }
  seat(g) { const a = this.sim.goals[g.id]; return g.h + (a ? a.items.length * STEP : 0); }
  canPlace(g) {
    const a = this.sim.goals[g.id], h = this.seat(g) + CLEAR - 0.1, L = this.r.spec.lift, u = this.r.held ? this.sim.upright(this.r) : null; if (this.bad[g.id] > 1) return false;
    if (this.m.type === 'alliance' && g.type === 'alliance' && g.color !== this.r.color) return false;
    if (u && a && a.items.at(-1).el.kind === u.items[0].el.kind) return false; if (u && !a && u.items[0].el.kind !== 'pin') return false;
    if (h > Math.min(L.hmax, this.r.d.usefulMax)) return false; const c = this.m.claims[g.id]; return !c || c === this.r.slot;
  }
  approach(g, f) { // chọn hướng tiếp cận rẻ nhất
    let best = null; const lim = this.limit();
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, d = f + 5, x = g.x - Math.sin(a) * d, z = g.z + Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 9.5) continue;
      if (lim && x * lim > TILE - 11) continue; let c = Math.hypot(x - this.r.x, z - this.r.z);
      for (const o of GOALS) if (o !== g && Math.hypot(o.x - x, o.z - z) < 13.5) c += 200; for (const o of this.sim.robots) if (o !== this.r && Math.hypot(o.x - x, o.z - z) < 19) c += 120;
      for (const b of this.sim.asms.values()) if (b.state === 'free') { const p = b.body.translation(), vx = p.x - x, vz = p.z - z, al = vx * Math.sin(a) - vz * Math.cos(a), la = Math.abs(vx * Math.cos(a) + vz * Math.sin(a)); if (al > -9 && al < d + 2 && la < 8) c += 7; }
      c += Math.abs(wrap(a - Math.atan2(x - this.r.x, -(z - this.r.z)))) * 6; // ít phải xoay lại
      if (!best || c < best.c) best = { x, z, a, c };
    }
    return best;
  }

  *place(g) {
    const r = this.r, hi = Math.min(r.spec.lift.hmax, this.seat(g) + CLEAR), F = h => liftPose(r.spec, liftTFor(r.spec, h)).f, f = (F(hi) + F(this.seat(g))) / 2, ap = this.approach(g, f); if (!ap) { this.bad[g.id] = 9; return false; }
    this.m.claims[g.id] = r.slot; this.status = `Xếp ${g.name}`; this.arm(Math.max(hi, r.h));
    const fail = () => { this.bad[g.id] = (this.bad[g.id] || 0) + 1; delete this.m.claims[g.id]; return false; };
    if (!(yield* this.go(ap.x, ap.z))) return fail(); this.arm(hi); yield* this.face(g.x, g.z); yield* this.until(() => r.h > hi - 0.4 || r.arm.done, 3);
    const err = () => Math.hypot(r.x + r.fx * f - g.x, r.z + r.fz * f - g.z); // tay quay theo cung nên căn theo tầm với trung bình
    yield* this.move(r.goTo(g.x, g.z, { off: f, pct: 55, tol: 0.5 }), 2.5); if (err() > 0.9) { yield* this.move(r.driveFor(-6, 60), 1.2); yield* this.face(g.x, g.z); yield* this.move(r.goTo(g.x, g.z, { off: f, pct: 40, tol: 0.5 }), 2.5); }
    const u = this.sim.upright(r), t = u && this.sim.nestTarget(r); if (!t?.goal) { yield* this.move(r.driveFor(-7, 60), 1.2); return fail(); }
    this.arm(Math.max(2.2, hi - 5)); yield* this.until(() => r.blocked || r.arm.done, 1.2); const n = this.sim.goals[g.id]?.items.length || 0;
    r.claw.to(0); yield* this.until(() => !r.held, 0.8); delete this.m.claims[g.id]; const ok = (this.sim.goals[g.id]?.items.length || 0) > n;
    if (r.spec.lift.type !== 'dr4b' && r.spec.lift.type !== 'cascade') this.arm(hi); yield* this.move(r.driveFor(-6.5, 90), 1); return ok;
  }

  *fetch(l) {
    const r = this.r, s = loaderSlot(l), h = 3.7, f = liftPose(r.spec, liftTFor(r.spec, h)).f; this.status = `Lấy pinnacle ở ${l.name}`;
    r.claw.to(0); this.arm(h); if (!(yield* this.go(s.x + l.dir * (f + 9), s.z))) return false; yield* this.face(s.x, s.z);
    if (!(yield* this.until(() => this.sim.loaders[l.id].asm, 3.5))) return false;
    yield* this.until(() => r.arm.done, 2); yield* this.move(r.goTo(s.x, s.z, { off: r.gf, pct: 75, tol: 0.7 }), 2);
    r.claw.to(467); yield* this.until(() => r.claw.done, 0.6); this.arm(5.5); yield* this.move(r.driveFor(-7, 90), 1.2); return !!r.held;
  }

  // độ cao để vật đang giữ đi qua trên chồng của goal trung lập cạnh roller (tránh lỗi 5.3.4)
  clearH(ro) { const g = GOALS.find(q => q.id === ro.id); return this.r.held && g && this.sim.goals[g.id] ? this.seat(g) + CLEAR + 2 : 0; }
  *roll(ro) {
    const ch = this.clearH(ro); if (ch) this.arm(ch); const r = this.r, want = this.m.type === 'alliance' ? r.color : 'red', sz = Math.sign(ro.z), d = r.spec.chassis.l / 2 + 0.9; this.status = `Xoay ${ro.name}`; this.rolled[ro.id] = (this.rolled[ro.id] || 0) + 1; this.m.claims[ro.id + 'r'] = r.slot;
    const end = v => { delete this.m.claims[ro.id + 'r']; if (!v) this.bad[ro.id + 'r'] = 9; return v; };
    // roller dài 25": vào lệch tâm để không kẹt giữa goal và thành sân
    const z = sz * (HALF - d - 10); let best = null; for (const o of ro.zone.startsWith('neutral') ? [-11.5, 11.5] : [-7, 0, 7]) { const { cost } = planPath(this.sim, r, ro.x + o, z, this.limit()); if (!best || cost < best.cost) best = { x: ro.x + o, cost }; }
    if (!(yield* this.go(best.x, z))) return end(false); if (ch) yield* this.until(() => r.arm.done, 2); yield* this.move(r.turnTo(sz < 0 ? Math.PI : 0, 100), 1.6);
    r.driveFor(-17, 60); if (!(yield* this.until(() => r.onRoller === ro.id, 1.6))) { r.stopAuto(); r.setDrive(0.4, 0); yield* this.wait(0.3); return end(false); }
    r.stopAuto(); r.setDrive(-0.12, 0); const back = this.sim.rollerColor(ro.id), faces = ro.faces; const dir = faces[(faces.indexOf(back) + 1) % 3] === want ? -1 : 1;
    r.rollerM.spin = dir; yield* this.until(() => this.sim.rollerColor(ro.id) === want, 1.5); yield* this.wait(0.06); r.rollerM.spin = 0; yield* this.move(r.driveFor(7, 90), 1); return end(this.sim.rollerColor(ro.id) === want);
  }

  *park() {
    const r = this.r, mine = LOADERS.filter(l => l.color === r.color), l = mine.sort((a, b) => this.taken(a) - this.taken(b) || Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z))[0], s = loaderSlot(l); this.status = `Đỗ tại ${l.name}`; this.m.claims[l.id + 'p'] = r.slot;
    this.arm(7.5); yield* this.go(s.x + l.dir * (r.gf + 7), s.z); yield* this.face(s.x, s.z); r.goTo(s.x, s.z, { off: r.gf, pct: 60 }); yield* this.until(() => this.sim.parkedAt(r), 2); r.stopAuto(); r.setDrive(0.1, 0); yield* this.wait(0.15); r.setDrive(0, 0);
    while (true) yield;
  }
  taken(l) { const c = this.m.claims[l.id + 'p']; return c && c !== this.r.slot ? 1 : 0; }

  *main() {
    const r = this.r, al = this.m.type === 'alliance', home = LOADERS.find(l => l.id === r.homeLoader), v = r.d.vmax * 0.5; let cur = home, miss = 0;
    while (true) {
      const T = this.left;
      if (al && this.phase === 'driver') { const d = Math.hypot(home.x - r.x, home.z - r.z); if (T < d / v + 4.5) { yield* this.park(); return; } }
      const opts = [];
      if (r.held && !this.sim.upright(r)) { if (r.spec.claw.wrist) { r.wrist.to(r.wrist.pos - r.tilt * 57.2958); yield* this.wait(0.6); } else r.claw.to(0); }
      if (r.held) for (const g of GOALS) if (this.canPlace(g)) { const t = Math.hypot(g.x - r.x, g.z - r.z) / v + 2.6 + Math.hypot(g.x - cur.x, g.z - cur.z) / v * 0.6 + this.seat(g) / 40; if (t < T + 1.5) opts.push({ v: this.gain(g, this.sim.upright(r)?.items || r.held.items) / t, f: () => this.place(g) }); }
      if (r.spec.roller.on) for (const ro of ROLLERS) {
        if (al && ro.zone === other(r.color)) continue; const want = al ? r.color : 'red'; if (this.sim.rollerColor(ro.id) === want || this.bad[ro.id + 'r'] || this.m.claims[ro.id + 'r'] || this.clearH(ro) > r.spec.lift.hmax) continue;
        const t = Math.hypot(ro.x - r.x, ro.z * 0.85 - r.z) / v + 2.6; if (t < T) opts.push({ v: (al && this.phase === 'auton' ? 16 : this.sim.rollerColor(ro.id) === other(want) && al ? 12 : 6) / t / (1 + (this.rolled[ro.id] || 0) * (T < 30 ? 0.3 : 1)), f: () => this.roll(ro) });
      }
      if (!r.held) for (const l of LOADERS) { if (l.color !== r.color) continue; const s = this.sim.loaders[l.id], k = this.sim.supply[l.color]; if (al && l !== home) continue; if (!s.asm && !s.pending && (k.cup < 1 || k.ally + k.yy < 1)) continue;
        const t = Math.hypot(l.x - r.x, l.z - r.z) / v + 5; if (t < T) opts.push({ v: (9 - miss * 2) / t, f: () => { cur = l; return this.fetch(l); } }); }
      if (!opts.length) { if (al && this.phase === 'driver') { yield* this.park(); return; } this.status = 'Chờ'; yield* this.wait(0.25); continue; }
      opts.sort((a, b) => b.v - a.v); const ok = yield* opts[0].f(); miss = ok ? 0 : miss + 1; if (!ok) yield* this.wait(0.05);
    }
  }
}
export const aiFactory = (robot, match, phase) => new AIController(robot, match, phase);
