// Điều hành trận: pha đấu, đồng hồ, trọng tài, kết quả. Mục 3, 4, 5 và 1.6 của manual.
import { HALF, LOADERS, LOADER_D, TIMES, other } from './constants.js';
import { Sim, DT } from './sim.js';
import { pinnacle } from './layout.js';
import { scoreSolo, scoreAlliance, autonRP, endgameRP } from './scoring.js';
import { rectHitsBox } from './robot.js';

export const MATCH_TYPES = {
  free:     { name: 'Tập tự do', slots: 1 },
  solo:     { name: 'Solo Driving', slots: 1, time: TIMES.solo },
  coding:   { name: 'Solo Coding', slots: 1, time: TIMES.solo },
  alliance: { name: 'Alliance', slots: 4 },
};
export const SLOT_INFO = [
  { slot: 'R1', color: 'red',  loader: 'LR1' }, { slot: 'R2', color: 'red',  loader: 'LR2' },
  { slot: 'B1', color: 'blue', loader: 'LB1' }, { slot: 'B2', color: 'blue', loader: 'LB2' },
];

export function startPose(spec, loaderId, away = 0) {
  const l = LOADERS.find(v => v.id === loaderId), back = spec.chassis.l / 2 + (spec.roller.on ? 0.9 : 0) + LOADER_D + 0.05 + away;
  return { x: l.x + l.dir * back, z: l.z, heading: l.dir > 0 ? Math.PI / 2 : -Math.PI / 2 };
}

// Sổ thẻ phạt theo đội, giữ xuyên suốt giải (1.6)
export class FoulBook {
  constructor(data = {}) { this.data = data; }
  add(team, rule, direct) {
    const t = (this.data[team] ??= { rules: {}, reds: 0 }); t.rules[rule] = (t.rules[rule] || 0) + 1;
    const card = direct ? 'red' : ['warning', 'yellow', 'red'][Math.min(2, t.rules[rule] - 1)];
    return card;
  }
  commitReds(teams) { for (const t of teams) this.data[t].reds++; }
}

export class Match {
  // cfg: {type, robots:[{slot, spec, preload:{pin,up,gray}, auton:fn, driver:fn}], autoLoad:{red,blue}, book}
  constructor(cfg, sim = new Sim()) {
    this.sim = sim; this.cfg = cfg; this.type = cfg.type; this.book = cfg.book || new FoulBook();
    sim.reset(); sim.listeners.clear(); this.fouls = []; this.log = []; this.claims = {}; this.listeners = new Set();
    this.noARP = { red: false, blue: false }; this.crossed = { red: new Set(), blue: new Set() };
    this.pins = new Map(); this.flags = new Set(); this.descore = new Map();
    this.players = cfg.robots.map(c => {
      const info = SLOT_INFO.find(s => s.slot === c.slot), p = { pin: 'ally', up: info.color, gray: 'down', ...c.preload }, o = info.color;
      const items = p.pin === 'yy' ? pinnacle(o, 'yellow', 'yellow', p.gray === 'down') : pinnacle(o, p.up, p.up === 'yellow' ? o : 'yellow', p.gray === 'down');
      if (p.pin === 'yy') { const s = sim.supply[o]; s.yy--; s.ally++; } // đổi pin preload với kho (3.2.3)
      sim.supply[o].preload--;
      const robot = sim.addRobot({ spec: c.spec, color: o, slot: c.slot, ...startPose(c.spec, info.loader, cfg.type === 'free' ? c.away : 0), preload: items });
      robot.homeLoader = info.loader; robot.match = this;
      return { ...c, ...info, robot, ctl: null };
    });
    const used = new Set(this.players.map(p => p.slot)); // preload không dùng nhập kho (3.3.4)
    for (const s of SLOT_INFO) if (!used.has(s.slot)) { const k = sim.supply[s.color]; k.cup++; k.ally++; k.preload--; }
    sim.on(e => this._onSim(e));
    this.phase = 'ready'; this.clock = this.type === 'alliance' ? TIMES.auton : MATCH_TYPES[this.type].time ?? 0; this.elapsed = 0;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, d = {}) { for (const f of this.listeners) f({ type, ...d }); }
  say(text, kind = 'info') { const e = { t: this.elapsed, phase: this.phase, text, kind }; this.log.push(e); this.emit('log', e); }

  get live() { return this.phase === 'auton' || this.phase === 'driver'; }
  get total() { return this.type === 'alliance' ? TIMES.driver : MATCH_TYPES[this.type].time; }

