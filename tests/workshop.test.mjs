import assert from 'node:assert/strict'; import { PRESETS, inspect } from '../src/core/spec.js'; import { sanitize, isOwn } from '../src/ui/workshop.js';
for (const p of PRESETS) { assert.equal(isOwn(p.id), false, p.id + ' bị nhận nhầm là robot tự tạo'); const s = sanitize(p); assert.deepEqual(s.lift, p.lift, p.id); assert.deepEqual(s.drive, p.drive, p.id); assert.ok(inspect(s).ok, p.id); }
for (const bad of [null, {}, [], { chassis: { w: 9999, l: 'x' }, parts: [{ kind: 'zzz' }, null], accent: 'url(x)', drive: { motors: 99 } }]) { const s = sanitize(bad); assert.ok(s.chassis.w <= 24 && s.parts.length === 0 && /^#/.test(s.accent)); }
console.log('ok xưởng robot: mã robot, giữ nguyên thông số mẫu, dữ liệu hỏng');
