import { initPhysics, DT } from '../src/core/sim.js';
import { Match } from '../src/core/match.js';
import { PRESETS, presetById } from '../src/core/spec.js';
import { aiFactory } from '../src/core/ai.js';
await initPhysics();
const play = m => { m.start(); let n = 0; while (m.phase !== 'ended' && n++ < 260 / DT) m.step(); return m.result; };
for (const p of PRESETS) {
  const t = performance.now(), m = new Match({ type: 'coding', robots: [{ slot: 'R1', spec: p, auton: aiFactory }], autoLoad: { red: true }, instant: true }), r = play(m);
  console.log(' solo', p.id.padEnd(8), String(r.solo.total).padStart(4), 'đ', (performance.now() - t).toFixed(0) + 'ms', r.solo.lines.map(l => `${l.ref || 'floor'}:${l.pts}`).join(' '), r.fouls.length ? 'fouls ' + r.fouls.map(f => f.rule) : '', m.log.filter(l => l.kind === 'error').map(l => l.text).join());
}
const ids = [['dr4b', 'clawbot', 'cascade', 'xdrive'], ['flex', 'sixbar', 'dr4b', 'cascade']];
for (const q of ids) {
  const m = new Match({ type: 'alliance', robots: ['R1', 'R2', 'B1', 'B2'].map((s, i) => ({ slot: s, spec: { ...presetById(q[i]), team: `10${i}A` }, auton: aiFactory, driver: aiFactory })), autoLoad: { red: true, blue: true }, instant: true, autoResume: 0.5 }), r = play(m);
  console.log(' alliance', q.join('+'), 'đỏ', r.red.total, 'xanh', r.blue.total, JSON.stringify(r.rp), 'parked', r.red.stats.parked, r.blue.stats.parked); console.log('   ', r.red.lines.map(l => `${l.label}=${l.pts}`).join('; ')); console.log('   ', r.blue.lines.map(l => `${l.label}=${l.pts}`).join('; '));
  console.log('   fouls', r.fouls.map(f => `${f.slot}:${f.rule}:${f.card}`).join(' '), m.log.filter(l => l.kind === 'error').map(l => l.text).join());
}
