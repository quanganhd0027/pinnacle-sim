// Vị trí xuất phát của 35 pin/cup trên sân, theo hình 3.0.2.
import { TILE, HALF, STEP, GOALS, LOADERS, LOADER_D, CUP_R } from './constants.js';

// Một "el" là pin hoặc cup; a = màu đầu trên khi up=true, b = đầu còn lại.
export const pin = (a, b) => ({ kind: 'pin', a, b });
export const cup = (a = 'clear', b = 'gray') => ({ kind: 'cup', a, b });

export function initialObjects() {
  const out = [];
  const T2 = 2 * TILE, d = 3.65, k = 2.9;
  // items: từ dưới lên. lie: hướng (x,z) của đầu a khi pin nằm trên thảm
  const lying = (x, z, a, b, dx, dz) => out.push({ x, z, lie: [dx, dz], items: [{ el: pin(a, b), up: true }] });

  // 4 cặp pin dọc trên giao điểm ô, hai đầu vàng quay vào nhau
  const pairs = [[-T2, -T2, 'red', 'blue'], [-T2, T2, 'blue', 'red'], [T2, -T2, 'blue', 'red'], [T2, T2, 'red', 'blue']];
  for (const [x, z, far, near] of pairs) {
    lying(x, z - d, far, 'yellow', 0, -1);
    lying(x, z + d, near, 'yellow', 0, 1);
  }
  // 4 cặp chéo ở góc vùng trung tâm
  for (const [sx, sz, c] of [[-1, -1, 'blue'], [1, -1, 'blue'], [-1, 1, 'red'], [1, 1, 'red']]) {
    const r = Math.SQRT1_2;
    lying(sx * (TILE + k), sz * (TILE + k), c, 'yellow', sx * r, sz * r);
    lying(sx * (TILE - k), sz * (TILE - k), 'yellow', 'yellow', sx * r, sz * r);
  }
  // 4 cup đơn, nửa trong ở trên
  for (const [x, z] of [[-T2, 0], [T2, 0], [0, -TILE], [0, TILE]]) out.push({ x, z, items: [{ el: cup('clear', 'gray'), up: true }] });
  // 4 cụm sát tường: cup xám-trên / pinnacle đỏ-xanh / cup xám-trên
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (HALF - 2.0), z = sz * 2.5 * TILE;
    const gap = CUP_R * 2 + 0.06;
    for (const o of [-gap, gap]) out.push({ x, z: z + o, items: [{ el: cup('gray', 'clear'), up: true }] });
    const top = sx < 0 ? 'blue' : 'red', bot = sx < 0 ? 'red' : 'blue';
    out.push({ x, z, items: [{ el: cup('clear', 'gray'), up: true }, { el: pin(top, bot), up: true }] });
  }
  // pin có sẵn trên goal
  const onGoal = { red: ['blue', 'yellow'], blue: ['red', 'yellow'], black: ['yellow', 'yellow'] };
  for (const g of GOALS) { const [a, b] = onGoal[g.color]; out.push({ goal: g.id, items: [{ el: pin(a, b), up: true }] }); }
  return out;
}

// pinnacle preload: cup (nửa xám dưới) + pin của liên minh, màu liên minh ở trên
export const pinnacle = (color, top = color, bottom = 'yellow', grayDown = true) => [
  { el: grayDown ? cup('clear', 'gray') : cup('gray', 'clear'), up: true },
  { el: pin(top, bottom), up: true },
];

export const loaderSlot = l => ({ x: l.x + l.dir * (LOADER_D / 2 + 0.1), z: l.z });
export const loaderOf = id => LOADERS.find(l => l.id === id);
export const stackTopOffset = n => (n - 1) * STEP;
