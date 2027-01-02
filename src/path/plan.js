// Vẽ đường đi: từ các điểm người dùng chấm, tính từng lệnh quay, chạy, nâng, kẹp.
// Trục: x, y theo inch như cảm biến GPS (gốc ở tâm sân, y = -z); hướng 0 độ là +y, tăng theo chiều kim đồng hồ.
import { GOALS, LOADERS, ROLLERS, HALF, TILE, STEP, LOADER_D, LOADER_W, GOAL_BASE, ZONE_X, DEG, clamp } from '../core/constants.js';
import { liftPose, liftTFor, derive, DRIVES } from '../core/spec.js';
import { loaderSlot, initialObjects } from '../core/layout.js';
import { rectHitsBox, CLAW_CLOSED } from '../core/robot.js';
import { planPath, CLEAR } from '../core/ai.js';

export const CUPS = initialObjects().filter(o => o.items.length === 1 && o.items[0].el.kind === 'cup' && Math.abs(o.x) < HALF - 10).map(o => ({ x: o.x, z: o.z }));
// vật nằm trên sân lúc đầu: pin nằm = 3 điểm dọc thân, cup đứng = 1 điểm
const LOOSE = initialObjects().filter(o => o.x !== undefined && !o.goal).map(o => ({ x: o.x, z: o.z, n: o.items.length, pts: (o.lie ? [-3, 0, 3] : [0]).map(k => [o.x + (o.lie?.[0] || 0) * k, o.z + (o.lie?.[1] || 0) * k]) }));
const r1 = v => Math.round(v * 10) / 10, norm = d => ((d % 360) + 360) % 360, wrapD = d => { d = norm(d); return d > 180 ? d - 360 : d; };
const SLOW = 30, IN = 5, OUT = 6.5; // % tốc độ khi căn vào goal; đoạn cuối chạy chậm; đoạn lùi ra (inch)
const find = (L, id) => L.find(o => o.id === id);

// Chỗ bấm trên sân thành một bước: goal, loader, roller, cup đứng riêng, hoặc điểm đi tới
export function pick(x, z, color = 'red') {
  const near = (L, r) => L.map(o => [Math.hypot(o.x - x, o.z - z), o]).filter(a => a[0] < r).sort((a, b) => a[0] - b[0])[0]?.[1];
  const g = near(GOALS, 6); if (g) return { t: 'goal', id: g.id };
  const l = near(LOADERS.map(o => ({ ...o, x: o.x + o.dir * 3 })), 7); if (l) return l.color === color ? { t: 'loader', id: l.id } : { err: 'Loader này của đội xanh, robot đội đỏ không lấy được' };
  const ro = ROLLERS.find(o => Math.abs(o.z - z) < 5 && Math.abs(o.x - x) < 14); if (ro) return { t: 'roller', id: ro.id, side: x < ro.x ? -1 : 1 };
  const c = near(CUPS, 3.5); if (c) return { t: 'grab', x: c.x, z: c.z };
  const m = HALF - 7, q = v => Math.round(clamp(v, -m, m) * 2) / 2; return { t: 'go', x: q(x), z: q(z) };
}
export const title = p => ({ go: () => 'Đi tới điểm', goal: () => `Xếp lên ${find(GOALS, p.id).name.replace('Goal', 'goal')}`, loader: () => `Lấy vật ở ${find(LOADERS, p.id).name.replace('Loader', 'loader')}`, roller: () => `Xoay ${find(ROLLERS, p.id).name.replace('Roller', 'roller')}`, grab: () => 'Gắp cup trên sân' })[p.t]();
export const where = p => (p.t === 'go' || p.t === 'grab' ? p : p.t === 'goal' ? find(GOALS, p.id) : p.t === 'loader' ? loaderSlot(find(LOADERS, p.id)) : (o => ({ x: o.x + (o.zone.startsWith('neutral') ? 11.5 * (p.side || 1) : 0), z: Math.sign(o.z) * (HALF - 3) }))(find(ROLLERS, p.id)));
export const valid = p => !!p && (['go', 'grab'].includes(p.t) ? Number.isFinite(p.x) && Number.isFinite(p.z) : !!({ goal: GOALS, loader: LOADERS.filter(l => l.color === 'red'), roller: ROLLERS })[p.t]?.some(o => o.id === p.id));

