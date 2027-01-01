// Trang dán chương trình: nhận mã Python, C++, tệp dự án VEXcode hoặc khối lệnh, rồi chạy ở pha tự động.
import { el, $, fill, opts, load, save } from './store.js';
import { makeEditor } from './editor.js';
import { openProject, scanDevices, autoMap, guessLang, ROLES, PasteError } from '../lang/project.js';
import { Blockly, toPython, fromXml, migrate, isOld } from '../blocks/blocks.js';
import { tbtn } from './blockpane.js';
const LN = { py: 'Python', cpp: 'C++' }, PH = 'Dán chương trình vào đây (Ctrl+V).\n\nNhận được:\n  • Mã Python hoặc C++ viết cho VEXcode V5\n  • Tệp dự án VEXcode: .v5blocks, .v5python, .v5cpp\n  • Khối lệnh chép từ trang này\n\nCũng có thể kéo tệp thả vào khung này.';
const WHERE = { coding: 'Solo Coding, 75 giây', alliance: 'Tự động Alliance, 20 giây', free: 'Tập tự do, không giới hạn' };
export class Paste {
  constructor(app, pane) {
    this.app = app; this.p = pane; const s = load('paste', {}); this.s = { code: '', lang: 'py', pre: '', from: '', notes: [], own: null, where: 'coding', pick: 'auto', maps: {}, ...s }; if (!(this.s.where in WHERE)) this.s.where = 'coding';
    pane.classList.add('code', 'paste'); const file = el('input', { type: 'file', accept: '.v5blocks,.v5python,.v5cpp,.py,.cpp,.h,.txt,.json,.xml', hidden: true, onchange: () => { if (file.files[0]) this.file(file.files[0]); file.value = ''; } }); file.type = 'file'; const box = this.box = el('div', { class: 'ed' });
    this.lang = el('select', { 'aria-label': 'Ngôn ngữ' }); opts(this.lang, [['auto', 'Tự nhận ngôn ngữ'], ['py', 'Python'], ['cpp', 'C++']], this.s.pick); this.lang.onchange = () => { this.s.pick = this.lang.value; this.typed(true); };
    this.info = el('div', { class: 'info', role: 'status' }); this.opt = el('div', { class: 'popt' }); this.ports = el('div', { class: 'ports' });
    fill(pane, el('div', { class: 'tool' }, tbtn('paste', 'Dán', () => this.clip(), { title: 'Lấy nội dung từ bộ nhớ tạm' }), tbtn('file', 'Mở tệp', () => file.click()), file, this.lang, tbtn('trash', 'Xóa', () => { this.ed.set(''); this.ed.view.focus(); }), el('span', { class: 'sp' }), tbtn('auto', 'Chạy tự động', () => this.run(), { class: 'pri' }), tbtn('stop', 'Dừng', () => app.stopCode())), this.info, box, el('div', { class: 'pset' }, this.opt, this.ports), app.consoleBox('paste'));
    this.ed = makeEditor(box, this.s.lang, this.s.code, () => this.typed(), app.api('py'), { placeholder: PH, label: 'Chương trình dán vào', onPaste: t => this.take(t, '', true) }); app.ed.paste = this.ed;
    box.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); box.classList.add('drop'); } }); box.addEventListener('dragleave', () => box.classList.remove('drop')); box.addEventListener('drop', e => { box.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); e.stopPropagation(); this.file(f); } }, true);
    this.opts(); this.refresh();
  }
  ready() { return !!this.ed.get().trim(); }
  keep() { const { code, ...o } = this.s; save('paste', { ...o, code: code.length < 4e5 ? code : '' }); }
  async clip() { let t; try { t = await navigator.clipboard.readText(); } catch { this.ed.view.focus(); this.app.toast('Trình duyệt không cho đọc bộ nhớ tạm. Hãy bấm vào khung rồi nhấn Ctrl+V'); return; } if (!t.trim()) this.app.toast('Bộ nhớ tạm đang trống'); else if (!this.take(t)) { this.ed.set(t); this.ed.view.focus(); } }
  async file(f) { if (f.size > 3e6) { this.msg('Tệp quá lớn (trên 3 MB).'); return; } const t = await f.text(); if (!this.take(t, f.name)) { this.ed.set(t); } this.app.show('paste'); }
  msg(t) { this.bad = t; fill(this.info, el('b', { class: 'bad', text: t })); }
  // Nhận nội dung mới. Trả về true nếu đã tự đưa vào khung (tệp dự án, khối, hoặc cả chương trình).
  take(text, name = '', typed = false) {
    const t = text.trim(), whole = !this.ready() || (this.ed.sel() >= this.ed.get().length - 1), project = t[0] === '{' || /^(<\?xml|<xml|```)/i.test(t) || !!name; if (typed && !project && !whole) return false; // dán thêm một đoạn vào mã đang có
    let o; try { o = openProject(text, name); if (o.own) { const w = new Blockly.Workspace(); try { if (isOld(o.own)) o.own = migrate(o.own).state; Blockly.serialization.workspaces.load(o.own, w); const g = toPython(w); o.code = g.code; o.notes.push(...g.notes); if (g.skipped) o.notes.push(`${g.skipped} nhóm khối chưa nối vào khối sự kiện nên không chạy`); } catch { throw new PasteError('Khối lệnh này bị hỏng hoặc không phải của trang này.'); } finally { w.dispose(); } } }
    catch (e) { if (!(e instanceof PasteError)) console.error(e); const m = e instanceof PasteError ? e.message : 'Không đọc được nội dung này.'; this.lock = true; if (typed && !project) { this.lock = false; this.msg(m); return false; } this.lock = false; this.msg(m); return typed || /\{|</.test(t[0]); }
    Object.assign(this.s, { lang: o.lang, pre: o.pre || '', from: o.from, notes: o.notes, own: o.own || null, vex: o.xml && !fromXml(o.xml).missing.length ? { xml: o.xml, cfg: o.cfg } : null, file: name }); this.s.pick = 'auto'; this.lang.value = 'auto'; this.lock = true; this.ed.setLang(o.lang); this.ed.set(o.code); this.lock = false; this.s.code = o.code; this.app.con.paste.replaceChildren(); this.refresh(); this.ed.top(); return true;
  }
  typed(force) {
    if (this.lock) return; this.s.code = this.ed.get(); clearTimeout(this.tt); const f = () => { const s = this.s; if (!s.code.trim()) Object.assign(s, { pre: '', from: '', notes: [], own: null, vex: null, file: '' }); const l = s.pick !== 'auto' ? s.pick : s.from && !force ? s.lang : guessLang(s.code); if (l !== s.lang) { s.lang = l; this.ed.setLang(l); } this.refresh(); }; if (force) f(); else this.tt = setTimeout(f, 250);
  }
  spec() { return this.app.spec(this.app.cfg.slots.R1.robot); }
  devs() { try { return scanDevices(this.s.pre + '\n' + this.s.code, this.s.lang); } catch (e) { console.error(e); return []; } }
  map() { // ghép tự động rồi chồng phần người dùng đã sửa
    const m = autoMap(this.devs(), this.spec()); if (!m) return null; for (const g of ['ports', 'tri']) for (const k in m[g]) { const u = this.s.maps[g + k]; if (u) Object.assign(m[g][k], u.to && u.to !== m[g][k].to ? { to: u.to, rev: u.to === 'driveR' } : {}, { flip: !!u.flip }); } return m;
  }
  refresh() {
    const s = this.s, has = !!s.code.trim(), d = this.devs(), m = this.map(); this.bad = null;
    fill(this.info, has ? [el('b', { text: `${s.from || LN[s.lang]}${s.file ? `: ${s.file}` : ''}` }), /VEXcode|trang này/.test(s.from) && /[Kk]hối/.test(s.from) ? el('span', { text: 'đã đổi sang Python tương đương để chạy' }) : null, s.own || s.vex ? el('button', { class: 'sm', text: 'Mở trong khung khối', onclick: () => { this.app.show('block'); this.app.blk.open(JSON.stringify(s.own || { workspace: s.vex.xml, robotConfig: s.vex.cfg }), s.file); } }) : null, ...s.notes.map(n => el('span', { class: 'wn', text: n }))] : el('span', { text: 'Chưa có chương trình.' }));
    if (has && !s.from) try { openProject(s.code); } catch (e) { if (e instanceof PasteError) this.msg(e.message); }
    const sp = this.spec(), ok = r => r === 'none' || ['arm', 'claw', 'driveL', 'driveR'].includes(r) || (r === 'wrist' ? sp.claw.wrist : sp.roller.on), row = (g, k, x, label) => { const z = el('select', { 'aria-label': `Bộ phận cho ${label}` }); opts(z, Object.entries(ROLES).filter(([r]) => (g === 'tri' ? ['claw', 'none'].includes(r) : ok(r))), x.to); z.onchange = () => { s.maps[g + k] = { ...s.maps[g + k], to: z.value }; this.refresh(); }; return el('tr', {}, el('td', { text: label }), el('td', {}, z), el('td', {}, x.to === 'none' ? null : el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: x.flip, 'aria-label': `Đảo chiều ${label}`, onchange: e => { s.maps[g + k] = { ...s.maps[g + k], flip: e.target.checked }; this.keep(); } }), 'đảo'))); };
    const open = this.ports.querySelector('details')?.open; fill(this.ports, has && m ? el('details', { open }, el('summary', { text: `Ghép ${d.length} thiết bị trong mã với robot này${d.some(x => (x.port ? m.ports[x.port] : m.tri[x.tri])?.to === 'none') ? ' (có thiết bị không dùng)' : ''}` }), el('p', { class: 'note', text: 'Cổng trong mã khác cổng của robot mô phỏng nên trang đã ghép theo tên thiết bị. Nếu robot chạy sai, sửa ở đây.' }), el('table', {}, el('tbody', {}, d.map(x => (x.port ? row('ports', x.port, m.ports[x.port], `${x.name} (cổng ${x.port})`) : row('tri', x.tri, m.tri[x.tri], `${x.name} (ngõ ${x.tri.toUpperCase()})`))))), Object.keys(s.maps).length ? el('button', { class: 'sm', text: 'Ghép lại tự động', onclick: () => { s.maps = {}; this.refresh(); } }) : null) : null);
    this.keep();
  }
  opts() {
    const a = this.app, c = a.cfg, s = this.s, sel = (l, list, v, f) => { const z = el('select'); opts(z, list, v); z.onchange = () => f(z.value); return el('label', { class: 'fld' }, el('span', { text: l }), z); };
    fill(this.opt, sel('Chạy ở', Object.entries(WHERE), s.where, v => { s.where = v; this.keep(); this.opts(); }), sel('Robot', a.robotOpts(), c.slots.R1.robot, v => { a.edit(q => { q.slots.R1.robot = v; }); this.refresh(); }), s.where === 'free' ? sel('Vị trí xuất phát', [['0', 'Sát loader, đúng luật'], ['24', 'Cách loader 24 inch']], String(c.away || 0), v => { c.away = +v; save('cfg', c); }) : null);
  }
  run() {
    clearTimeout(this.tt); if (!this.ready()) { this.msg('Chưa có gì để chạy. Hãy dán chương trình vào khung bên dưới.'); this.ed.view.focus(); return; } const s = this.s; s.code = this.ed.get(); if (!s.from) { const l = s.pick !== 'auto' ? s.pick : guessLang(s.code); s.lang = l; this.ed.setLang(l); }
    try { const o = openProject(s.code); if (o.kind !== s.lang && !s.from && o.kind !== 'py' && o.kind !== 'cpp') this.take(s.code); } catch (e) { this.msg(e.message); return; } this.refresh(); this.app.runAuto('paste', s.where);
  }
  source() { const s = this.s; return { code: this.ed.get(), lang: s.lang, pre: s.pre, map: this.map() }; }
}
