// Menu chính: danh sách bên trái, phần cài đặt của mục đang chọn ở giữa, sân 3D thật phía sau.
import { el, $, fill, opts } from './store.js';
import { MATCH_TYPES } from '../core/match.js';
import { inspect, LIFTS, DRIVES } from '../core/spec.js';
const ITEMS = [
  ['Vào sân', [['free', 'Tập tự do', 'không tính giờ'], ['solo', 'Solo Driving', '75 giây'], ['coding', 'Solo Coding', '75 giây'], ['alliance', 'Alliance 2 đấu 2', '20 + 120 giây']]],
  ['Lập trình', [['path', 'Vẽ đường đi', 'chấm điểm trên sân'], ['paste', 'Dán code chạy tự động', 'khối, Python, C++'], ['block', 'Khối lệnh kéo thả', ''], ['py', 'Viết Python', ''], ['cpp', 'Viết C++', '']]],
  ['Khác', [['robot', 'Xưởng robot', 'tự tạo robot'], ['rules', 'Luật và cách tính điểm', '']]],
];
const ABOUT = {
  free: 'Sân mở, không giới hạn giờ và không có thẻ phạt. Hợp để làm quen với robot hoặc thử chương trình.',
  solo: 'Một robot tự ghi điểm trong 75 giây bằng lái tay. Kết quả tốt nhất được lưu lại.',
  coding: 'Một robot ghi điểm trong 75 giây, chỉ chạy bằng chương trình. Không được lái tay.',
  alliance: 'Hai liên minh, mỗi bên hai robot: 20 giây tự động rồi 120 giây điều khiển. Bạn giữ vị trí R1, ba robot còn lại do AI lái và đổi được ở thẻ Trận đấu.',
};
export const HASH = { 'duong-di': 'path', 'dan-code': 'paste', khoi: 'block', python: 'py', cpp: 'cpp', robot: 'robot', luat: 'rules', san: 'match' };
export class Menu {
  constructor(app) { this.app = app; this.root = $('#menu'); app.view.inset = () => { return !this.isOpen || innerWidth <= 860 ? 0 : $('#mnav').getBoundingClientRect().right; }; this.sel = null; $('#menuBtn').onclick = () => this.open(); addEventListener('keydown', e => this.key(e)); }
  get isOpen() { return !this.root.hidden; }
  key(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || $('#res').open) return; if (this.isOpen) { if (this.sel && matchMedia('(max-width:860px)').matches) this.pick(null); else if (this.entered) this.close(); return; }
    if (e.target.closest?.('.cm-editor,.blocklySvg,.blocklyWidgetDiv,.blocklyDropDownDiv,input,select,textarea') || document.querySelector('.blocklyDropDownDiv[style*="display: block"]')) return; this.open();
  }
  open() { const a = this.app; this.cam = a.view.camName; this.root.hidden = false; for (const s of ['#bar', '#main']) $(s).inert = true; document.body.classList.add('menu'); this.pick(null); a.view.ctl.autoRotateSpeed = 0.35; a.view.ctl.autoRotate = !matchMedia('(prefers-reduced-motion:reduce)').matches && a.tab !== 'robot'; if (a.tab === 'robot') a.view.setMode('field'); requestAnimationFrame(() => a.view.size()); (this.root.querySelector('.go') || this.root.querySelector('nav button')).focus({ preventScroll: true }); }
  close() { const a = this.app; this.entered = true; this.root.hidden = true; for (const s of ['#bar', '#main']) $(s).inert = false; document.body.classList.remove('menu'); a.view.ctl.autoRotate = false; a.view.bots(null); if (this.cam && this.cam !== 'free') a.view.setCam(this.cam); a.camUI(); a.last = performance.now(); requestAnimationFrame(() => a.view.refit()); }
  to(tab) { this.close(); this.app.show(tab); }
  pick(k) {
    this.sel = k; this.root.classList.toggle('sel', !!k); const a = this.app, m = a.m, live = this.entered && m && m.phase !== 'ready' && m.phase !== 'ended';
    fill($('#mnav'), el('div', { class: 'ttl' }, el('h1', { id: 'menuT', text: 'Pinnacle Sim' }), el('p', { text: 'Mô phỏng sân RECF Achieve: Pinnacle' })),
      this.entered ? el('button', { class: 'go back', onclick: () => this.close() }, el('b', { text: live ? 'Tiếp tục trận đang chơi' : 'Trở lại sân' }), el('span', { text: 'Esc' })) : null,
      ITEMS.map(([h, l]) => el('div', { class: 'grp' }, el('h2', { text: h }), l.map(([id, n, s]) => el('button', { class: id === k ? 'on' : '', 'data-m': id, ...(id in ABOUT ? { 'aria-expanded': String(id === k) } : {}), onclick: () => (id in ABOUT ? this.pick(id === k ? null : id) : this.to(id)) }, el('b', { text: n }), s ? el('span', { text: s }) : null)))),
      el('p', { class: 'ft', text: 'Bản không chính thức, làm theo Game Manual v4.0.' }));
    const p = $('#mset'); p.hidden = !k; if (!k && a.view.tiles) a.view.bots(null); requestAnimationFrame(() => a.view.size()); if (k) { this.setup(p, k); p.querySelector('h2').focus({ preventScroll: true }); }
  }
  setup(p, k) {
    const a = this.app, c = a.cfg, q = c.slots.R1, was = c.type, S = a.SRC, name = `mr-${k}`; if (!a.shop.get(q.robot)) q.robot = 'dr4b'; let robot = q.robot;
    const all = a.shop.list(), shots = [], now = el('b', { text: all.find(r => r.id === robot).name });
    const list = el('div', { class: 'bots', role: 'radiogroup', 'aria-label': 'Chọn robot' }, all.map(r => { const cv = el('canvas', { 'aria-hidden': 'true' }); shots.push({ spec: r, cv }); return el('label', { class: 'bot', style: `--a:${r.accent}` }, el('input', { type: 'radio', name, value: r.id, checked: r.id === robot, onchange: () => { robot = r.id; now.textContent = r.name; } }), cv, el('span', { class: 'bt' }, el('b', { text: r.name }), el('small', { text: inspect(r).ok ? r.desc || 'Robot bạn tạo' : 'Chưa đạt kiểm định. Mở Xưởng robot để sửa.' }), el('span', { class: 'bs' }, el('span', { text: LIFTS[r.lift.type].name.replace(/ \(.*/, '') }), el('span', { text: `Nâng ${r.lift.hmax} inch` }), el('span', { text: DRIVES[r.drive.type].name.replace(/ \(.*/, '') })))); }),
      el('button', { class: 'bot new', onclick: () => this.to('robot') }, el('b', { text: 'Tự tạo robot' }), el('small', { text: 'Chọn khung, bánh, cơ cấu nâng và kẹp trong Xưởng robot. Robot đã lưu sẽ hiện ở đây.' })));
    const sel = (label, l, v) => { const s = el('select'); opts(s, l.map(x => [x, S[x]]), l.includes(v) ? v : l[0]); return [el('label', { class: 'fld' }, el('span', { text: label }), s), s]; }; let F = [], au, dr;
    const code = ['paste', 'block', 'py', 'cpp'], progs = ['path', ...code]; if (k === 'free') F = [[, dr] = sel('Điều khiển bằng', ['manual', 'ai', ...progs], q.driver)]; else if (k === 'solo') F = [[, dr] = sel('Điều khiển bằng', ['manual', 'ai'], q.driver)]; else if (k === 'coding') F = [[, au] = sel('Chương trình', ['ai', ...progs], q.auton)]; else F = [[, au] = sel('20 giây tự động', ['ai', ...progs, 'none'], q.auton), [, dr] = sel('120 giây điều khiển', ['manual', 'ai', ...code], q.driver)];
    void was; fill(p, el('button', { class: 'bk', text: 'Quay lại menu', onclick: () => this.pick(null) }), el('h2', { tabIndex: -1, text: MATCH_TYPES[k].name }), el('p', { text: ABOUT[k] }), list,
      el('div', { class: 'act' }, el('p', { class: 'now' }, el('span', { text: 'Robot đã chọn' }), now), F.map(x => x[0]), el('button', { class: 'pri big', text: 'Bắt đầu', onclick: () => {
        q.robot = robot; if (dr) q.driver = dr.value; if (au) q.auton = au.value; c.type = k; if (dr?.value === 'manual') for (const s in c.slots) if (s !== 'R1' && c.slots[s].driver === 'manual') c.slots[s].driver = 'ai'; a.autoSrc = null; this.cam = dr?.value === 'manual' && matchMedia('(min-width:861px)').matches && this.cam === 'audience' ? 'audience' : this.cam;
        const use = [au?.value, dr?.value], need = use.includes('paste') && !a.paste.ready() ? 'paste' : use.includes('path') && !a.path.pts.length ? 'path' : null; this.to(need || 'match'); a.rebuild(); if (need) a.toast(need === 'path' ? 'Hãy chấm vài điểm trên sân trước, rồi bấm Chạy thử' : 'Hãy dán chương trình trước, rồi bấm Chạy tự động'); else { a.m.start(); $('#cv').focus({ preventScroll: true }); }
      } }))); a.view.bots(shots);
  }
}
