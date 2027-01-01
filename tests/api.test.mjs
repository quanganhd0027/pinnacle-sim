import { initPhysics, DT } from '../src/core/sim.js'; import { Match } from '../src/core/match.js'; import { presetById } from '../src/core/spec.js'; import { programFactory } from '../src/lang/vexapi.js'; import assert from 'node:assert';
await initPhysics();
const play = (src, lang, id = 'dr4b', type = 'coding', max = 75, input) => { let out = '', err = null; const f = programFactory(src, lang, { print: s => { out += s; }, error: (m, l) => { err = `${l}: ${m}`; } }); const m = new Match({ type, robots: [{ slot: 'R1', spec: presetById(id), auton: f, driver: f }], instant: true }); m.players[0].robot.input = input; m.start(); while (m.phase !== 'ended' && m.elapsed < max) m.step(); return { out, err, m, r: m.players[0].robot }; };
const show = (n, x) => console.log('  ', n.padEnd(26), x.err ? 'LỖI ' + x.err : '', 'điểm', x.m.score().solo?.total, '|', x.out.replace(/\n/g, ' / ').slice(0, 170));
let x = play(`from vex import *
drivetrain.set_drive_velocity(60, PERCENT)
def main():
    arm_motor.set_velocity(100, PERCENT)
    drivetrain.turn_for(LEFT, 45, DEGREES)
    brain.screen.print("heading", round(gps_sensor.heading()))
    brain.screen.next_row()
    drivetrain.turn_to_heading(0)
    drivetrain.drive_for(FORWARD, 200, MM)
    print(f"{gps_sensor.x_position(INCHES):.1f} {brain.timer.time(SECONDS):.1f}", distance_sensor.object_distance(MM))
    arm_motor.spin_to_position(300, DEGREES)
    print(arm_motor.position(DEGREES), helper.holding())
    for o in ai_vision.take_snapshot(AiVision.ALL_TAGS): print(o.id, o.centerX)
    helper.release()
    print("tags", [o.id for o in ai_vision.take_snapshot(AiVision.ALL_TAGS)])
vr_thread(main)`, 'py', 'dr4b', 'coding', 15); show('python cơ bản', x); assert(!x.err); assert.match(x.out, /heading 4[456]/);
x = play(`helper.score_on("R1")
for g in ["C", "N1", "C", "R1", "R1"]:
    helper.load("LR1", "pinnacle", RED)
    if helper.fetch("LR1"):
        print(g, helper.score_on(g), helper.score())
helper.turn_roller("RZ")
print("xong", helper.time_left())`, 'py'); show('python helper', x); assert(!x.err); assert(x.m.score().solo.total >= 40);
x = play(`#include "vex.h"
using namespace vex;
brain Brain; controller Controller1 = controller(primary);
motor LA = motor(PORT1, ratio6_1, false); motor LB = motor(PORT2, ratio6_1, false); motor RA = motor(PORT11, ratio6_1, true); motor RB = motor(PORT12, ratio6_1, true);
motor_group Left = motor_group(LA, LB); motor_group Right = motor_group(RA, RB); inertial Imu = inertial(PORT10); competition Competition;
void turnTo(double deg){ double kP = 1.4; while(true){ double e = deg - Imu.rotation(degrees); if (fabs(e) < 1 && fabs(Left.velocity(pct)) < 3) break; double v = e * kP; Left.spin(forward, v, pct); Right.spin(reverse, v, pct); wait(10, msec);} Left.stop(brake); Right.stop(brake); }
void autonomous(void){ turnTo(-90); Brain.Screen.print("rot %.0f", Imu.rotation(degrees)); Left.resetPosition(); Left.spin(forward, 30, pct); Right.spin(forward, 30, pct); while(Left.position(degrees) < 360) { wait(5, msec); } Left.stop(); Right.stop(); wait(0.3, seconds); printf(" %d\\n", (int)Left.position(degrees) / 10); }
void usercontrol(void){ while(1) wait(20, msec); }
int main(){ Competition.autonomous(autonomous); Competition.drivercontrol(usercontrol); while(true) wait(100, msec); }`, 'cpp', 'dr4b', 'coding', 10); show('c++ PID', x); assert(!x.err); assert.match(x.out, /rot -(89|90|91)/);
x = play(`#include "vex.h"
int main(){ Drivetrain.setDriveVelocity(50, percent); while(true){ int f = Controller1.Axis3.position(); int t = Controller1.Axis1.position(); LeftDriveSmart.spin(forward, f + t, percent); RightDriveSmart.spin(forward, f - t, percent); if (Controller1.ButtonL1.pressing()) ArmMotor.spin(forward, 100, pct); else ArmMotor.stop(hold); wait(20, msec);} }`, 'cpp', 'clawbot', 'free', 1, { axes: { 3: 0.5, 1: 0 }, buttons: { L1: true } }); show('c++ lái tay', x); console.log('     đi được', x.r.enc.f.toFixed(1), 'nâng', x.r.h.toFixed(1)); assert(x.r.enc.f > 8 && x.r.h > 8 && !x.err);
x = play('def a():\n  while True: pass\nThread(a)\nwait(1, SECONDS)\nprint("song song ok")\nMotor(Ports.PORT9)', 'py', 'flex', 'coding', 3); show('vòng lặp vô hạn + lỗi', x); assert.match(x.err, /^6: PORT9/); assert.match(x.out, /song song/);
