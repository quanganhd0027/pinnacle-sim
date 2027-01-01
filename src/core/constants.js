// Số liệu sân Pinnacle. Nguồn: RECF Achieve Game Manual v4.0 (27/12/2026).
// Hệ trục: đơn vị inch. +x về phía driver box xanh, +z về phía khán giả, +y lên trên. Gốc ở tâm sân.
// [M] = manual ghi rõ; [H] = đo từ hình vector trong manual; [G] = giả định, manual không ghi.

export const TILE = 23.4;            // [H] 6 ô mỗi cạnh, lòng sân 140.4"
export const FIELD = TILE * 6;
export const HALF = FIELD / 2;
export const WALL_H = 11.5;          // [G] chiều cao thành sân VEX/FTC thông dụng
export const WALL_T = 2;             // [H]
export const TAPE = 0.9;             // [H] hình 1.5.3, nằm trọn về phía tâm sân

export const PIN_LEN = 6.5, PIN_R = 1.51;   // [M] 6.5" x 3.02"
export const CUP_LEN = 6.48, CUP_R = 1.58;  // [M] 6.48" x 3.16"
export const STEP = 3.25;                   // tâm pin -> tâm cup kế tiếp khi lồng vào nhau
export const PIN_MASS = 0.15, CUP_MASS = 0.19; // [G] lb; tổng bộ cup+pin 0.34 lb theo trang bán linh kiện VEX

export const COLORS = {              // lấy mẫu từ hình 3.0.2
  red: '#ed1c24', blue: '#1688c4', blueField: '#1da4d9', yellow: '#f7f061',
  tile: '#b3b4b4', black: '#353635', navy: '#1b365c', gray: '#58595b', clear: '#e6e7e8',
};

export const GOALS = [
  { id: 'R1', type: 'alliance', color: 'red',  tag: 2, x: -2 * TILE, z: -TILE,     h: 3.25, name: 'Goal đỏ 1' },
  { id: 'R2', type: 'alliance', color: 'red',  tag: 2, x: -2 * TILE, z:  TILE,     h: 3.25, name: 'Goal đỏ 2' },
  { id: 'B1', type: 'alliance', color: 'blue', tag: 3, x:  2 * TILE, z: -TILE,     h: 3.25, name: 'Goal xanh 1' },
  { id: 'B2', type: 'alliance', color: 'blue', tag: 3, x:  2 * TILE, z:  TILE,     h: 3.25, name: 'Goal xanh 2' },
  { id: 'N1', type: 'neutral',  color: 'black', tag: 1, x: 0, z: -2 * TILE,        h: 5.77, name: 'Goal trung lập 1' },
  { id: 'N2', type: 'neutral',  color: 'black', tag: 4, x: 0, z:  2 * TILE,        h: 5.77, name: 'Goal trung lập 2' },
  { id: 'C',  type: 'center',   color: 'black', tag: 0, x: 0, z: 0,                h: 8.77, name: 'Goal trung tâm' },
];
export const GOAL_BASE = 5.9;        // [H]

export const LOADERS = [
  { id: 'LR1', color: 'red',  x: -HALF, z: -1.5 * TILE, dir: 1,  name: 'Loader đỏ 1' },
  { id: 'LR2', color: 'red',  x: -HALF, z:  1.5 * TILE, dir: 1,  name: 'Loader đỏ 2' },
  { id: 'LB1', color: 'blue', x:  HALF, z: -1.5 * TILE, dir: -1, name: 'Loader xanh 1' },
  { id: 'LB2', color: 'blue', x:  HALF, z:  1.5 * TILE, dir: -1, name: 'Loader xanh 2' },
];
export const LOADER_D = 3.8, LOADER_W = 4.3; // [H]
export const LOADER_FLOOR = 0.4;             // [G] đáy vật trong loader cách thảm

// faces: [hướng lên-vào sân, hướng ra ngoài, hướng xuống]; định nghĩa "Roller" mục 1.5.2
export const ROLLERS = [
  { id: 'RZ',  zone: 'red',      x: -2 * TILE, z: -HALF, dir: 1,  faces: ['yellow', 'red', 'blue'],  name: 'Roller vùng đỏ' },
  { id: 'N1',  zone: 'neutral1', x: 0,         z: -HALF, dir: 1,  faces: ['yellow', 'blue', 'red'],  name: 'Roller trung lập 1' },
  { id: 'N2',  zone: 'neutral2', x: 0,         z:  HALF, dir: -1, faces: ['yellow', 'red', 'blue'],  name: 'Roller trung lập 2' },
  { id: 'BZ',  zone: 'blue',     x:  2 * TILE, z:  HALF, dir: -1, faces: ['yellow', 'blue', 'red'],  name: 'Roller vùng xanh' },
];
export const ROLLER_LEN = 25.3;      // [H]
export const ROLLER_Y = WALL_H + 1.3; // [G] tâm trục roller

export const ZONE_X = TILE;          // |x| > 23.4 là vùng liên minh 4' x 12'

export const POINTS = { floor: 1, alliance: 3, neutral: 7, center: 10, roller: 6, cap: 4, parked: 21 }; // [M] 3.1, 5.1

export const SUPPLY = { cup: 18, allianceYellow: 10, yellowYellow: 6, preload: 2 }; // [M] hình 3.0.2, mỗi driver box

export const TIMES = { solo: 75, auton: 20, driver: 120, endgame: 30 }; // [M] 3.0, 5.3.1, 5.3.6

// 9x9: 3 bit ngoài mỗi cạnh + 3x3 bit trong, giải mã từ hình 1.5.2 (họ tagCircle21h7). '#' = đen
export const TAGS = {
  0: { t: '.#.', r: '#..', b: '###', l: '##.', m: ['#..', '...', '#.#'] },
  1: { t: '##.', r: '#..', b: '#..', l: '.#.', m: ['##.', '##.', '###'] },
  2: { t: '.##', r: '.##', b: '..#', l: '.#.', m: ['..#', '#.#', '...'] },
  3: { t: '###', r: '.##', b: '.#.', l: '...', m: ['##.', '###', '.##'] },
  4: { t: '#..', r: '.#.', b: '#..', l: '.##', m: ['#.#', '..#', '##.'] },
};

export const other = c => (c === 'red' ? 'blue' : 'red');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const DEG = Math.PI / 180;
