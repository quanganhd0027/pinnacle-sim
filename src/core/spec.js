// Cấu hình robot: thông số suy ra, động học cơ cấu nâng, robot mẫu, kiểm định theo mục 2.2.
import { clamp, DEG } from './constants.js';

export const LIFTS = {
  fourbar:  { name: '4-bar', arc: true,  L: 14, ph: 12, mass: 2.2 },
  chainbar: { name: 'Chain bar', arc: true, L: 14, ph: 13, mass: 1.9 },
  sixbar:   { name: '6-bar', arc: true,  L: 18, ph: 13, mass: 3.0 },
  dr4b:     { name: 'DR4B (4-bar đảo kép)', arc: false, mass: 4.2 },
  cascade:  { name: 'Cascade (nâng tầng)', arc: false, mass: 3.6 },
};
export const DRIVES = {
  tank:    { name: 'Tank (bánh bám)', mu: 1.05, lat: 0.95, eff: 0.85, strafe: 0 },
  omni:    { name: 'Tank bánh omni',  mu: 0.92, lat: 0.35, eff: 0.85, strafe: 0 },
  mecanum: { name: 'Mecanum', mu: 0.75, lat: 0.7, eff: 0.75, strafe: 0.8 },
  xdrive:  { name: 'X-drive', mu: 0.8, lat: 0.8, eff: 0.8, strafe: 1 },
};
export const PARTS = {
  channel:  { name: 'C-channel nhôm', size: [1, 1, 10], color: '#c9ccd1', lb: 0.022 },
  plate:    { name: 'Tấm nhựa cắt phẳng', size: [4, 0.125, 8], color: '#d22630', lb: 0.04, plastic: 'flat' },
  print3d:  { name: 'Chi tiết in 3D', size: [3, 2, 3], color: '#1688c4', lb: 0.035, plastic: '3d' },
  standoff: { name: 'Trụ standoff', size: [0.35, 4, 0.35], color: '#9aa0a8', lb: 0.05 },
  wheel:    { name: 'Bánh xe trang trí/dẫn hướng', size: [1, 2.75, 2.75], color: '#3a3d42', lb: 0.02 },
  tank:     { name: 'Bình khí nén', size: [1.6, 1.6, 6], color: '#dfe3e8', lb: 0.03 },
};

const base = {
  chassis: { w: 14, l: 11, h: 4 },
  drive: { type: 'omni', wheel: 3.25, motors: 4, watt: 11, cart: 200, ratio: 1 },
  lift: { type: 'fourbar', hmin: 2.2, hmax: 23, motors: 2, watt: 11, cart: 100, deg: 1200, stages: 3 },
  claw: { drive: 'motor', watt: 5.5, reach: 4.2, wrist: true, wristWatt: 5.5 },
  roller: { on: true, watt: 5.5 },
  sensors: { inertial: true, gps: true, distance: true, optical: true, vision: true },
  accent: '#d22630', parts: [], team: '2026A',
};
export const mk = (o = {}) => {
  const s = structuredClone(base);
  for (const k of Object.keys(o)) s[k] = (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) ? { ...s[k], ...o[k] } : o[k];
  return s;
};

