export const PY = [
  { name: 'Ghi điểm bằng lệnh rút gọn', code: `from vex import *

# helper.* là lệnh rút gọn chỉ có trong mô phỏng.
# Các thiết bị khác viết giống VEXcode V5.
def main():
    drivetrain.set_drive_velocity(80, PERCENT)
    helper.score_on("R1")                # xếp pinnacle preload

    for goal in ["C", "N1", "R1", "C"]:
        helper.load("LR1", "pinnacle")   # người chơi nạp loader
        if helper.fetch("LR1"):
            ok = helper.score_on(goal)
            brain.screen.print(goal, ok, helper.score())
            brain.screen.next_row()

    helper.turn_roller("RZ")
    brain.screen.print("Xong, còn", round(helper.time_left()), "giây")

vr_thread(main)
` },
  { name: 'Tự tính hướng và khoảng cách', code: `from vex import *

# Xếp pinnacle preload lên goal đỏ 1 bằng GPS, không dùng score_on.
def heading_to(x, y):
    dx = x - gps_sensor.x_position(INCHES)
    dy = y - gps_sensor.y_position(INCHES)
    return math.degrees(math.atan2(dx, dy)) % 360

def main():
    gx, gy = -46.8, 23.4                          # tâm goal đỏ 1 (inch)
    drivetrain.set_heading(gps_sensor.heading())  # 0° của sân, không phải 0° lúc bật
    drivetrain.set_timeout(3, SECONDS)            # kẹt quá 3 giây thì bỏ lệnh
    helper.lift_to(helper.goal_height("R1") + 3.9)  # cup cao hơn đầu pin

    drivetrain.drive_for(FORWARD, 9, INCHES)      # rời loader
    drivetrain.turn_to_heading(heading_to(gx, gy))

    dx = gx - gps_sensor.x_position(INCHES)
    dy = gy - gps_sensor.y_position(INCHES)
    dist = math.sqrt(dx * dx + dy * dy)
    print(f"Cách goal {dist:.1f} inch, kẹp cao {helper.lift_height():.1f} inch")

    drivetrain.drive_for(FORWARD, dist - helper.reach_distance(), INCHES, 30, PERCENT)
    helper.lift_to(helper.goal_height("R1"))
    helper.release()                              # giống claw_motor.spin_to_position(0)
    wait(0.3, SECONDS)
    drivetrain.drive_for(REVERSE, 6, INCHES)
    print("Điểm:", helper.score())

vr_thread(main)
` },
  { name: 'Lái bằng tay cầm (usercontrol)', code: `from vex import *

def autonomous():
    helper.score_on("R1" if ALLIANCE == RED else "B1")

def on_l1():
    helper.grab()

def on_l2():
    helper.release()

def user_control():
    controller_1.buttonL1.pressed(on_l1)
    controller_1.buttonL2.pressed(on_l2)
    while True:
        forward = controller_1.axis3.position()
        turn = controller_1.axis1.position()
        drivetrain.arcade(forward, turn * 0.7)

        if controller_1.buttonR1.pressing():
            arm_motor.spin(FORWARD, 100, PERCENT)
        elif controller_1.buttonR2.pressing():
            arm_motor.spin(REVERSE, 100, PERCENT)
        else:
            arm_motor.stop()
        wait(10, MSEC)

comp = Competition(user_control, autonomous)
` },
  { name: 'Đọc AprilTag và cảm biến', code: `from vex import *

def main():
    helper.release()
    helper.lift_to(6)
    for i in range(8):
        drivetrain.turn_for(RIGHT, 45, DEGREES)
        tags = ai_vision.take_snapshot(AiVision.ALL_TAGS)
        found = [t.id for t in tags]
        print(f"Hướng {drivetrain.heading():.0f}: tag {found}, trước mặt {distance_sensor.object_distance(INCHES):.1f} inch")
        wait(0.2, SECONDS)

vr_thread(main)
` },
];
export const CPP = [
  { name: 'Ghi điểm bằng lệnh rút gọn', code: `#include "vex.h"
using namespace vex;

// Helper.* là lệnh rút gọn chỉ có trong mô phỏng.
int main() {
  vexcodeInit();
  Drivetrain.setDriveVelocity(80, percent);
  Helper.scoreOn("R1");

  const char* goals[] = {"C", "N1", "R1", "C"};
  for (int i = 0; i < 4; i++) {
    Helper.load("LR1", "pinnacle");
    if (Helper.fetch("LR1")) {
      Helper.scoreOn(goals[i]);
      Brain.Screen.print("%s: %d diem", goals[i], Helper.score());
      Brain.Screen.newLine();
    }
  }
  Helper.turnRoller("RZ");
  return 0;
}
` },
  { name: 'PID quay và chạy thẳng', code: `#include "vex.h"
using namespace vex;

brain Brain;
competition Competition;
motor LF = motor(PORT1, ratio18_1, false);
motor LB = motor(PORT2, ratio18_1, false);
motor RF = motor(PORT11, ratio18_1, true);
motor RB = motor(PORT12, ratio18_1, true);
motor_group Left = motor_group(LF, LB);
motor_group Right = motor_group(RF, RB);
inertial Imu = inertial(PORT10);
gps Gps = gps(PORT16);

const double kP = 1.3, kD = 0.06;

void turnTo(double target) {
  double last = target - Imu.rotation(degrees);
  int settled = 0;
  while (settled < 12) {
    double error = target - Imu.rotation(degrees);
    double power = kP * error + kD * (error - last) / 0.01;
    last = error;
    Left.spin(forward, power, percent);
    Right.spin(reverse, power, percent);
    settled = fabs(error) < 1.0 ? settled + 1 : 0;
    wait(10, msec);
  }
  Left.stop(brake);
  Right.stop(brake);
}

void autonomous(void) {
  turnTo(-90);
  Brain.Screen.print("Goc quay: %.1f", Imu.rotation(degrees));
  Brain.Screen.newLine();
  double startY = Gps.yPosition(inches);
  Left.spin(reverse, 35, percent);
  Right.spin(reverse, 35, percent);
  waitUntil(fabs(Gps.yPosition(inches) - startY) > 10);
  Left.stop(brake);
  Right.stop(brake);
  Brain.Screen.print("Da di %.1f inch", fabs(Gps.yPosition(inches) - startY));
}

void usercontrol(void) {
  while (true) {
    int f = Controller1.Axis3.position();
    int t = Controller1.Axis1.position();
    Left.spin(forward, f + t, percent);
    Right.spin(forward, f - t, percent);
    wait(20, msec);
  }
}

int main() {
  Competition.autonomous(autonomous);
  Competition.drivercontrol(usercontrol);
  while (true) wait(100, msec);
}
` },
  { name: 'Lái bằng tay cầm', code: `#include "vex.h"
using namespace vex;

int main() {
  vexcodeInit();
  while (true) {
    int f = Controller1.Axis3.position();
    int t = Controller1.Axis1.position() * 0.7;
    LeftDriveSmart.spin(forward, f + t, percent);
    RightDriveSmart.spin(forward, f - t, percent);

    if (Controller1.ButtonR1.pressing()) ArmMotor.spin(forward, 100, percent);
    else if (Controller1.ButtonR2.pressing()) ArmMotor.spin(reverse, 100, percent);
    else ArmMotor.stop(hold);

    if (Controller1.ButtonL1.pressing()) Helper.grab();
    if (Controller1.ButtonL2.pressing()) Helper.release();
    wait(20, msec);
  }
}
` },
];
