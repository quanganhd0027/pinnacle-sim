// Dán chương trình: đoán ngôn ngữ, mở tệp dự án VEXcode, chuyển khối, ghép cổng, chạy ở pha tự động.
import assert from 'node:assert'; import { initPhysics } from '../src/core/sim.js'; import { Match } from '../src/core/match.js'; import { presetById } from '../src/core/spec.js'; import { programFactory } from '../src/lang/vexapi.js'; import { openProject, scanDevices, autoMap, guessLang, PasteError } from '../src/lang/project.js';
import { PYT, CPPT, proj, CFG, XML, nb } from './fixtures.mjs';
await initPhysics(); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const run = (text, { name = '', id = 'dr4b', sec = 6, map, type = 'coding' } = {}) => { const o = openProject(text, name), spec = presetById(id), mp = map === undefined ? autoMap(scanDevices(o.pre + '\n' + o.code, o.lang), spec) : map; let err = null, out = ''; const f = programFactory(o.code, o.lang, { print: s => { out += s; }, error: (m, l) => { err = `${l}: ${m}`; } }, { phase: 'auton', map: mp, pre: o.pre }); const m = new Match({ type, instant: true, robots: [{ slot: 'R1', spec, auton: f, driver: f }] }); m.start(); const r = m.players[0].robot, x0 = r.x, z0 = r.z, h0 = r.rot; for (let i = 0; i < 120 * sec; i++) m.step(); return { o, r, m, err, out, mp, d: Math.hypot(r.x - x0, r.z - z0), turn: (r.rot - h0) * 180 / Math.PI }; };
// 1. mẫu Python của VEXcode, cổng khác robot mô phỏng
let x = run(PYT(20, 9)); ok(!x.err, x.err); ok(x.o.lang === 'py'); ok(Math.abs(x.d - 12) < 1.5, 'đi 12 inch, được ' + x.d); ok(Math.abs(x.turn - 90) < 4, 'quay ' + x.turn); ok(/auto/.test(x.out) && !/lai/.test(x.out), 'chỉ chạy phần tự động'); ok(x.mp.ports[20].to === 'driveL' && x.mp.ports[9].to === 'driveR' && x.mp.ports[8].to === 'arm' && x.mp.tri.a.to === 'claw');
x = run(PYT(20, 9), { type: 'free' }); ok(/auto/.test(x.out) && x.d > 10, 'tập tự do cũng chạy phần tự động');
// 2. quay từng motor bánh: chiều tiến đúng dù bên nào đảo
for (const [a, b] of [['False', 'True'], ['True', 'False']]) { x = run(PYT(20, 9, a, b).replace(/def autonomous[\s\S]*?def user/, 'def autonomous():\n    left_motor_a.spin(FORWARD, 50, PERCENT)\n    right_motor_a.spin(FORWARD, 50, PERCENT)\ndef user'), { sec: 1.5 }); ok(!x.err && x.d > 5 && Math.abs(x.turn) < 5, `motor ${a}/${b}: ${x.d} ${x.turn} ${x.err}`); }
// 3. mẫu C++ của VEXcode: macro, competition, drivetrain
x = run(CPPT); ok(!x.err, x.err); ok(x.o.lang === 'cpp'); ok(Math.abs(x.d - 11.8) < 1.5, 'C++ đi ' + x.d); ok(/auto 3/.test(x.out) && !/lai/.test(x.out));
// 4. tệp dự án .v5python / .v5cpp, thiết bị chỉ có trong cấu hình
x = run(proj({ textContent: PYT(20, 9), textLanguage: 'python', robotConfig: [] })); ok(!x.err && x.d > 10);
x = run(proj({ textContent: '#include "vex.h"\nusing namespace vex;\nint main() { Drivetrain.driveFor(forward, 10, inches); ArmMotor.spinFor(forward, 90, degrees); }', textLanguage: 'cpp', rconfig: CFG })); ok(!x.err, x.err); ok(Math.abs(x.d - 10) < 1.5);
// 5. tệp .v5blocks
x = run(JSON.stringify({ mode: 'Blocks', platform: 'V5', workspace: XML, robotConfig: CFG })); ok(!x.err, x.err + '\n' + x.o.code); ok(x.o.kind === 'vexblocks' && !x.o.notes.length, x.o.notes.join()); ok(Math.abs(x.d - 12) < 1.5, 'khối đi ' + x.d); ok(Math.abs(x.turn + 45) < 4, 'khối quay ' + x.turn); ok(/a < b/.test(x.out) && !/lai/.test(x.out), x.out);
x = openProject(XML); ok(x.kind === 'vexblocks' && x.code.includes('drivetrain.drive_for')); ok(openProject('<xml>' + nb('v5_events_when_started', '', nb('v5_khoi_la_la')) + '</xml>').notes.some(s => s.includes('v5_khoi_la_la')), 'báo khối lạ');
// 6. mã viết đúng bảng cổng của trang thì không cần ghép; motor lạ không làm hỏng chương trình
ok(autoMap(scanDevices('a = Motor(Ports.PORT1)\nb = Motor(Ports.PORT11, True)', 'py'), presetById('dr4b')) === null); ok(autoMap(scanDevices('drivetrain.drive(FORWARD)', 'py'), presetById('dr4b')) === null);
x = run('from vex import *\nl = Motor(Ports.PORT20)\nleft_m = Motor(Ports.PORT19)\nright_m = Motor(Ports.PORT18, True)\ncatapult = Motor(Ports.PORT9)\ncatapult.spin_for(FORWARD, 90, DEGREES)\nprint("xong", catapult.position(DEGREES), Limit(brain.three_wire_port.c).pressing())'); ok(!x.err && /xong/.test(x.out), x.err); ok(x.mp.ports[9].to === 'none');
// 7. lỗi rõ ràng
for (const [t, r] of [['', /Chưa có gì/], ['  \n', /Chưa có gì/], ['{"mode":"Blocks","workspace":"<xml', /thiếu hoặc hỏng/], ['{"a":1}', /không phải dự án/], ['#include "main.h"\nvoid autonomous() { pros::delay(5); }', /PROS/], ['<!DOCTYPE html><html></html>', /HTML/], ['<xml></xml>', /khối sự kiện/]]) { assert.throws(() => openProject(t), e => e instanceof PasteError && r.test(e.message), t.slice(0, 30)); n++; }
ok(guessLang('wait(1, SECONDS)') === 'py'); ok(guessLang('int main() {\n  Drivetrain.drive(forward);\n}') === 'cpp'); ok(openProject('```python\ndrivetrain.drive(FORWARD)\n```').code === 'drivetrain.drive(FORWARD)'); ok(openProject('x=1', 'a.cpp').lang === 'cpp');
console.log(`paste: ${n} kiểm tra đạt`);
x = run('from vex import *\nprint("\\033[2J" == "\\x1b[2J", len("\\033[2J"), "\\u0041")'); assert(/True 4 A/.test(x.out), x.out + x.err);
