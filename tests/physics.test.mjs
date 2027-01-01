import { Sim, initPhysics, DT } from '../src/core/sim.js';
import { presetById } from '../src/core/spec.js';
import { pinnacle } from '../src/core/layout.js';
import { scoreSolo } from '../src/core/scoring.js';
import assert from 'node:assert';
await initPhysics();
const sim = new Sim(); const ev = []; sim.on(e => ev.push(e));
const run = (s, until) => { for (let i = 0; i < s / DT; i++) { sim.step(); if (until?.()) return true; } return false; };
const p0 = [...sim.asms.values()].map(a => ({ a, ...sim.itemPos(a, 0) }));
run(2);
const drift = Math.max(...p0.map(o => { const p = sim.itemPos(o.a, 0); return Math.hypot(p.x - o.x, p.z - o.z); }));
console.log('  vật đứng yên sau 2 s, lệch lớn nhất', drift.toFixed(3)); assert(drift < 0.5);
const el = pinnacle('red');
const r = sim.addRobot({ spec: presetById('dr4b'), color: 'red', slot: 'R1', x: -70.2 + 3.8 + 5.5 + 0.9, z: -35.1, heading: Math.PI / 2, preload: el });
run(0.05); assert.equal(sim.parkedAt(r), 'LR1'); r.enabled = true;
// đo tốc độ
let t0 = sim.time; r.turnBy(-Math.PI / 4); assert(run(2, () => !r.auto)); console.log('  quay 45°:', (sim.time - t0).toFixed(2), 's, hướng', (r.heading * 57.3).toFixed(1)); assert(Math.abs(r.heading * 57.3 - 45) < 1.5);
r.turnBy(Math.PI / 4); run(2, () => !r.auto); t0 = sim.time; const x0 = r.x; r.driveFor(12, 100); assert(run(3, () => !r.auto)); console.log('  chạy 12":', (sim.time - t0).toFixed(2), 's, được', (r.x - x0).toFixed(2)); assert(Math.abs(r.x - x0 - 12) < 0.4);
// đặt pinnacle lên goal đỏ 1
r.arm.to(r.spec.lift.deg * 0.25); run(1.5); r.goTo(-46.8, -23.4, { off: r.gf, pct: 60 }); console.log('  tới goal:', run(4, () => !r.auto), 'lệch', Math.hypot(r.gx + 46.8, r.gz + 23.4).toFixed(2));
assert(sim.nestTarget(r)?.goal?.id === 'R1' || r.h > 10);
r.arm.to(0); run(1.5); console.log('  cao độ khi hạ chạm pin:', r.h.toFixed(2)); assert(Math.abs(r.h - 6.5) < 0.2);
r.claw.to(0); run(0.5); assert(!r.held); assert(ev.some(e => e.type === 'score')); const s = scoreSolo(sim.scoringState()); console.log('  điểm', s.total, s.lines.map(l => l.label)); assert.equal(s.total, 7);
// nhặt pin đang nằm rồi dựng lên
r.driveFor(-8, 60); run(2, () => !r.auto); const low = () => r.arm.to(0);
low(); const tgt = [...sim.asms.values()].find(a => a.state === 'free' && a.items.length === 1 && a.items[0].el.kind === 'pin' && Math.hypot(sim.itemPos(a, 0).x + 26.3, sim.itemPos(a, 0).z + 26.3) < 2); const tp = sim.itemPos(tgt, 0);
run(1); r.goTo(-60, -40, { rev: true }); run(3, () => !r.auto); r.goTo(tp.x, tp.z, { off: r.gf, pct: 60 }); run(4, () => !r.auto); r.claw.to(467); run(0.4); console.log('  nhặt pin nằm:', !!r.held, 'nghiêng', (r.tilt * 57.3).toFixed(0)); assert(r.held);
r.arm.to(300); run(0.5); r.wrist.to(r.wrist.pos - r.tilt * 57.2958); run(0.8); console.log('  sau khi xoay cổ:', (r.tilt * 57.3).toFixed(0)); assert(Math.abs(r.tilt) < 0.1);
// va goal không xuyên
const t1 = performance.now(); run(5); console.log('  tốc độ mô phỏng', (5000 / (performance.now() - t1)).toFixed(0) + 'x thời gian thực');