  start() {
    if (this.phase === 'ready') { this.phase = 'countdown'; this.count = this.cfg.instant ? 0 : 3; this.emit('phase'); }
    else if (this.phase === 'break') this._begin('driver');
  }
  _begin(phase) {
    this.phase = phase; this.clock = phase === 'auton' ? TIMES.auton : this.type === 'free' ? Infinity : this.total;
    if (this.type === 'coding') this.clock = TIMES.solo;
    for (const p of this.players) {
      p.ctl?.stop?.(); p.robot.stopAuto(); p.robot.enabled = true;
      const mk = (this.type === 'coding' || phase === 'auton') ? p.auton : p.driver; p.ctl = mk ? mk(p.robot, this, phase) : null;
    }
    this.emit('phase'); this.say({ auton: 'Bắt đầu tự động 20 giây', driver: this.type === 'coding' ? 'Bắt đầu Solo Coding' : 'Bắt đầu điều khiển' }[phase], 'phase');
  }
  _halt() { for (const p of this.players) { p.ctl?.stop?.(); p.ctl = null; p.robot.stopAuto(); p.robot.enabled = false; } }

  stop() { if (this.live) { this.say('Dừng trận sớm (3.3.6)', 'phase'); this._halt(); this._settle(); } }

  step() {
    if (this.phase === 'countdown') { this.count -= DT; if (this.count <= 0) this._begin(this.type === 'alliance' ? 'auton' : 'driver'); }
    if (this.live) {
      this.elapsed += DT; if (this.clock !== Infinity) this.clock -= DT;
      for (const p of this.players) { try { p.ctl?.step(DT); } catch (e) { this.say(`${p.slot}: ${e.message}`, 'error'); p.ctl = null; p.robot.setDrive(0, 0); } }
      this._autoLoad(); this._referee();
      if (this.clock <= 0) {
        this.clock = 0; this._halt();
        if (this.phase === 'auton') {
          this.phase = 'break'; this.breakT = 0; const s = scoreAlliance(this.sim.scoringState());
          this.arp = { red: !this.noARP.red && autonRP(s.red), blue: !this.noARP.blue && autonRP(s.blue) };
          this.say(`Hết tự động. ARP: đỏ ${this.arp.red ? 'đạt' : 'không'}, xanh ${this.arp.blue ? 'đạt' : 'không'}`, 'phase'); this.emit('phase');
        } else this._settle();
      }
    } else if (this.phase === 'settle') { this.settleT -= DT; if (this.settleT <= 0) this._finish(); }
    else if (this.phase === 'break') { this.breakT += DT; if (this.cfg.autoResume && this.breakT > this.cfg.autoResume) this._begin('driver'); }
    this.sim.step();
  }
  _settle() { this.phase = 'settle'; this.settleT = 1.2; this.emit('phase'); }

  _autoLoad() { // người chơi đứng ở loader, nạp khi loader trống
    for (const c of ['red', 'blue']) {
      const w = this.cfg.autoLoad?.[c]; if (!w) continue;
      for (const l of LOADERS) if (l.color === c && (this.type !== 'alliance' || this.players.some(p => p.homeLoader === l.id || p.color === c))) {
        const st = this.sim.loaders[l.id]; if (st.asm || st.pending) continue;
        const s = this.sim.supply[c]; if (s.cup < 1) continue;
        const pinKind = s.ally > 0 ? 'ally' : s.yy > 0 ? 'yy' : null; if (pinKind) this.sim.load(l.id, { kind: 'pinnacle', pin: pinKind, up: c }, 1.1);
      }
    }
  }
  load(id, what) { // lệnh nạp của người chơi
    if (!this.live) return 'Chỉ được nạp khi đồng hồ đang chạy (3.3.4, 5.2.3)';
    const l = LOADERS.find(v => v.id === id); if (this.type === 'alliance' && !this.players.some(p => p.color === l.color)) return 'Không có đội ở phía này';
    return this.sim.load(id, what);
  }

  foul(robot, rule, text, { red = false, autonOnly = false, once = '' } = {}) {
    const team = robot.spec.team || robot.slot, key = `${rule}|${robot.slot}|${once}`; if (once && this.flags.has(key)) return; if (once) this.flags.add(key);
    if (this.phase === 'auton') { this.noARP[robot.color] = true; if (!red) { this.fouls.push({ slot: robot.slot, team, rule, text, card: 'auton', color: robot.color }); this.say(`${robot.slot} phạm ${rule} khi tự động: mất quyền nhận ARP. ${text}`, 'foul'); return; } }
    if (autonOnly) return;
    const card = this.type === 'free' ? 'note' : this.book.add(team, rule, red);
    this.fouls.push({ slot: robot.slot, team, rule, text, card, color: robot.color });
    this.say(`${robot.slot}: ${{ warning: 'Cảnh cáo chính thức', yellow: 'Thẻ vàng', red: 'Thẻ đỏ', note: 'Lỗi' }[card]} (${rule}). ${text}`, 'foul');
  }