const BOXES = [...GOALS.map(g => ({ n: g.name.replace('Goal', 'goal'), b: [g.x - GOAL_BASE / 2, g.x + GOAL_BASE / 2, g.z - GOAL_BASE / 2, g.z + GOAL_BASE / 2] })), ...LOADERS.map(l => { const a = l.x, b = l.x + l.dir * LOADER_D; return { n: l.name.replace('Loader', 'loader'), b: [Math.min(a, b), Math.max(a, b), l.z - LOADER_W / 2, l.z + LOADER_W / 2] }; })];
const body = (spec, x, z, h, m = 0) => { const s = Math.sin(h * DEG), c = Math.cos(h * DEG); return { x, z, hw: spec.chassis.w / 2 - 0.15 + m, hl: spec.chassis.l / 2 - 0.15 + m, fx: s, fz: -c, rx: c, rz: s }; };
function hit(spec, x, z, h, m) { // vật cản mà thân robot chạm phải
  const r = body(spec, x, z, h, m), ex = Math.abs(r.rx) * r.hw + Math.abs(r.fx) * r.hl, ez = Math.abs(r.rz) * r.hw + Math.abs(r.fz) * r.hl;
  if (Math.abs(x) + ex > HALF + 0.05 || Math.abs(z) + ez > HALF + 0.05) return 'thành sân'; const R = Math.hypot(r.hw, r.hl); return BOXES.find(({ b }) => b[0] - x < R && x - b[1] < R && b[2] - z < R && z - b[3] < R && rectHitsBox(r, ...b))?.n || null;
}

