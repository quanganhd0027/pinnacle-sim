export const PYT = (L, R, rl = 'False', rr = 'True') => `#region VEXcode Generated Robot Configuration
from vex import *
import urandom
brain=Brain()
controller_1 = Controller(PRIMARY)
left_motor_a = Motor(Ports.PORT${L}, GearSetting.RATIO_18_1, ${rl})
right_motor_a = Motor(Ports.PORT${R}, GearSetting.RATIO_18_1, ${rr})
drivetrain = DriveTrain(left_motor_a, right_motor_a, 319.19, 295, 40, MM, 1)
ArmMotor = Motor(Ports.PORT8, GearSetting.RATIO_18_1, False)
clamp = DigitalOut(brain.three_wire_port.a)
wait(30, MSEC)
def initializeRandomSeed():
    wait(100, MSEC)
    random = brain.battery.voltage(MV) + brain.battery.current(CurrentUnits.AMP) * 100 + brain.timer.system_high_res()
    urandom.seed(int(random))
initializeRandomSeed()
def play_vexcode_sound(sound_name):
    print("VEXPlaySound:" + sound_name)
    wait(5, MSEC)
wait(200, MSEC)
print("\\033[2J")
#endregion VEXcode Generated Robot Configuration
def autonomous():
    brain.screen.print("auto")
    drivetrain.drive_for(FORWARD, 12, INCHES)
    drivetrain.turn_for(RIGHT, 90, DEGREES)
def user_control():
    brain.screen.print("lai")
competition = Competition(user_control, autonomous)
`;
export const CPPT = `#pragma region VEXcode Generated Robot Configuration
#include <stdio.h>
#include "vex.h"
using namespace vex;
brain Brain;
#define waitUntil(condition)                                                   \\
  do {                                                                         \\
    wait(5, msec);                                                             \\
  } while (!(condition))
#define repeat(iterations)                                                     \\
  for (int iterator = 0; iterator < iterations; iterator++)
motor LeftDriveSmart = motor(PORT10, ratio18_1, false);
motor RightDriveSmart = motor(PORT1, ratio18_1, true);
drivetrain Drivetrain = drivetrain(LeftDriveSmart, RightDriveSmart, 319.19, 295, 40, mm, 1);
void initializeRandomSeed(){
  int systemTime = Brain.Timer.systemHighResolution();
  double batteryCurrent = Brain.Battery.current();
  double batteryVoltage = Brain.Battery.voltage(voltageUnits::mV);
  int seed = int(batteryVoltage + batteryCurrent * 100) + systemTime;
  srand(seed);
}
void vexcodeInit() { initializeRandomSeed(); }
#pragma endregion VEXcode Generated Robot Configuration
competition Competition;
void pre_auton(void) { vexcodeInit(); }
void autonomous(void) { int n = 0; repeat(3) { n++; } waitUntil(n == 3); Brain.Screen.print("auto %d", n); Drivetrain.driveFor(forward, 300, mm); }
void usercontrol(void) { while (1) { Brain.Screen.print("lai"); wait(20, msec); } }
int main() { Competition.bStopTasksBetweenModes = false; }
`.replace('Competition.bStopTasksBetweenModes = false;', 'vex::competition::bStopTasksBetweenModes = false; Competition.autonomous(autonomous); Competition.drivercontrol(usercontrol); pre_auton(); while (true) { wait(100, msec); }');
export const proj = o => JSON.stringify({ mode: 'Text', platform: 'V5', fileFormat: '2.0.0', ...o });
export const CFG = [{ port: [6, 7, null], name: 'Drivetrain', deviceType: 'Drivetrain', deviceClass: 'smartdrive', setting: { type: '2-motor', gear: 'ratio18_1', direction: 'fwd' } }, { port: [3], name: 'ArmMotor', deviceType: 'Motor', deviceClass: 'motor', setting: { reversed: 'false' } }, { port: [1], name: 'Claw', deviceType: 'DigitalOut', deviceClass: 'digital_out', setting: {} }, { port: [], name: 'Controller1', deviceType: 'Controller', deviceClass: 'controller', setting: { id: 'primary' } }];
export const nb = (t, inner = '', next = '') => `<block type="${t}" id="a">${inner}${next ? `<next>${next}</next>` : ''}</block>`, fl = (k, v) => `<field name="${k}">${v}</field>`, num = (k, v) => `<value name="${k}"><shadow type="math_number">${fl('NUM', v)}</shadow></value>`;
export const XML = `<xml xmlns="https://developers.google.com/blockly/xml"><variables><variable id="1">Quãng đường</variable></variables>${nb('v5_events_when_started', '', nb('v5_looks_print', fl('TARGET', 'Brain') + fl('andsetcursortonextrow_mutator', 'true') + `<value name="DATA"><shadow type="text">${fl('TEXT', 'a &lt; b')}</shadow></value>`))}${nb('v5_events_when_autonomous', '', nb('v5_variables_set_variable', fl('VARIABLE', 'Quãng đường') + num('VALUE', 4), nb('v5_control_repeat', num('TIMES', 3) + `<statement name="SUBSTACK">${nb('v5_drivetrain_drive_for', fl('DIRECTION', 'fwd') + fl('UNITS', 'in') + fl('anddontwait_mutator', 'false') + `<value name="AMOUNT"><shadow type="math_number">${fl('NUM', 1)}</shadow><block type="v5_variables_variable">${fl('VARIABLE', 'Quãng đường')}</block></value>`)}</statement>`, nb('procedures_call', '<mutation proccode="Xoay %n do" argumentids="[&quot;x1&quot;]"></mutation>' + num('x1', 45)))))}${nb('v5_events_when_driver', '', nb('v5_looks_print', fl('TARGET', 'Brain') + `<value name="DATA"><shadow type="text">${fl('TEXT', 'lai')}</shadow></value>`))}${nb('procedures_definition', '<statement name="custom_block"><shadow type="procedures_prototype"><mutation proccode="Xoay %n do" argumentids="[&quot;x1&quot;]" argumentnames="[&quot;do&quot;]"></mutation></shadow></statement>', nb('v5_drivetrain_turn_for', fl('TURNDIRECTION', 'left') + fl('anddontwait_mutator', 'false') + `<value name="AMOUNT"><block type="argument_reporter_number">${fl('VALUE', 'do')}</block></value>`))}</xml>`;
