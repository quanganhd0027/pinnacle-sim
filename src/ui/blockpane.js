// Khung khối lệnh, bố cục theo VEXcode V5: cột nhóm khối, hộp khối luôn mở, nút chạy và bảng thiết bị.
import { el, $, fill, load, save } from './store.js';
import { Blockly, COLOR, GROUPS, toPython, toolbox, setLang, setDevices, getDevices, BLOCK_SAMPLES, fromXml, blocksFile, simOnly, migrate, isOld } from '../blocks/blocks.js';
import { portMap } from '../lang/vexapi.js';
import { autoMap, scanDevices, ROLES } from '../lang/project.js';
import { askText, askYes, askBlock } from './dialog.js';
const S = Blockly.serialization;
export const icon = (d, w = 18) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: w, height: w, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) s.setAttribute(k, v); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
export const IC = { play: 'M5 3l12 7-12 7z', auto: 'M11 2L4 11h5l-1 7 8-10h-5z', stop: 'M4 4h12v12H4z', undo: 'M7 4L3 8l4 4M3 8h9a5 5 0 010 10H8', redo: 'M13 4l4 4-4 4M17 8H8a5 5 0 000 10h4', file: 'M4 2h8l4 4v12H4zM12 2v4h4', code: 'M7 5l-5 5 5 5M13 5l5 5-5 5', dev: 'M3 6h14v10H3zM6 6V3M10 6V3M14 6V3M6 12h.01M10 12h.01M14 12h.01', hide: 'M12 4l-6 6 6 6', show: 'M8 4l6 6-6 6', paste: 'M6 4H4v14h12V4h-2M7 2h6v4H7z', trash: 'M3 5h14M8 5V3h4v2M5 5l1 13h8l1-13' };
export const tbtn = (ic, text, onclick, o = {}) => el('button', { onclick, ...o }, icon(IC[ic]), el('span', { text }));
// Menu "Tệp"
export function fileMenu(items) { const d = el('details', { class: 'fm' }, el('summary', {}, icon(IC.file), el('span', { text: 'Tệp' })), el('div', { class: 'fmi' }, items.map(i => (!i ? el('hr') : typeof i === 'string' ? el('p', { text: i }) : el('button', { text: i[0], onclick: () => { d.open = false; i[1](); } }))))); document.addEventListener('pointerdown', e => { if (d.open && !d.contains(e.target)) d.open = false; }, true); d.addEventListener('keydown', e => { if (e.key === 'Escape' && d.open) { d.open = false; e.stopPropagation(); e.preventDefault(); d.firstChild.focus(); } }); return d; }
export function download(app, text, name) { if (window.self !== window.top) { app.copy(text, `Trang này đang chạy trong khung nên không tải tệp được. Đã chép nội dung tệp ${name}`); return; } const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); app.toast(`Đã lưu ${name}. Mở được bằng VEXcode V5`); }
// Bảng thiết bị của robot
export function devPanel(app, nameOf) {
  const sp = app.spec(app.cfg.slots.R1.robot), pm = portMap(sp); return [el('h3', { text: 'Thiết bị trên robot' }), el('p', { class: 'note', text: sp.name }), el('ul', { class: 'devs' }, Object.entries(pm).map(([p, x]) => el('li', {}, el('b', { text: p }), el('span', { text: nameOf?.(x, +p) || x.name }))))];
}
export class BlockPane {
  constructor(app, pane) {
    this.app = app; this.p = pane; pane.classList.add('code', 'blocks'); this.lang = load('blang', 'vi'); setLang(this.lang);
    const inp = this.inp = el('input', { type: 'file', accept: '.v5blocks,.json,.xml,.txt', hidden: true, onchange: () => { const f = inp.files[0]; inp.value = ''; if (f) f.text().then(t => this.open(t, f.name)); } }); inp.type = 'file';
    this.menuBox = el('div', { class: 'fmw' }); this.code = el('pre', { id: 'pycode', hidden: true }); this.dev = el('div', { class: 'devp', hidden: true }); this.strip = el('div', { class: 'strip', role: 'group', 'aria-label': 'Nhóm khối' });
    const tg = (b, e, f) => { e.hidden = !e.hidden; b.setAttribute('aria-expanded', !e.hidden); if (!e.hidden) f(); this.size(); }; const cb = tbtn('code', 'Mã', () => tg(cb, this.code, () => this.showCode()), { title: 'Xem mã Python tương ứng', 'aria-expanded': 'false' }), db = tbtn('dev', 'Thiết bị', () => tg(db, this.dev, () => this.devices()), { title: 'Cổng và tên thiết bị của robot', 'aria-expanded': 'false' });
    fill(pane, el('div', { class: 'tool' }, this.menuBox, tbtn('undo', 'Hoàn tác', () => this.ws.undo(false)), tbtn('redo', 'Làm lại', () => this.ws.undo(true)), el('span', { class: 'sp' }), tbtn('play', 'Chạy', () => this.start(), { class: 'pri', title: 'Chạy "khi bắt đầu" và "khi đến phần lái tay"' }), tbtn('auto', 'Chạy tự động', () => this.auto(), { title: 'Chạy "khi bắt đầu" và "khi đến phần tự động"' }), tbtn('stop', 'Dừng', () => app.stopCode()), cb, db), inp, el('div', { class: 'ed' }, this.strip, el('div', { id: 'blk' }), this.code, this.dev), app.consoleBox('block'));
    const hid = pane.hidden; pane.hidden = false; this.inject(); pane.hidden = hid; this.menu(); this.restore(); new ResizeObserver(() => this.size()).observe(pane.querySelector('.ed'));
    pane.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); }); pane.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); f.text().then(t => this.open(t, f.name)); } });
  }
  inject() {
    Blockly.dialog.setPrompt((m, v, cb) => askText(m, v).then(cb)); Blockly.dialog.setConfirm((m, cb) => askYes('Xác nhận', m, 'Đồng ý').then(r => cb(!!r))); Blockly.dialog.setAlert((m, cb) => { this.app.toast(m); cb?.(); });
    if (!Blockly.ContextMenuRegistry.registry.getItem('suakhoi')) Blockly.ContextMenuRegistry.registry.register({ id: 'suakhoi', weight: 0, displayText: 'Sửa khối tự tạo', preconditionFn: s => (/^procedures_/.test(s.block?.type) && !s.block.isInFlyout ? 'enabled' : 'hidden'), callback: s => this.editBlock(s.block), scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK });
    const th = Blockly.Theme.defineTheme('pin', { name: 'pin', base: Blockly.Themes.Zelos, fontStyle: { family: '"Roboto Variable", Roboto, Arial', size: 12, weight: '700' }, componentStyles: { flyoutBackgroundColour: '#f6f7f9', flyoutOpacity: 1, scrollbarOpacity: 0.5 }, startHats: false });
    const ws = this.ws = Blockly.inject('blk', { toolbox: toolbox(), renderer: 'zelos', theme: th, trashcan: false, sounds: false, media: 'data:,', zoom: { controls: false, wheel: true, startScale: 0.72, maxScale: 1.6, minScale: 0.35 }, move: { scrollbars: true, drag: true, wheel: true } }), fly = this.fly = ws.getFlyout();
    fly.autoClose = false; const gw = fly.getWidth.bind(fly); fly.getWidth = () => (this.shut ? 0 : gw()); const mm = ws.getMetricsManager(), fm = mm.getFlyoutMetrics.bind(mm); mm.getFlyoutMetrics = o => { const r = fm(o); return innerWidth < 700 ? { ...r, width: 0 } : r; }; // màn hình hẹp: hộp khối phủ lên khung, không đẩy khung
     this.shut = load('flyshut', innerWidth < 700); ws.registerButtonCallback('mkvar', () => askText('Tên biến mới', 'bien').then(n => { if (n) { if (ws.getVariableMap().getVariable(n, '')) this.app.toast('Đã có biến này'); else ws.getVariableMap().createVariable(n, ''); this.refill(); } }));
    ws.registerButtonCallback('mkevent', () => askText('Tên sự kiện mới', 'su_kien').then(n => { if (n) { ws.getVariableMap().getVariable(n, 'broadcast_msg') || ws.getVariableMap().createVariable(n, 'broadcast_msg'); this.app.toast('Đã tạo. Chọn sự kiện trong ô của khối "phát tin" hoặc "khi nhận tin"'); } })); ws.registerButtonCallback('mkblock', () => this.editBlock());
    ws.addChangeListener(e => { if (e.type === Blockly.Events.BLOCK_CREATE && innerWidth < 700 && !this.shut && !this.busy && this.ws.isDragging()) this.toggle(true, true);
      if (/^var_/.test(e.type) || (/create|delete|change/.test(e.type) && /procedures_definition/.test(JSON.stringify(e.json || e.oldJson || '')))) this.refill(); if (e.isUiEvent) return; clearTimeout(this.bt); this.bt = setTimeout(() => { this.keep(); if (!this.code.hidden) this.showCode(); }, 300); });
    fly.getWorkspace().addChangeListener(e => { if (e.type === Blockly.Events.VIEWPORT_CHANGE) this.mark(); }); this.cats(); if (this.shut) this.toggle(true, true);
  }
  // ---- hộp khối ----
  cats() {
    const items = toolbox(this.ws).contents.filter(c => c.gi !== undefined).map(c => c.gi); fill(this.strip, el('div', { class: 'cats' }, items.map(i => { const [c, en, vi] = GROUPS[i]; return el('button', { 'data-g': i, onclick: () => this.goto(i) }, el('i', { style: `background:${COLOR[c]}` }), this.lang === 'vi' ? vi : en); })), this.tog = el('button', { class: 'tg', title: 'Ẩn hoặc hiện hộp khối', onclick: () => this.toggle(!this.shut) })); this.togIcon(); this.mark();
  }
  togIcon() { fill(this.tog, icon(IC[this.shut ? 'show' : 'hide'])); this.tog.setAttribute('aria-label', this.shut ? 'Hiện hộp khối' : 'Ẩn hộp khối'); }
  heads() { const w = (this.lang === 'vi' ? 2 : 1), want = new Set(GROUPS.map(g => g[w])); const o = {}; let last = -1; for (const c of this.fly.getContents()) { const e = c.getElement?.() || c; if (!e.isLabel?.()) continue; const t = e.getButtonText?.(); if (!want.has(t)) continue; const i = GROUPS.findIndex((g, k) => k > last && g[w] === t); if (i >= 0) { o[i] = e.getPosition().y; last = i; } } return o; }
  goto(i) { if (this.shut) this.toggle(false); const y = this.heads()[i], w = this.fly.getWorkspace(); if (y === undefined) return; w.scrollbar?.setY(Math.max(0, (y - 8) * w.scale)); this.mark(i); }
  mark(f) { const w = this.fly?.getWorkspace(); if (!w || !this.strip.firstChild) return; let k = f; if (k === undefined) { const top = -w.scrollY / w.scale + 30, h = this.heads(); k = Object.keys(h)[0]; for (const i in h) if (h[i] <= top) k = i; } for (const b of this.strip.querySelectorAll('[data-g]')) { const on = !this.shut && b.dataset.g === String(k); if (on && !b.classList.contains('on')) { const c = b.parentElement; if (b.offsetTop < c.scrollTop + c.offsetTop) c.scrollTop = b.offsetTop - c.offsetTop; else if (b.offsetTop + b.offsetHeight > c.scrollTop + c.offsetTop + c.clientHeight) c.scrollTop = b.offsetTop - c.offsetTop + b.offsetHeight - c.clientHeight; } b.classList.toggle('on', on); } }
  toggle(shut, quiet) { this.shut = shut; this.fly.setVisible(!shut); if (!quiet) save('flyshut', shut); this.togIcon(); this.ws.resize(); this.mark(); }
  refill() { clearTimeout(this.rt); this.rt = setTimeout(() => { const w = this.fly.getWorkspace(), y = -w.scrollY; this.ws.updateToolbox(toolbox(this.ws)); if (this.shut) this.fly.setVisible(false); else w.scrollbar?.setY(y); }, 30); }
  // Đưa khối trên cùng bên trái về góc nhìn
  home() { const b = this.ws.getBlocksBoundingBox(), s = this.ws.scale; this.ws.scroll(20 - b.left * s, 20 - b.top * s); }
  size() { Blockly.svgResize(this.ws); }
  async editBlock(b) { const old = b?.p, p = await askBlock(old); if (!p) return; Blockly.Events.setGroup(true); if (old) { for (const x of this.ws.getAllBlocks(false)) if (x.p?.proccode === old.proccode) { x.p = p; x.build(); } for (const x of this.ws.getAllBlocks(false)) if (/^argument_reporter/.test(x.type)) { const i = old.argumentnames.indexOf(x.getFieldValue('VALUE')), k = p.argumentids.indexOf(old.argumentids[i]); if (k >= 0) x.setFieldValue(p.argumentnames[k], 'VALUE'); } } else { const m = this.ws.getBlocksBoundingBox(), n = S.blocks.append({ type: 'procedures_definition', extraState: p, x: m.left, y: m.bottom + 50 }, this.ws, { recordUndo: true }); this.ws.centerOnBlock(n.id); } Blockly.Events.setGroup(false); this.refill(); }
  // ---- chương trình ----
  state() { return S.workspaces.save(this.ws); }
  keep() { save('blocks2', { state: this.state(), cfg: getDevices().cfg }); }
  put(state, cfg = null) { setDevices(cfg); this.busy = true; Blockly.Events.setGroup(true); try { this.ws.clear(); S.workspaces.load(state, this.ws, { recordUndo: true }); } finally { Blockly.Events.setGroup(false); this.busy = false; } this.refill(); this.cats(); this.home(); setTimeout(() => this.home(), 80); if (!this.dev.hidden) this.devices(); }
  restore() {
    const a = load('blocks2', null), o = a ? null : load('blocks', null); try { if (a) return this.put(a.state, a.cfg); if (isOld(o)) { const m = migrate(o); this.put(m.state); if (m.missing.length) this.app.toast('Vài khối của bản trước không còn nên đã bỏ ra'); return; } } catch (e) { console.error(e); } this.put(BLOCK_SAMPLES[0].data);
  }
  gen() { const g = toPython(this.ws); this.map = g.map; return g; }
  portsMap(code) { return getDevices().cfg ? autoMap(scanDevices(code, 'py'), this.app.spec(this.app.cfg.slots.R1.robot)) : null; }
  say(g) { for (const n of g.notes) this.app.out('block', n + '\n'); if (g.skipped) this.app.out('block', `${g.skipped} cụm khối chưa nối vào khối sự kiện nên không chạy.\n`); }
  has(t) { return this.ws.getBlocksByType(t, false).length > 0; }
  start() { if (this.has('v5_events_when_autonomous') && !this.has('v5_events_when_driver') && !this.has('v5_events_when_started')) { this.auto(); return; } const g = this.gen(); this.app.runCode('block'); this.say(g); }
  auto() { const g = this.gen(); this.app.runAuto('block'); this.say(g); if (this.has('v5_events_when_driver') && !this.has('v5_events_when_autonomous') && !this.has('v5_events_when_started')) this.app.out('block', 'Chưa có khối "khi đến phần tự động" nên robot đứng yên.\n'); }
  showCode() { this.code.textContent = this.gen().code; }
  hl(n, err) { let id = null; if (n) for (let k = n; k > 0 && !id; k--) id = this.map?.[k] || null; if (id === this.on && !err) return; this.on = id; this.ws.highlightBlock(id); }
  open(text, name = '') {
    const a = this.app; let j = null; try { j = JSON.parse(text); } catch { /* không phải JSON */ } const xml = j?.workspace || (/^\s*<(\?xml|xml)/i.test(text) ? text : null);
    try { if (j?.blocks?.blocks) { const m = isOld(j) ? migrate(j) : { state: j }; this.put(m.state); a.show('block'); a.toast('Đã mở khối'); return; } if (typeof xml === 'string') { const r = fromXml(xml); let c = j?.robotConfig || j?.rconfig || []; if (typeof c === 'string') c = JSON.parse(c || '[]'); if (!r.missing.length) { this.put(r.state, c); a.show('block'); a.toast(`Đã mở ${name || 'dự án'}`); return; } a.paste.take(text, name); a.show('paste'); a.toast(`Khung khối chưa có ${r.missing.length} loại khối trong tệp này nên mở dạng mã để chạy`); return; } } catch (e) { console.error(e); a.toast('Không mở được tệp này'); return; }
    a.paste.take(text, name); a.show('paste');
  }
  async saveFile() { const n = simOnly(this.ws); if (n && !(await askYes('Lưu cho VEXcode', `Có ${n} khối nhóm "Mô phỏng" chỉ chạy ở trang này. VEXcode V5 sẽ không mở được tệp có những khối đó. Vẫn lưu để dùng lại ở trang này?`, 'Vẫn lưu'))) return; download(this.app, blocksFile(this.ws), 'pinnacle.v5blocks'); }
  menu() {
    const a = this.app, L = l => { this.lang = l; save('blang', l); const s = this.state(), c = getDevices().cfg; setLang(l); this.put(s, c); this.menu(); };
    fill(this.menuBox, fileMenu([['Dự án khối mới', () => { this.put({ blocks: { languageVersion: 0, blocks: [{ type: 'v5_events_when_started', x: 40, y: 40 }] } }); a.toast('Bấm Hoàn tác để lấy lại khối cũ'); }], ['Mở tệp .v5blocks', () => this.inp.click()], ['Lưu tệp .v5blocks', () => this.saveFile()], ['Chép toàn bộ khối', () => a.copy(JSON.stringify(this.state()), 'Đã chép khối. Dán vào trang Dán code để dùng lại')], null, 'Mở ví dụ', ...BLOCK_SAMPLES.map(s => [s.name, () => { this.put(s.data); a.toast('Bấm Hoàn tác để lấy lại khối cũ'); }]), null, [this.lang === 'vi' ? 'Chữ trên khối: đổi sang tiếng Anh' : 'Chữ trên khối: đổi sang tiếng Việt', () => L(this.lang === 'vi' ? 'en' : 'vi')]]));
  }
  devices() {
    const { cfg, names } = getDevices(), a = this.app; if (!cfg) { const by = Object.fromEntries(Object.entries(names).map(([k, d]) => [d.n, k])); fill(this.dev, devPanel(a, (x, p) => by[x.name] || Object.keys(names).find(k => names[k].port?.length === 1 && names[k].port[0] === p))); return; }
    const m = this.portsMap(this.gen().code); fill(this.dev, el('h3', { text: 'Thiết bị trong dự án' }), el('ul', { class: 'devs' }, cfg.map(d => el('li', {}, el('b', { text: (d.port || []).filter(Boolean).join(', ') || '–' }), el('span', { text: d.name }), el('small', { text: [...new Set((d.port || []).map(p => ROLES[m?.ports[p]?.to]).filter(Boolean))].join(', ') })))), el('button', { class: 'sm', text: 'Dùng thiết bị của robot mô phỏng', onclick: () => { const s = this.state(); this.put(s); a.toast('Hãy chọn lại tên motor trong các khối'); } }));
  }
}
