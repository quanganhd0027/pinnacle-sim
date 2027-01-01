// Chấm điểm theo mục 3.1 (solo) và 5.1 (alliance). Thuần dữ liệu, không phụ thuộc vật lý.
import { POINTS, other } from './constants.js';

const topOf = it => (it.up ? it.el.a : it.el.b);
const botOf = it => (it.up ? it.el.b : it.el.a);
const isAlly = c => c === 'red' || c === 'blue';

// Màu nhìn thấy trong một chồng (items từ dưới lên). Đầu pin nằm trong goal hoặc nửa cup xám là "hidden".
export function visibleColors(items, onGoal) {
  const vis = new Set();
  items.forEach((it, i) => {
    if (it.el.kind !== 'pin') return;
    const below = items[i - 1], above = items[i + 1];
    if (below ? topOf(below) === 'clear' : !onGoal) vis.add(botOf(it));
    if (above ? botOf(above) === 'clear' : true) vis.add(topOf(it));
  });
  return vis;
}

export function stackInfo(items, onGoal) {
  const cups = items.filter(i => i.el.kind === 'cup').length;
  const last = items[items.length - 1];
  const hiPin = [...items].reverse().find(i => i.el.kind === 'pin');
  return {
    cups,
    cap: last && last.el.kind === 'pin' && cups > 0 ? topOf(last) : null, // stack cap: nửa trên của pin trên cùng
    topPin: hiPin ? topOf(hiPin) : null,                                   // 5.1.1: kể cả khi bị cup che
    visible: visibleColors(items, onGoal),
  };
}

// state = { goals:[{goal, items}], floor:[{items, zone:'red'|'blue'|null, upright}], rollers:[{id,color}], parked:{red,blue} }
export function scoreSolo(state) {
  const lines = []; let total = 0;
  const stats = { supers: 0, caps: 0, rollers: 0, goalCups: 0 };
  const add = (label, pts, ref) => { if (pts) { lines.push({ label, pts, ref }); total += pts; } };
  for (const f of state.floor) {
    const s = stackInfo(f.items, false);
    if (s.cups >= 2 && f.upright && f.zone) add(`Chồng trên thảm: ${s.cups} cup`, s.cups * POINTS.floor);
  }
  for (const { goal, items } of state.goals) {
    const s = stackInfo(items, true); if (!s.cups) continue;
    stats.goalCups += s.cups;
    let pts = s.cups * POINTS[goal.type], note = `${s.cups} cup`;
    const capColor = goal.type === 'alliance' ? goal.color : goal.type === 'neutral' ? 'red' : null; // 3.1.4, 3.1.5
    if (capColor && s.cap === capColor) { pts += POINTS.cap; stats.caps++; note += ', stack cap'; }
    if (goal.type === 'alliance' && s.cups >= 3 && !s.visible.has(other(goal.color))) { pts *= 2; stats.supers++; note += ', super stack x2'; }
    add(`${goal.name}: ${note}`, pts, goal.id);
  }
  for (const r of state.rollers) if (r.color === 'red') { stats.rollers++; add(`Roller đỏ (${r.name})`, POINTS.roller, r.id); }
  return { total, lines, stats };
}

export function scoreAlliance(state) {
  const side = () => ({ total: 0, lines: [], stats: { supers: 0, caps: 0, rollers: 0, goalCups: 0, allianceGoalCups: 0, parked: 0, bestOwned: 0 } });
  const res = { red: side(), blue: side() };
  const add = (c, label, pts, ref) => { if (pts) { res[c].lines.push({ label, pts, ref }); res[c].total += pts; } };
  for (const f of state.floor) {
    const s = stackInfo(f.items, false);
    if (s.cups >= 2 && f.upright && f.zone) {
      add(f.zone, `Chồng trên thảm: ${s.cups} cup`, s.cups * POINTS.floor);
      res[f.zone].stats.bestOwned = Math.max(res[f.zone].stats.bestOwned, s.cups);
    }
  }
  // Goal liên minh: xét chồng cao điểm nhất trước để giới hạn 2 cap / 2 super có lợi cho đội
  const list = [...state.goals].sort((a, b) => b.items.length - a.items.length);
  for (const { goal, items } of list) {
    const s = stackInfo(items, true); if (!s.cups) continue;
    if (goal.type === 'alliance') {
      const c = goal.color, st = res[c].stats;
      let pts = s.cups * POINTS.alliance, note = `${s.cups} cup`;
      if (s.cap === c && st.caps < 2) { pts += POINTS.cap; st.caps++; note += ', stack cap'; }
      if (s.cups >= 3 && !s.visible.has(other(c)) && st.supers < 2) { pts *= 2; st.supers++; note += ', super stack x2'; }
      st.goalCups += s.cups; st.allianceGoalCups += s.cups; st.bestOwned = Math.max(st.bestOwned, s.cups);
      add(c, `${goal.name}: ${note}`, pts, goal.id);
    } else if (isAlly(s.topPin)) {
      const st = res[s.topPin].stats;
      st.goalCups += s.cups; st.bestOwned = Math.max(st.bestOwned, s.cups);
      add(s.topPin, `${goal.name}: ${s.cups} cup`, s.cups * POINTS[goal.type], goal.id);
    }
  }
  for (const r of state.rollers) if (isAlly(r.color)) { res[r.color].stats.rollers++; add(r.color, `Roller (${r.name})`, POINTS.roller, r.id); }
  for (const c of ['red', 'blue']) {
    const n = Math.min(2, state.parked?.[c] || 0);
    res[c].stats.parked = n; add(c, `${n} robot đỗ tại loader`, n * POINTS.parked);
  }
  return res;
}

// 5.5.1 / 5.5.2 / 5.5.3
export const autonRP = s => s.stats.allianceGoalCups >= 3 && s.stats.rollers >= 1;
export const endgameRP = (s, realParked) => s.stats.bestOwned >= 5 && s.stats.rollers >= 1 && realParked >= 1;