// khoảng đứng trước loader: xa nhất có thể mà vẫn đủ chỗ quay
const gapAt = (spec, l, f) => { for (const m of [0.5, 0.3, 0.1]) for (let g = 9; g >= 3; g -= 0.5) if (spin(spec, loaderSlot(l).x + l.dir * (f + g), l.z, m)) return g; return 6; };
const spin = (spec, x, z, gap = 0.1) => { const R = Math.hypot(spec.chassis.w, spec.chassis.l) / 2 + gap, m = HALF - R; return Math.abs(x) <= m && Math.abs(z) <= m && BOXES.every(({ b }) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - z, 0, z - b[3])) >= R); }; // đủ chỗ xoay trọn vòng
// dời điểm chấm sát thành, goal hay loader ra chỗ gần nhất mà robot đứng và quay lọt
export function fit(spec, p) {
  if (p.t !== 'go' || spin(spec, p.x, p.z)) return p; for (let r = 1; r <= 10; r += 0.5) for (let k = 0; k < 32; k++) { const x = Math.round((p.x + r * Math.cos(k * Math.PI / 16)) * 2) / 2, z = Math.round((p.z + r * Math.sin(k * Math.PI / 16)) * 2) / 2; if (spin(spec, x, z)) return { ...p, x, z }; } return p;
}
// start: { x, z, heading (radian) }; opt: { v, tv: % tốc độ chạy và quay, alliance }
export function plan(spec, start, pts, opt = {}) {
  const mem = new Map(), once = (k, f) => { if (!mem.has(k)) mem.set(k, f()); return mem.get(k); }, V = clamp(opt.v ?? 60, 10, 100), TV = clamp(opt.tv ?? 50, 10, 100), d = derive(spec), L = spec.lift, F = h => once('f' + h, () => liftPose(spec, liftTFor(spec, h)).f), acc = Math.min(d.accel, DRIVES[spec.drive.type].mu * 386) * 0.55;
  const trap = (s, v, a) => (s < v * v / a ? 2 * Math.sqrt(s / a) : s / v + v / a), armDeg = h => once('a' + h, () => r1(L.deg * liftTFor(spec, h)));
  let x = start.x, z = start.z, h = r1(norm(start.heading / DEG)), t = 0, arm = armDeg(3.6), armT = 0, vel = V, held = { kind: 'cup', top: 'pin', n: 2 }, cur, dist = 0;
  const goals = Object.fromEntries(GOALS.map(g => [g.id, { n: 1, top: 'pin' }])), faces = Object.fromEntries(ROLLERS.map(o => [o.id, 0])), steps = []; let loose = LOOSE.map(o => ({ ...o, pts: o.pts.map(p => [...p]) })), timeout = 2;
  const clawT = CLAW_CLOSED / (spec.claw.drive === 'pneumatic' ? 4200 : 1200 * (spec.claw.watt / 11 * 0.5 + 0.5)) + 0.07;
  const head = [{ k: 'heading', h }, { k: 'timeout', s: 2 }, { k: 'vel', v: V }, { k: 'tvel', v: TV }, { k: 'mvel', m: 'arm', v: 100 }, { k: 'mvel', m: 'claw', v: 100 }];
  const op = o => cur.ops.push(o), warn = s => { if (!cur.warn.includes(s)) cur.warn.push(s); }, bump = (n, l) => { if (l) l.bad = true; cur.bad = true; cur.hit ??= n; };
  const zone = () => { if (opt.alliance && x + Math.max(spec.chassis.w, spec.chassis.l) / 2 > ZONE_X) warn('Vào phần sân đối thủ: phạm lỗi 5.3.1 trong 20 giây tự động.'); };
  const tight = (o, e) => o.pts.some(([a, b]) => Math.abs(a) > HALF - 1.3 || Math.abs(b) > HALF - 1.3 || BOXES.some(g => a > g.b[0] - e && a < g.b[1] + e && b > g.b[2] - e && b < g.b[3] + e)), jam = () => { cur.jam = true; warn('Pin hoặc cup nằm trên sân sẽ bị đẩy theo và có thể làm robot kẹt. Hãy chạy thử, hoặc thêm một điểm để đi vòng.'); };
  const push = (k, c, s) => { // thân robot đẩy vật trên sân đi theo; báo nếu vật bị ép vào goal, loader hoặc thành sân
    const q = Math.sign(s), S = Math.abs(s), hw = spec.chassis.w / 2, lead = spec.chassis.l / 2 + (q < 0 && spec.roller.on ? 0.9 : 0), dx = k * q, dz = c * q;
    for (const o of loose) { let m = 0; for (const [a, b] of o.pts) { const al = (a - x) * dx + (b - z) * dz, lat = Math.abs(-(a - x) * dz + (b - z) * dx); if (al > 0 && lat < hw + (o.wild ? 4 : 0.7) && al - 1.5 < lead + S) m = Math.max(m, lead + S + 1.5 - al); }
      if (m > 0.3) { const P = o.pts.map(p => [...p]); let side = false; if (o.moved) for (let i = 0; i < m; i += 2) if (tight({ pts: P.map(p => [p[0] + dx * i, p[1] + dz * i]) }, 1.3)) side = true; for (const p of o.pts) { p[0] += dx * m; p[1] += dz * m; } const e = o.wild ? 7 : o.moved && o.by !== cur ? 3.5 : 1.3; o.moved = true; o.by = cur; cur.shove = (cur.shove || 0) + m; if (side || tight(o, e)) jam(); } } // vật từng bị đẩy thì hướng nằm không còn chắc, nên chừa rộng hơn
  };
  const turn = to => {
    to = r1(norm(to)); const a = wrapD(to - h); if (Math.abs(a) < 0.3 && !steps.length) return; for (let i = 1, n = Math.ceil(Math.abs(a) / 6); i <= n; i++) { const o = hit(spec, x, z, h + a * i / n); if (o) { bump(o); break; } if (hit(spec, x, z, h + a * i / n, 0.85)) cur.graze = true; }
    const w = d.vmax / d.halfTrack, dt = trap(Math.abs(a) * DEG, w * TV / 100, acc / d.halfTrack * 1.1) + 0.03; op({ k: 'turn', h: to, dt }); t += dt; h = to;
    if (Math.abs(a) > 15) { const R = Math.hypot(spec.chassis.w, spec.chassis.l) / 2 + 1; for (const o of loose) if (o.pts.some(([q, r]) => Math.hypot(q - x, r - z) < R)) { if (o.moved && tight(o, 3)) jam(); o.wild = o.moved = true; cur.shove = (cur.shove || 0) + 8; } } // góc thân robot quét trúng: vật văng đi, vị trí không còn chắc chắn
  };
  const drive = s => {
    s = r1(s); if (Math.abs(s) < 0.2) return; const a = [x, z], k = Math.sin(h * DEG), c = -Math.cos(h * DEG), l = { a, b: [x + k * s, z + c * s], rev: s < 0 };
    for (let i = 1, n = Math.ceil(Math.abs(s) / 1.5); i <= n; i++) { const o = hit(spec, x + k * s * i / n, z + c * s * i / n, h); if (o) { bump(o, l); break; } }
    const dt = trap(Math.abs(s), d.vmax * vel / 100, acc * 0.9) - 0.04; op({ k: 'drive', d: s, dt }); cur.legs.push(l); push(k, c, s); timeout = Math.max(timeout, Math.ceil(dt * 1.6 + 0.5)); [x, z] = l.b; dist += Math.abs(s); t += dt; zone();
  };
  const back = s => { const k = Math.sin(h * DEG), c = -Math.cos(h * DEG); const free = s => !Array.from({ length: 8 }, (_, i) => s * (i + 1) / 8).some(q => hit(spec, x - k * q, z - c * q, h)), L = Array.from({ length: 19 }, (_, i) => 3 + i / 2).filter(free).sort((a, b) => Math.abs(a - s) - Math.abs(b - s)); const at = m => L.find(q => spin(spec, x - k * q, z - c * q, m)); drive(-(at(0.5) ?? at(0.3) ?? at(0.1) ?? L[0] ?? s)); }; // lùi ra tới chỗ đủ rộng để quay
  const speed = v => { if (v !== vel) { vel = v; op({ k: 'vel', v }); } };
  const lift = (H, wait = true) => { const g = armDeg(clamp(H, L.hmin, L.hmax)); if (Math.abs(g - arm) > 0.5) { armT = t + Math.abs(g - arm) / L.deg * d.liftTime + 0.1; arm = g; op({ k: 'motor', m: 'arm', to: g, wait }); } else if (wait && armT > t) op({ k: 'motor', m: 'arm', to: g, wait }); if (wait) t = Math.max(t, armT); };
  const claw = close => { op({ k: 'motor', m: 'claw', to: close ? CLAW_CLOSED : 0, wait: true }); t += clawT; }, pause = s => { op({ k: 'wait', s }); t += s; };
  const leave = to => { // đang đỗ sát loader: tiến ra đủ chỗ rồi mới quay
    if (Math.abs(wrapD(to - h)) < 0.3) return; let s = 0; const a = wrapD(to - h), k = Math.sin(h * DEG), c = -Math.cos(h * DEG), blocked = q => { for (let i = 0, n = Math.ceil(Math.abs(a) / 6); i <= n; i++) if (hit(spec, x + k * q, z + c * q, h + a * i / n)) return true; return false; };
    while (s < 12 && blocked(s)) s += 0.5; if (s > 0 && s < 12) drive(s + 1);
  };
  const aim = (tx, tz) => norm(Math.atan2(tx - x, -(tz - z)) / DEG);
  const go = (tx, tz, rev = false) => { if (Math.hypot(tx - x, tz - z) < 0.4) return; const f = rev ? 180 : 0; if (!steps.length) leave(aim(tx, tz) + f); turn(aim(tx, tz) + f); drive(Math.hypot(tx - x, tz - z) * (rev ? -1 : 1)); };
  const toward = (tx, tz, off, H) => { // quay mặt về mục tiêu, chạy tới khi kẹp còn cách IN inch, chờ tay lên đủ cao rồi chạy chậm vào
    if (!steps.length) leave(aim(tx, tz)); if (Math.hypot(tx - x, tz - z) < 4) { warn('Robot đang đứng ngay trên mục tiêu. Thêm một điểm ở xa hơn trước bước này.'); return false; }
    const far = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(k => F(3.6 + (H - 3.6) * k))), gap = Math.max(IN, far - off + 3.8); // tay quay vươn xa nhất ở giữa hành trình: dừng đủ xa để không quét đổ chồng
    const s = Math.hypot(tx - x, tz - z) - off; if (s < gap) lift(H); turn(aim(tx, tz)); if (s >= gap) drive(s - gap); lift(H); speed(Math.min(V, SLOW)); drive(Math.hypot(tx - x, tz - z) - off); return true;
  };
  for (const p of pts) {
    cur = { p, ops: [], legs: [], warn: [], bad: false, from: { x, z, h }, t0: t };
    if (p.t === 'go') { go(p.x, p.z, !!p.rev); if (p.lift) lift(+p.lift); if (p.claw) { claw(p.claw === 'close'); if (p.claw === 'open') held = null; } if (p.wait > 0) pause(+p.wait); }
    else if (p.t === 'goal') {
      const g = find(GOALS, p.id), s = goals[p.id], seat = g.h + s.n * STEP, hi = Math.min(L.hmax, seat + CLEAR), lo = Math.min(hi, seat + 0.6);
      if (!held) warn('Kẹp đang trống ở bước này. Hãy lấy vật ở loader trước.'); else if (held.kind === s.top) warn(`Trên cùng goal đang là ${s.top}, không chồng thêm ${held.kind} được.`);
      if (seat + CLEAR - 0.1 > Math.min(L.hmax, d.usefulMax)) warn(`Chồng đã cao ${seat.toFixed(0)} inch, vượt tầm đặt của robot này.`); if (opt.alliance && g.color === 'blue') warn('Goal của đối thủ: chạm vào là thẻ đỏ (5.3.5).');
      lift(hi, false); const fa = F(Math.min(L.hmax, seat + STEP)), fb = F(lo), off = Math.min(fa, fb) - spec.chassis.l / 2 > 4.5 ? Math.max((fa + fb) / 2 - 0.3, fb - 1) : fb + 0.35; // tay quay: tầm với đổi theo độ cao, đứng giữa tầm lúc chạm đầu chồng và tầm lúc thả; lệnh chạy luôn dừng hơi thiếu nên cộng thêm một chút
      if (toward(g.x, g.z, off, hi)) { lift(lo); claw(false); pause(0.2); if (F(hi) - F(lo) < 0.3) lift(hi); back(OUT); speed(V); }
      if (held) { s.n += held.n; s.top = held.top; } held = null;
    } else if (p.t === 'loader') {
      const l = find(LOADERS, p.id), s = loaderSlot(l), f = F(3.7); if (held) warn('Kẹp đang giữ vật ở bước này. Hãy xếp lên goal trước.');
      go(s.x + l.dir * (f + gapAt(spec, l, f)), s.z, !!p.rev); op({ k: 'motor', m: 'claw', to: 0, wait: false }); lift(3.7, false); turn(l.dir > 0 ? 270 : 90); lift(3.7); speed(Math.min(V, 40)); drive(Math.abs(s.x - x) - f); claw(true); pause(0.1); lift(5.5); back(7.5); speed(V); held = { kind: 'cup', top: 'pin', n: 2 };
    } else if (p.t === 'grab') {
      const o = loose.find(o => Math.hypot(o.x - p.x, o.z - p.z) < 1); if (!o) warn('Cup ở đây đã được gắp rồi.'); else if (o.moved) warn('Một bước trước đã đẩy cup này khỏi chỗ cũ.'); loose = loose.filter(q => q !== o);
      if (held) warn('Kẹp đang giữ vật ở bước này. Hãy xếp lên goal trước.'); op({ k: 'motor', m: 'claw', to: 0, wait: false }); lift(3.4, false);
      if (toward(p.x, p.z, F(3.4), 3.4)) { claw(true); pause(0.1); lift(5.5); speed(V); } held = { kind: 'cup', top: 'cup', n: 1 };
    } else if (p.t === 'roller') {
      const o = find(ROLLERS, p.id), w = where(p), sz = Math.sign(o.z), b = spec.chassis.l / 2 + 0.9, j = o.faces.indexOf('red'), k = (j - faces[p.id] + 3) % 3;
      if (!spec.roller.on) warn('Robot này không có cơ cấu xoay roller.'); else if (!k) warn('Roller này đã ở màu đỏ rồi.');
      const reach = dx => { go(w.x + dx, sz * (HALF - b - 9), !!p.rev); turn(sz < 0 ? 180 : 0); speed(Math.min(V, 40)); drive(-(HALF - b - 0.5 - Math.abs(z))); };
      const S = [x, z, h, t, vel, dist, timeout], N = loose.map(o => ({ ...o, pts: o.pts.map(q => [...q]) })), base = { ops: cur.ops, warn: cur.warn }, back = () => { [x, z, h, t, vel, dist, timeout] = S; loose = N.map(o => ({ ...o, pts: o.pts.map(q => [...q]) })); Object.assign(cur, { ops: [...base.ops], warn: [...base.warn], legs: [], bad: false, jam: false, hit: undefined }); };
      const D = o.zone.startsWith('neutral') ? [0, 0.5, -0.5].map(v => v * (p.side || 1)) : [0, 4, -4, 8, -8], good = D.find(dx => { back(); reach(dx); return !cur.bad && !cur.jam; }); if (good === undefined) { back(); reach(0); } // roller dài 25 inch: dịch sang bên để né vật nằm trên sân
      if (spec.roller.on && k) { op({ k: 'spin', m: 'roller', deg: k === 2 ? 480 : -480 }); t += 1.3; faces[p.id] = j; } drive(7); speed(V);
    }
    if (cur.hit) warn(`Robot sẽ đụng ${cur.hit}.`); cur.t = t - cur.t0; cur.to = { x, z, h }; steps.push(cur);
  }
  head[1].s = timeout; return { start, head, steps, time: t, dist };
}