export const PRESETS = [
  mk({ id: 'flex', name: 'Flex (kiểu Hero Bot)', desc: 'Dựng theo Hero Bot 2026-27 của VEX: tay chain bar, kẹp đỏ, arm_motor 0–2000°. Không có cổ xoay nên không dựng được pin nằm.',
    chassis: { l: 11.8 }, drive: { type: 'omni', wheel: 4, motors: 2, cart: 200, ratio: 1 }, lift: { type: 'chainbar', hmin: 2.2, hmax: 23, motors: 1, cart: 200, deg: 2000 },
    claw: { watt: 11, wrist: false, wristWatt: 0 }, roller: { on: false, watt: 0 }, sensors: { optical: false }, accent: '#d22630' }),
  mk({ id: 'clawbot', name: 'Clawbot 4-bar', desc: 'Cấu hình nhập môn: 4 motor, tay 4-bar, kẹp motor và cổ xoay. Hợp goal liên minh và goal trung lập.',
    drive: { type: 'tank', wheel: 4, cart: 200 }, accent: '#f2a900' }),
  mk({ id: 'dr4b', name: 'DR4B Stacker', desc: 'Nâng thẳng đứng bằng 4-bar đảo kép. Với tới chồng 5 cup trên goal trung tâm.',
    chassis: { w: 14.5, l: 11 }, drive: { type: 'omni', wheel: 3.25, motors: 4, cart: 600, ratio: 0.6 },
    lift: { type: 'dr4b', hmin: 2.2, hmax: 46, motors: 2, cart: 100, deg: 900 }, claw: { drive: 'pneumatic', watt: 0 }, accent: '#1688c4' }),
  mk({ id: 'cascade', name: 'Cascade Mecanum', desc: 'Nâng 3 tầng, đi ngang được nên căn goal nhanh.',
    chassis: { w: 14.5, l: 11 }, drive: { type: 'mecanum', wheel: 4, motors: 4, cart: 200, ratio: 1.5 },
    lift: { type: 'cascade', hmin: 2.2, hmax: 44, motors: 2, cart: 200, deg: 1500, stages: 3 }, claw: { drive: 'pneumatic', watt: 0 }, accent: '#00a878' }),
  mk({ id: 'sixbar', name: '6-bar Speed', desc: 'Khung 6 motor chạy nhanh, 6-bar tầm trung. Chuyên goal trung lập và roller.',
    chassis: { w: 13.5, l: 11 }, drive: { type: 'omni', wheel: 3.25, motors: 6, cart: 600, ratio: 0.75 },
    lift: { type: 'sixbar', hmin: 2.2, hmax: 29, motors: 1, cart: 100, deg: 700 }, claw: { drive: 'pneumatic', watt: 0 }, accent: '#7a4cc2' }),
  mk({ id: 'xdrive', name: 'X-Drive Roller', desc: 'Bánh omni đặt 45°, đi mọi hướng, chuyên xoay roller và giữ goal liên minh.',
    chassis: { w: 14, l: 11 }, drive: { type: 'xdrive', wheel: 3.25, motors: 4, cart: 200, ratio: 1.8 },
    lift: { type: 'chainbar', hmin: 2.2, hmax: 24, motors: 2, cart: 100, deg: 900 }, accent: '#e0569b' }),
];
export const presetById = id => structuredClone(PRESETS.find(p => p.id === id) || PRESETS[1]);

// t: 0..1 -> h: cao độ tâm kẹp; f: khoảng cách tới trước tính từ tâm khung
export function liftPose(spec, t) {
  const L = spec.lift, front = spec.chassis.l / 2, k = LIFTS[L.type];
  if (!k.arc) return { h: L.hmin + (L.hmax - L.hmin) * t, f: front + spec.claw.reach, a: 0 };
  const a0 = Math.asin(clamp((L.hmin - k.ph) / k.L, -0.99, 0.99)), a1 = Math.asin(clamp((L.hmax - k.ph) / k.L, -0.99, 0.99));
  const pf = front + spec.claw.reach - k.L * Math.cos(a0), a = a0 + (a1 - a0) * t;
  return { h: k.ph + k.L * Math.sin(a), f: pf + k.L * Math.cos(a), a, pf, ph: k.ph, L: k.L };
}
export function liftTFor(spec, h) { // nghịch đảo: cao độ -> t
  const L = spec.lift, k = LIFTS[L.type]; h = clamp(h, L.hmin, L.hmax);
  if (!k.arc) return (h - L.hmin) / (L.hmax - L.hmin);
  const s = v => Math.asin(clamp((v - k.ph) / k.L, -0.99, 0.99)), a0 = s(L.hmin), a1 = s(L.hmax);
  return clamp((s(h) - a0) / (a1 - a0), 0, 1);
}

