// Từ kế hoạch đường đi sinh khối lệnh, Python và C++ viết cho VEXcode V5.
import { title } from './plan.js';
const n = v => String(Math.round(Math.abs(v) * 10) / 10), DEV = { arm: ['arm_motor', 'ArmMotor'], claw: ['claw_motor', 'ClawMotor'], roller: ['roller_motor', 'RollerMotor'] };
const PY = {
  heading: o => `drivetrain.set_heading(${n(o.h)}, DEGREES)`, timeout: o => `drivetrain.set_timeout(${n(o.s)}, SECONDS)`, vel: o => `drivetrain.set_drive_velocity(${n(o.v)}, PERCENT)`, tvel: o => `drivetrain.set_turn_velocity(${n(o.v)}, PERCENT)`, mvel: o => `${DEV[o.m][0]}.set_velocity(${n(o.v)}, PERCENT)`,
  turn: o => `drivetrain.turn_to_heading(${n(o.h)}, DEGREES)`, drive: o => `drivetrain.drive_for(${o.d < 0 ? 'REVERSE' : 'FORWARD'}, ${n(o.d)}, INCHES)`, motor: o => `${DEV[o.m][0]}.spin_to_position(${n(o.to)}, DEGREES${o.wait ? '' : ', wait=False'})`, spin: o => `${DEV[o.m][0]}.spin_for(${o.deg < 0 ? 'REVERSE' : 'FORWARD'}, ${n(o.deg)}, DEGREES)`, wait: o => `wait(${n(o.s)}, SECONDS)`,
};
const CPP = {
  heading: o => `Drivetrain.setHeading(${n(o.h)}, degrees);`, timeout: o => `Drivetrain.setTimeout(${n(o.s)}, seconds);`, vel: o => `Drivetrain.setDriveVelocity(${n(o.v)}, percent);`, tvel: o => `Drivetrain.setTurnVelocity(${n(o.v)}, percent);`, mvel: o => `${DEV[o.m][1]}.setVelocity(${n(o.v)}, percent);`,
  turn: o => `Drivetrain.turnToHeading(${n(o.h)}, degrees);`, drive: o => `Drivetrain.driveFor(${o.d < 0 ? 'reverse' : 'forward'}, ${n(o.d)}, inches);`, motor: o => `${DEV[o.m][1]}.spinToPosition(${n(o.to)}, degrees${o.wait ? '' : ', false'});`, spin: o => `${DEV[o.m][1]}.spinFor(${o.deg < 0 ? 'reverse' : 'forward'}, ${n(o.deg)}, degrees);`, wait: o => `wait(${n(o.s)}, seconds);`,
};
const ABOUT = (spec, k) => ['Tạo từ trang Vẽ đường đi của Pinnacle Sim.', `Robot: ${spec.name}. Đặt robot sát loader đỏ 1, lưng quay về loader.`, `Hướng 0 độ nhìn từ phía khán giả thẳng lên. ${DEV.arm[k]} ở 0 độ khi tay hạ hết.`, ...(spec.claw.drive === 'motor' ? [] : [`Kẹp robot này chạy khí nén: trên robot thật, thay lệnh ${DEV.claw[k]} bằng lệnh xi lanh.`])];
// Trả về { code, map }: map[dòng] = số thứ tự bước (từ 0)
function text(p, spec, T, mark, open, close) {
  const out = [...ABOUT(spec, T === PY ? 0 : 1).map(s => `${mark} ${s}`), ...open], map = {}, put = (s, i) => { out.push(s); if (i >= 0) map[out.length] = i; }, pad = open.at(-1).startsWith('def') ? '    ' : '  ';
  for (const o of p.head) put(pad + T[o.k](o)); p.steps.forEach((s, i) => { put(''); put(`${pad}${mark} Bước ${i + 1}: ${title(s.p)}`, i); for (const o of s.ops) put(pad + T[o.k](o), i); }); out.push(...close); return { code: out.join('\n') + '\n', map };
}
export const toPy = (p, spec) => { const r = text(p, spec, PY, '#', ['', 'def autonomous():'], ['', 'def user_control():', '    while True:', '        wait(20, MSEC)', '', 'comp = Competition(user_control, autonomous)']); r.code = 'from vex import *\n\n' + r.code; r.map = Object.fromEntries(Object.entries(r.map).map(([k, v]) => [+k + 2, v])); return r; };
export const toCpp = (p, spec) => ({ code: '#include "vex.h"\nusing namespace vex;\n\n' + text(p, spec, CPP, '//', ['', 'void autonomous(void) {'], ['}', '', 'void usercontrol(void) {', '  while (true) wait(20, msec);', '}', '', 'competition Competition;', '', 'int main() {', '  vexcodeInit();', '  Competition.autonomous(autonomous);', '  Competition.drivercontrol(usercontrol);', '  while (true) wait(100, msec);', '}']).code });
export function toBlocks(p) { // trạng thái cho khung khối lệnh
  const num = v => ({ shadow: { type: 'math_number', fields: { NUM: +(Math.round(Math.abs(v) * 10) / 10) } } }), b = (type, fields, k, v) => ({ type, ...(fields ? { fields } : {}), ...(k ? { inputs: { [k]: num(v) } } : {}) }), M = o => DEV[o.m][1];
  const K = { heading: o => b('v5_drivetrain_set_drive_heading', 0, 'HEADING', o.h), timeout: o => b('v5_drivetrain_set_drive_timeout', 0, 'TIMEOUT', o.s), vel: o => b('v5_drivetrain_set_drive_velocity', { UNITS: 'pct' }, 'VELOCITY', o.v), tvel: o => b('v5_drivetrain_set_turn_velocity', { UNITS: 'pct' }, 'VELOCITY', o.v), mvel: o => b('v5_motion_set_motor_velocity', { MOTOR: M(o), UNITS: 'pct' }, 'VELOCITY', o.v),
    turn: o => b('v5_drivetrain_turn_to_heading', 0, 'HEADING', o.h), drive: o => b('v5_drivetrain_drive_for', { DIRECTION: o.d < 0 ? 'rev' : 'fwd', UNITS: 'in' }, 'AMOUNT', o.d), motor: o => b('v5_motion_spin_to_position', { MOTOR: M(o), UNITS: 'deg', anddontwait_mutator: o.wait ? 'false' : 'true' }, 'AMOUNT', o.to), spin: o => b('v5_motion_spin_for', { MOTOR: M(o), DIRECTION: o.deg < 0 ? 'rev' : 'fwd', UNITS: 'deg' }, 'AMOUNT', o.deg), wait: o => b('v5_control_wait', 0, 'DURATION', o.s) };
  const note = s => ({ type: 'v5_other_comment', inputs: { COMMENT: { shadow: { type: 'comment_text', fields: { comment: s } } } } }), l = [{ type: 'v5_events_when_autonomous' }, ...p.head.map(o => K[o.k](o)), ...p.steps.flatMap((s, i) => [note(`Bước ${i + 1}: ${title(s.p)}`), ...s.ops.map(o => K[o.k](o))])];
  const top = l.reduceRight((next, c) => (next ? { ...c, next: { block: next } } : c), null); return { blocks: { languageVersion: 0, blocks: [{ ...top, x: 40, y: 40 }] } };
}