// bỏ bớt điểm thừa: nối thẳng tới điểm xa nhất còn đi lọt
function short(spec, a, pts, avoid = []) {
  const wide = { chassis: { ...spec.chassis, w: spec.chassis.w + 1.6 } }, ok = (a, b) => { const s = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.atan2(b[0] - a[0], -(b[1] - a[1])) / DEG, n = Math.ceil(s / 1.5); for (let i = 1; i <= n; i++) if (hit(wide, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, h)) return false;
    const ux = (b[0] - a[0]) / (s || 1), uz = (b[1] - a[1]) / (s || 1); return !avoid.some(([x, z]) => { const al = (x - a[0]) * ux + (z - a[1]) * uz; return al > 0 && al < s + 7 && Math.abs((z - a[1]) * ux - (x - a[0]) * uz) < spec.chassis.w / 2 + 0.8; }); };
  const out = []; for (let i = 0; i < pts.length;) { let j = pts.length - 1; while (j > i && !ok(a, pts[j])) j--; a = pts[j]; out.push(a); i = j + 1; } return out;
}
// Thêm điểm vòng tránh trước bước i. Trả về danh sách điểm mới, hoặc null nếu không tìm được
export function detour(spec, start, pts, i, opt) {
  const s = plan(spec, start, pts, opt).steps[i], p = pts[i]; if (!s) return null; const me = { spec, x: s.from.x, z: s.from.z }, S = { robots: [], asms: new Map(LOOSE.map((o, k) => [k, { state: 'free', items: { length: o.n }, body: { translation: () => o } }])), loaders: Object.fromEntries(LOADERS.map(l => [l.id, { asm: true }])) }, out = [], f = liftPose(spec, 0.3).f;
  const end = p.t === 'go' ? [[p.x, p.z]] : p.t === 'loader' ? [(o => [o.x + find(LOADERS, p.id).dir * (liftPose(spec, liftTFor(spec, 3.7)).f + gapAt(spec, find(LOADERS, p.id), liftPose(spec, liftTFor(spec, 3.7)).f)), o.z])(where(p))] : p.t === 'roller' ? [[where(p).x, Math.sign(where(p).z) * (HALF - spec.chassis.l / 2 - 9.9)]] : Array.from({ length: 16 }, (_, k) => { const w = where(p), a = k * Math.PI / 8, r = f + 9; return [w.x + Math.sin(a) * r, w.z + Math.cos(a) * r]; }).filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < HALF - 10 && GOALS.every(g => Math.hypot(g.x - x, g.z - z) > 12));
  const go = pts.slice(0, i), rest = pts.slice(i), near = end.sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z)), seen = new Set(); let clean = 0;
  for (const [e, [x, z]] of near.entries()) for (const avoid of [[], LOOSE.flatMap(o => o.pts)]) { if (clean >= 4 || (avoid.length && (clean || e > 5))) break; const r = planPath(S, me, x, z, 0, avoid); const all = r.pts, wide = all.filter(([a, b], j) => j === all.length - 1 || spin(spec, a, b)); for (const [v, rev] of [[short(spec, [me.x, me.z], wide, avoid)], [short(spec, [me.x, me.z], all, avoid)], [all], [short(spec, [me.x, me.z], wide, avoid), true], [short(spec, [me.x, me.z], all, avoid), true]]) { let q = v; if (p.t !== 'goal' && p.t !== 'grab') q = q.slice(0, -1); q = q.map(([a, b]) => ({ t: 'go', x: Math.round(a * 2) / 2, z: Math.round(b * 2) / 2 })).filter(a => Math.hypot(a.x - me.x, a.z - me.z) > 3); if (rev && q[0]) q[0].rev = true; const key = JSON.stringify(q); if (!q.length || seen.has(key)) continue; seen.add(key); const n = [...go, ...q, ...rest], k = plan(spec, start, [...go, ...q, pts[i]], opt), L = k.steps.slice(i, i + q.length + 1); if (!L.some(a => a.jam || a.bad)) clean++; if (!L.some(a => a.bad)) out.push({ n, c: L.reduce((a, b) => a + b.t + (b.shove || 0) * 0.06 + (b.graze ? 30 : 0) + (b.jam ? 100 : 0), 0) }); } }
  out.sort((a, b) => a.c - b.c); return out[0] && (s.bad || out[0].c < 100) ? out[0].n : null; // còn nguy cơ kẹt thì chỉ dùng khi đường cũ đụng hẳn vào goal
}
void TILE;