export function derive(spec) {
  const d = spec.drive, D = DRIVES[d.type], l = spec.lift, K = LIFTS[l.type];
  const watts = d.motors * d.watt + l.motors * l.watt + (spec.claw.drive === 'motor' ? spec.claw.watt : 0) +
    (spec.claw.wrist ? spec.claw.wristWatt : 0) + (spec.roller.on ? spec.roller.watt : 0);
  const nMot = d.motors + l.motors + (spec.claw.drive === 'motor' ? 1 : 0) + (spec.claw.wrist ? 1 : 0) + (spec.roller.on ? 1 : 0);
  let mass = 7 + spec.chassis.w * spec.chassis.l * 0.013 + nMot * 0.36 + K.mass + (spec.claw.drive === 'pneumatic' ? 0.9 : 0);
  for (const p of spec.parts) mass += p.size[0] * p.size[1] * p.size[2] * (PARTS[p.kind]?.lb ?? 0.03);
  const vmax = d.cart * d.ratio / 60 * Math.PI * d.wheel;                     // in/s
  const torque = (d.watt / 11) * 2.1 * 100 / d.cart / d.ratio;                // N·m tại bánh, mỗi motor
  const force = d.motors * torque / (d.wheel / 2 * 0.0254) * D.eff;           // N
  const m = mass * 0.4536, trac = D.mu * 386;
  const accel = Math.min(trac, force / m * 39.37);
  const halfTrack = D.strafe ? (spec.chassis.w + spec.chassis.l) / 2 * 0.8 : spec.chassis.w / 2 - 0.5;
  // thời gian nâng hết tầm: giới hạn bởi tốc độ motor và công suất (hiệu suất 55%)
  const tSpeed = l.deg / (l.cart * 6), travel = (l.hmax - l.hmin) * 0.0254;
  const tPower = (K.mass + 1) * 0.4536 * 9.81 * travel / (Math.max(1, l.motors * l.watt) * 0.55);
  const liftTime = Math.max(tSpeed, tPower);
  const rows = []; let maxF = 0;
  for (let i = 0; i <= 20; i++) { const p = liftPose(spec, i / 20); maxF = Math.max(maxF, p.f); if (p.f - spec.chassis.l / 2 >= 3.2) rows.push(p.h); }
  const tip = 1.9, rb = spec.roller.on ? 0.9 : 0;
  let x0 = -spec.chassis.w / 2, x1 = -x0, zb = -spec.chassis.l / 2 - rb, zf = spec.chassis.l / 2, top = towerHeight(spec);
  for (const p of spec.parts) {
    const e = partExtent(p);
    x0 = Math.min(x0, p.pos[0] - e[0]); x1 = Math.max(x1, p.pos[0] + e[0]);
    zb = Math.min(zb, -p.pos[2] - e[2]); zf = Math.max(zf, -p.pos[2] + e[2]); top = Math.max(top, p.pos[1] + e[1]);
  }
  const startL = Math.max(zf, liftPose(spec, 0).f + tip) - zb, runL = Math.max(zf, maxF + tip) - zb;
  return { watts, nMot, mass, vmax, accel, force, halfTrack, liftTime, usefulMin: Math.min(...rows), usefulMax: rows.length ? Math.max(...rows) : 0,
    startL, runL, zc: -(Math.max(zf, liftPose(spec, 0).f + tip) + zb) / 2, width: x1 - x0, height: top, flat: spec.parts.filter(p => PARTS[p.kind]?.plastic).length };
}
export function partExtent(p) {
  // nửa kích thước hộp bao sau khi xoay (Euler XYZ, độ)
  const [a, b, c] = (p.rot || [0, 0, 0]).map(v => v * DEG), s = p.size.map(v => v / 2);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  const R = [[cb * cc, -cb * sc, sb], [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb], [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb]];
  return R.map(r => Math.abs(r[0]) * s[0] + Math.abs(r[1]) * s[1] + Math.abs(r[2]) * s[2]);
}
export function towerHeight(spec) {
  const l = spec.lift, k = LIFTS[l.type];
  if (k.arc) return k.ph + 1.5;
  if (l.type === 'dr4b') return Math.max(12, (l.hmax - l.hmin) / 4 + 6);
  return (l.hmax - l.hmin) / (l.stages || 3) + 3.2;
}

// Kiểm định theo mục 2.2
export function inspect(spec) {
  const d = derive(spec), out = [];
  const chk = (rule, ok, text, warn) => out.push({ rule, ok, text, warn: !!warn });
  const f = v => v.toFixed(1);
  chk('2.2.1', d.width <= 18.001 && d.startL <= 18.001 && d.height <= 18.001, `Kích thước xuất phát ${f(d.width)} × ${f(d.startL)} × ${f(d.height)}" (giới hạn 18 × 18 × 18")`);
  chk('2.2.1', d.width <= 24 && d.runL <= 24.001, `Kích thước lớn nhất khi chạy ${f(d.width)} × ${f(d.runL)}" (giới hạn 24 × 24")`);
  chk('2.2.4', d.watts <= 99, `Tổng công suất motor ${d.watts} W (giới hạn 99 W)`);
  chk('2.2.4', d.flat <= 12, `${d.flat}/12 chi tiết nhựa tự làm`);
  for (const p of spec.parts) {
    const s = [...p.size].sort((a, b) => a - b), kind = PARTS[p.kind]?.plastic;
    if (kind === 'flat') chk('2.2.4', s[0] <= 0.1251 && s[1] <= 4.001 && s[2] <= 12.001, `Tấm nhựa ${s.map(v => +v.toFixed(3)).join(' × ')}" (tối đa 0.125 × 4 × 12")`);
    if (kind === '3d') chk('2.2.4', s[0] <= 2.001 && s[1] <= 3.001 && s[2] <= 5.001, `Chi tiết in 3D ${s.map(v => +v.toFixed(2)).join(' × ')}" (tối đa 2 × 3 × 5")`);
  }
  chk('2.2.3', /^\d{1,5}[A-Z]?$/.test(spec.team || ''), `Biển số đội "${spec.team || ''}" trên hai mặt`);
  chk('Gợi ý', d.usefulMax >= 9, `Tầm đặt hữu dụng ${f(d.usefulMin)}–${f(d.usefulMax)}"`, true);
  return { ok: out.every(o => o.ok || o.warn), items: out, d };
}