  _onSim(e) {
    const r = e.robot; if (!r || !this.live) { return; }
    const al = this.type === 'alliance', g = e.goal;
    if (e.type === 'out') this.foul(r, '3.3.3', 'Làm pin/cup văng khỏi sân');
    if (!al || !g) return;
    if (g.type === 'alliance' && g.color !== r.color) this.foul(r, '5.3.5', 'Tác động vào goal liên minh của đối thủ', { red: true });
    else if (g.type !== 'alliance' && (e.type === 'grab' || e.type === 'knock')) {
      if (e.type === 'knock' ? e.count > 1 : e.count > 2) this.foul(r, '5.3.4', `Gỡ ${e.count} vật cùng lúc khỏi goal vùng trung lập`, { red: true });
      else if (e.type === 'grab' && e.count === 2) { /* một pinnacle: hợp lệ */ }
    }
  }

  _referee() {
    if (this.type !== 'alliance') return;
    const endgame = this.phase === 'driver' && this.clock <= TIMES.endgame;
    for (const { robot: r } of this.players) {
      if (this.phase === 'auton' || endgame) {
        const z = this.sim.zoneTouch(r, other(r.color));
        if (z.touch) this.foul(r, this.phase === 'auton' ? '5.3.1' : '5.3.6', `Chạm phần sân đối thủ ${endgame ? 'trong 30 giây cuối' : 'khi tự động'}`, { once: this.phase });
        if (endgame && z.full && !this.crossed[r.color].has(r.slot)) { this.crossed[r.color].add(r.slot); this.say(`${r.slot} vào hẳn vùng đối thủ: liên minh mất điểm đỗ và ERP (5.3.6)`, 'foul'); }
      }
    }
    // 5.3.7: đếm 4 giây cản trở
    if (this.phase === 'driver') for (const a of this.players) for (const v of this.players) {
      if (a.color === v.color) continue; const A = a.robot, V = v.robot, k = a.slot + v.slot, st = this.pins.get(k) || { n: 0, clear: 9, done: false };
      const near = Math.hypot(A.x - V.x, A.z - V.z) < 21, c = V.cmd, c2 = A.cmd;
      const stuck = near && Math.abs(c.f) + Math.abs(c.s) > 0.3 && Math.hypot(V.vf, V.vs) < 3, aStuck = Math.abs(c2.f) + Math.abs(c2.s) > 0.3 && Math.hypot(A.vf, A.vs) < 3;
      if (stuck && !aStuck) { st.n += DT; st.clear = 0; if (st.n > 4 && !st.done) { st.done = true; this.foul(A, '5.3.7', 'Cản trở robot đối thủ quá 4 giây'); } }
      else { st.clear += DT; if (st.clear > 4) { st.n = 0; st.done = false; } }
      this.pins.set(k, st);
    }
  }

  score() {
    const s = this.sim.scoringState(); if (this.type !== 'alliance') return { solo: scoreSolo(s) };
    const real = { ...s.parked }, live = this.phase !== 'settle' && this.phase !== 'ended';
    if (live) s.parked = { red: 0, blue: 0 }; // điểm đỗ chỉ tính lúc hết giờ
    for (const c of ['red', 'blue']) if (this.crossed[c].size) { s.parked[c] = 0; if (!live) s.parked[other(c)] = Math.max(s.parked[other(c)], Math.min(2, real[other(c)] + this.crossed[c].size)); }
    const a = scoreAlliance(s); a.realParked = real; return a;
  }

  _finish() {
    this.phase = 'ended'; const s = this.score(), reds = [...new Set(this.fouls.filter(f => f.card === 'red').map(f => f.slot))];
    this.book.commitReds([...new Set(this.fouls.filter(f => f.card === 'red').map(f => f.team))]);
    if (this.type !== 'alliance') { this.result = { type: this.type, solo: s.solo, fouls: this.fouls, reds }; }
    else {
      const rp = {}; const win = s.red.total === s.blue.total ? null : s.red.total > s.blue.total ? 'red' : 'blue';
      for (const c of ['red', 'blue']) {
        const arp = !!this.arp?.[c], erp = !this.crossed[c].size && endgameRP(s[c], s.realParked[c]);
        rp[c] = { match: win === c ? 2 : win === null ? 1 : 0, arp: +arp, erp: +erp };
      }
      const redC = new Set(reds.map(x => (x[0] === 'R' ? 'red' : 'blue')));
      for (const c of redC) if (!redC.has(other(c))) rp[other(c)].match = 2; // 1.6.3
      const teams = this.players.map(p => { const z = reds.includes(p.slot), q = rp[p.color]; return { slot: p.slot, team: p.spec.team, color: p.color, rp: z ? 0 : q.match + q.arp + q.erp, red: z }; });
      this.result = { type: 'alliance', red: s.red, blue: s.blue, win, rp, teams, fouls: this.fouls, reds };
    }
    this.say('Hết trận, đã chấm điểm', 'phase'); this.emit('phase'); this.emit('result', { result: this.result });
  }
}
