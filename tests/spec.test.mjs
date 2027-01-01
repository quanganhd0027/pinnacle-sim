import { PRESETS, inspect, liftPose, liftTFor } from '../src/core/spec.js';
import assert from 'node:assert';
for (const p of PRESETS) {
  const r = inspect(p), d = r.d;
  console.log(' ', p.id.padEnd(8), r.ok ? 'ĐẠT' : 'RỚT', `W=${d.watts} m=${d.mass.toFixed(1)}lb v=${d.vmax.toFixed(0)}in/s a=${d.accel.toFixed(0)} lift=${d.liftTime.toFixed(2)}s useful=${d.usefulMin.toFixed(1)}-${d.usefulMax.toFixed(1)} start=${d.width.toFixed(1)}x${d.startL.toFixed(1)}x${d.height.toFixed(1)} run=${d.runL.toFixed(1)}`);
  if (!r.ok) console.log(r.items.filter(i => !i.ok));
  for (const h of [3, 10, 20]) assert(Math.abs(liftPose(p, liftTFor(p, h)).h - h) < 0.01);
  assert(r.ok);
}
