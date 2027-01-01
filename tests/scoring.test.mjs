import { scoreSolo, scoreAlliance } from '../src/core/scoring.js';
import { initialObjects, pin, cup } from '../src/core/layout.js';
import { GOALS } from '../src/core/constants.js';
import assert from 'node:assert';
export default [];
const G = id => GOALS.find(g => g.id === id);
const P = (top, bot) => ({ el: pin(top, bot), up: true });
const C = (top) => ({ el: top === 'gray' ? cup('gray', 'clear') : cup('clear', 'gray'), up: true }); // top = nửa ở trên
const S = (goal, items) => ({ goals: goal ? [{ goal: G(goal), items }] : [], floor: [], rollers: [] });
const t = (n, f) => { f(); console.log('  ok', n); };
t('số lượng vật thể khớp bảng 3.0.2', () => {
  const els = initialObjects().flatMap(o => o.items.map(i => i.el)); const k = (a, b) => els.filter(e => e.kind === 'pin' && ((e.a === a && e.b === b) || (e.a === b && e.b === a))).length;
  assert.equal(k('red', 'blue'), 4); assert.equal(k('red', 'yellow'), 8); assert.equal(k('blue', 'yellow'), 8); assert.equal(k('yellow', 'yellow'), 7);
  assert.equal(els.filter(e => e.kind === 'cup').length + 4 /*preload*/, 20);
});
t('ví dụ 1: 2 cup trên thảm = 2', () => assert.equal(scoreSolo({ goals: [], rollers: [], floor: [{ zone: 'red', upright: true, items: [C('clear'), P('red', 'yellow'), C('gray')] }] }).total, 2));
// dựng lại đúng 5 hình minh họa (đọc từ dưới lên)
const ex2 = [P('blue', 'yellow'), C('clear'), P('yellow', 'blue'), C('gray'), P('red', 'yellow'), C('clear'), P('yellow', 'yellow'), C('gray'), P('yellow', 'yellow'), C('clear'), P('red', 'blue'), C('gray'), P('blue', 'yellow')];
t('ví dụ 2: goal xanh 6 cup lộ đỏ = 22', () => { assert.equal(scoreSolo(S('B1', ex2)).total, 22); assert.equal(scoreAlliance(S('B1', ex2)).blue.total, 22); });
const ex3 = [P('yellow', 'blue'), C('gray'), P('blue', 'yellow'), C('clear'), P('red', 'yellow'), C('gray'), P('red', 'yellow'), C('gray'), P('yellow', 'red'), C('gray'), P('red', 'yellow')];
t('ví dụ 3: goal đỏ 5 cup super = 38', () => { assert.equal(scoreSolo(S('R1', ex3)).total, 38); assert.equal(scoreAlliance(S('R1', ex3)).red.total, 38); });
const ex4 = [P('red', 'yellow'), C('gray'), P('red', 'blue'), C('clear'), P('red', 'yellow'), C('gray'), P('red', 'blue'), C('clear'), P('yellow', 'red')];
t('ví dụ 4: goal trung lập đỉnh vàng = 28 / 0', () => { assert.equal(scoreSolo(S('N1', ex4)).total, 28); const a = scoreAlliance(S('N1', ex4)); assert.equal(a.red.total + a.blue.total, 0); });
const ex5 = [P('yellow', 'yellow'), C('clear'), P('red', 'yellow'), C('clear'), P('yellow', 'blue'), C('gray'), P('red', 'yellow'), C('gray')];
t('ví dụ 5: goal giữa không cap', () => { const five = [P('yellow', 'yellow'), C('clear'), ...ex5.slice(0), ].slice(0, 2).concat([P('red', 'yellow'), C('clear'), P('yellow', 'blue'), C('gray'), P('red', 'yellow'), C('gray'), P('red', 'yellow'), C('gray')]); assert.equal(scoreSolo(S('C', five)).total, 50); assert.equal(scoreAlliance(S('C', five)).red.total, 50); });
