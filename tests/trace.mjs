import { initPhysics, DT } from '../src/core/sim.js'; import { Match } from '../src/core/match.js'; import { presetById } from '../src/core/spec.js'; import { aiFactory } from '../src/core/ai.js';
await initPhysics(); const [, , id = 'dr4b', lim = '45'] = process.argv;
const m = new Match({ type: 'coding', robots: [{ slot: 'R1', spec: presetById(id), auton: aiFactory }], autoLoad: { red: true }, instant: true }); const r = m.players[0].robot; let st = '';
const d = s => s.items.map(i => i.el.kind[0] + ':' + (i.up ? i.el.b + '>' + i.el.a : i.el.a + '>' + i.el.b)).join(' ');
m.sim.on(e => { if (e.robot) console.log(m.elapsed.toFixed(2), e.type, e.from || '', e.goal?.id || '', e.count ?? '', e.nested ?? '', r.held ? '[' + d(r.held) + ']' : '', e.goal && m.sim.goals[e.goal.id] ? '=> ' + d(m.sim.goals[e.goal.id]) : ''); });
const [A, B] = (process.argv[4] || "0,0").split(",").map(Number); let k = 0;
m.start(); while (m.phase !== "ended") { m.step(); if (m.elapsed > A && m.elapsed < B && k++ % 30 === 0) console.log("   ", m.elapsed.toFixed(2), `x${r.x.toFixed(1)} z${r.z.toFixed(1)} hd${(r.heading*57.3).toFixed(0)} h${r.h.toFixed(1)} auto=${r.auto ? r.auto.k + " " + [r.auto.x?.toFixed(0), r.auto.z?.toFixed(0), r.auto.off?.toFixed?.(1), r.auto.rev].join(",") : "-"}`); const s = m.players[0].ctl?.status; if (s && s !== st) { st = s; if (m.elapsed < +lim) console.log(m.elapsed.toFixed(2), '--', s, `h=${r.h.toFixed(1)} pos ${r.x.toFixed(0)},${r.z.toFixed(0)}`); } }
console.log('TOTAL', m.result.solo.total, m.result.solo.lines.map(l => l.label + '=' + l.pts).join('; '));
