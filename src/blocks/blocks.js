// Khối lệnh kiểu VEXcode V5: định nghĩa khối, đọc và ghi tệp .v5blocks, sinh mã Python.
import * as BB from 'blockly/core';
import * as libraryBlocks from 'blockly/blocks';
import * as ViM from 'blockly/msg/vi';
import * as EnM from 'blockly/msg/en';
import { COLOR, FIELD, DEVICE, FLIP, DEF, SIM, GROUPS } from './defs.js';
import { vexBlocksToPython, deviceCode } from '../lang/vexblocks.js';
import { parseXml } from '../lang/xml.js';
const mod = m => m.setLocale ? m : m[['default'][0]], Blockly = mod(BB); void libraryBlocks; // Node đặt thư viện trong default
export { Blockly, COLOR, GROUPS };

// ---- thiết bị ----
const D = (n, k, port, type) => ({ n, k, port, type });
export const SIM_DEVICES = { Drivetrain: D('drivetrain', 'smartdrive', [1, 2, 11, 12, null], 'Drivetrain'), ArmMotor: D('arm_motor', 'motor', [5], 'Motor'), ClawMotor: D('claw_motor', 'motor', [6], 'Motor'), WristMotor: D('wrist_motor', 'motor', [7], 'Motor'), RollerMotor: D('roller_motor', 'motor', [8], 'Motor'), Controller1: D('controller_1', 'controller', [], 'Controller'), Inertial10: D('inertial_sensor', 'inertial', [10], 'Inertial'), GPS16: D('gps_sensor', 'gps', [16], 'GPS'), Distance17: D('distance_sensor', 'distance', [17], 'Distance'), Optical18: D('optical_sensor', 'optical', [18], 'Optical'), AIVision19: D('ai_vision', 'aivision', [19], 'AIVision') };
let names = SIM_DEVICES, cfg = null, lang = 'vi';
export const setDevices = c => { cfg = c?.length ? c : null; names = cfg ? { ...deviceCode(cfg).names } : SIM_DEVICES; if (cfg && !Object.values(names).some(d => d.k === 'controller')) names.Controller1 = { n: 'controller_1', k: 'controller' }; };
export const getDevices = () => ({ cfg, names });
const devOf = kind => Object.keys(names).filter(n => names[n].k?.startsWith(kind));

// ---- kiểu ô riêng ----
class FieldFlip extends Blockly.Field { // mũi tên "và không chờ"
  constructor(o) { super('false'); this.words = o.text; this.SERIALIZABLE = true; this.CURSOR = 'pointer'; }
  static fromJson(o) { return new FieldFlip(o); }
  initView() { this.createTextElement_(); }
  doClassValidation_(v) { return String(v) === 'true' ? 'true' : 'false'; }
  getText_() { return this.value_ === 'true' ? `${this.words}  ◀\uFE0E` : ' ▶\uFE0E '; }
  showEditor_() { this.setValue(this.value_ === 'true' ? 'false' : 'true'); }
}
class FieldDevice extends Blockly.FieldDropdown {
  constructor(o) { super(function () { const l = devOf(o.kind), v = this?.value_; return (v && !l.includes(v) ? [v, ...l] : l.length ? l : ['?']).map(x => [x, x]); }); }
  static fromJson(o) { return new FieldDevice(o); }
  doClassValidation_(v) { return v ?? null; }
  getText_() { return String(this.value_ ?? ''); }
}
class FieldAct extends Blockly.Field { // nút + và − của khối if
  constructor(t, f) { super(t); this.f = f; this.SERIALIZABLE = false; this.CURSOR = 'pointer'; }
  initView() { this.createTextElement_(); } showEditor_() { this.f(this.getSourceBlock()); }
}
for (const [k, c] of [['field_flip', FieldFlip], ['field_device', FieldDevice]]) if (!Blockly.registry.hasItem(Blockly.registry.Type.FIELD, k)) Blockly.fieldRegistry.register(k, c);

// ---- định nghĩa khối ----
const SHADOW = {}; // loại khối -> giá trị có sẵn cho từng ô
const STYLE = Object.fromEntries(Object.entries(COLOR).map(([k, c]) => [k, c]));
function parse(msg, type) {
  const args = [], out = []; for (const m of msg.matchAll(/%([A-Z_a-z0-9]+)(@\w+)?(?:=("[^"]*"|-?[\d.]+)|(\?)|(#))?|\{(\w+)\}|[^%{]+|%/g)) {
    const [t, n, sub, def, bool, note, body] = m; if (body) { args.push({ type: 'input_dummy' }); out.push(`%${args.length}`); args.push({ type: 'input_statement', name: body }); } else if (!n) { out.push(t === '%' ? '%%' : t); continue; }
    else if (def !== undefined) { const txt = def[0] === '"'; (SHADOW[type] ??= {})[n] = txt ? { type: 'text', fields: { TEXT: def.slice(1, -1) } } : { type: 'math_number', fields: { NUM: +def } }; args.push({ type: 'input_value', name: n }); }
    else if (note) { (SHADOW[type] ??= {})[n] = { type: 'comment_text', fields: { comment: lang === 'vi' ? 'ghi chú' : 'comment' } }; args.push({ type: 'input_value', name: n }); }
    else if (bool) args.push({ type: 'input_value', name: n, check: 'Boolean' }); else if (DEVICE[n]) args.push({ type: 'field_device', name: n, kind: DEVICE[n] }); else if (FLIP[n]) args.push({ type: 'field_flip', name: n, text: FLIP[n][lang === 'vi' ? 1 : 0] });
    else if (n === 'VARIABLE') args.push({ type: 'field_variable', name: n, variable: 'myVariable' }); else if (n === 'BROADCAST_OPTION') args.push({ type: 'field_variable', name: n, variable: 'my_event', variableTypes: ['broadcast_msg'], defaultType: 'broadcast_msg' });
    else { const o = FIELD[n + (sub || '')] || FIELD[n]; args.push({ type: 'field_dropdown', name: n, options: o.map(x => [x[lang === 'vi' ? 1 : 0], x[2]]) }); } out.push(`%${args.length}`);
  } return { message0: out.join('').trim(), args0: args };
}
const KIND = { hat: { nextStatement: null, hat: 'cap' }, st: { previousStatement: null, nextStatement: null }, end: { previousStatement: null }, num: { output: 'Number', outputShape: 2 }, str: { output: 'String', outputShape: 2 }, bool: { output: 'Boolean', outputShape: 1 } };
const T = (en, vi) => (lang === 'vi' ? vi : en), label = (b, t) => b.appendDummyInput().appendField(t);
export function setLang(l) {
  lang = l; Blockly.setLocale(l === 'vi' ? ViM : EnM); const def = (k, o) => { delete Blockly.Blocks[k]; Blockly.Blocks[k] = o; };
  for (const [type, [kind, c, en, vi]] of Object.entries(DEF)) { if (kind === 'if') continue; const j = { type, ...parse(l === 'vi' && vi ? vi : en, type), colour: STYLE[c], inputsInline: true, ...KIND[kind] }; if (type === 'v5_variables_variable') j.output = null; def(type, { init() { this.jsonInit(j); } }); }
  def('v5_control_if_elseif_else', { n: 2, init() { this.setColour(COLOR.control); this.setPreviousStatement(true); this.setNextStatement(true); this.setInputsInline(true); this.build(); }, saveExtraState() { return { branches: this.n }; }, loadExtraState(s) { this.n = Math.max(1, +s.branches || 2); this.build(); },
    build() { const keep = {}; for (const i of [...this.inputList]) { const t = i.connection?.targetBlock(); if (t) { keep[i.name] = t; i.connection.disconnect(); } this.removeInput(i.name); } for (let i = 1; i <= this.n; i++) { this.appendValueInput('CONDITION' + i).setCheck('Boolean').appendField(i > 1 ? T('else if', 'nếu không thì nếu') : T('if', 'nếu')); this.appendDummyInput('T' + i).appendField(T('then', 'thì')); this.appendStatementInput('SUBSTACK' + i); } const e = this.appendDummyInput('E').appendField(T('else', 'nếu không')); const step = d => b => { const o = b.saveExtraState(); b.n = Math.max(1, b.n + d); b.build(); Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(b, 'mutation', null, JSON.stringify(o), JSON.stringify(b.saveExtraState()))); }; if (this.n > 1) e.appendField(new FieldAct(' − ', step(-1))); e.appendField(new FieldAct(' + ', step(1))); this.appendStatementInput('SUBSTACK_ELSE'); for (const k in keep) { const c = this.getInput(k)?.connection; if (c) c.connect(keep[k].outputConnection || keep[k].previousConnection); } } });
  def('math_number_string', { init() { this.jsonInit({ message0: '%1', args0: [{ type: 'field_input', name: 'NUM', text: '0' }], output: null, outputShape: 2, colour: '#4ad367' }); } });
  def('comment_text', { init() { this.jsonInit({ message0: '%1', args0: [{ type: 'field_input', name: 'comment', text: '' }], output: null, outputShape: 3, colour: '#c6c6c6' }); } });
  for (const [k, ck] of [['number', 'Number'], ['boolean', 'Boolean'], ['string', 'String']]) def('argument_reporter_' + k, { init() { this.jsonInit({ message0: '%1', args0: [{ type: 'field_label_serializable', name: 'VALUE', text: 'a' }], output: ck, outputShape: k === 'boolean' ? 1 : 2, colour: COLOR.func }); } });
  const proc = { p: null, saveExtraState() { return this.p; }, loadExtraState(s) { this.p = s; this.build(); } };
  def('procedures_definition', { ...proc, init() { this.setColour(COLOR.func); this.hat = 'cap'; this.setNextStatement(true); this.p = { proccode: 'block', argumentids: [], argumentnames: [] }; this.build(); }, build() { for (const i of [...this.inputList]) this.removeInput(i.name); const d = this.appendDummyInput('H').appendField(T('define', 'định nghĩa')); let i = 0; for (const w of words(this.p.proccode)) d.appendField(w[0] === '%' ? `(${this.p.argumentnames[i++] ?? '?'})` : w); } });
  def('procedures_call', { ...proc, init() { this.setColour(COLOR.func); this.setPreviousStatement(true); this.setNextStatement(true); this.setInputsInline(true); this.p = { proccode: 'block', argumentids: [], argumentnames: [] }; this.build(); }, build() { const keep = {}; for (const i of [...this.inputList]) { const t = i.connection?.targetBlock(); if (t) { keep[i.name] = t; i.connection.disconnect(); } this.removeInput(i.name); } let i = 0, k = 0; for (const w of words(this.p.proccode)) { if (w[0] !== '%') { this.appendDummyInput('L' + k++).appendField(w); continue; } const id = this.p.argumentids[i++], v = this.appendValueInput(id); if (w === '%b') v.setCheck('Boolean'); else v.connection.setShadowState(w === '%s' ? { type: 'text', fields: { TEXT: '' } } : { type: 'math_number', fields: { NUM: 1 } }); } for (const n in keep) { const c = this.getInput(n)?.connection; if (c && !keep[n].isShadow()) c.connect(keep[n].outputConnection); else if (keep[n] && !keep[n].isDisposed()) keep[n].dispose(); } } });
}
const words = p => String(p).split(/(%[nbs])/).map(x => x.trim()).filter(Boolean);
setLang('vi');

// ---- trạng thái khung khối <-> cây XML của VEXcode ----
const isStat = n => /^(SUBSTACK|custom_block)/.test(n), N = (tag, at = {}, kids = [], text = '') => ({ tag, at, kids, text });
// Loại ô số VEXcode dùng cho từng ô; sai loại thì nó làm rơi ô và hỏng cả dự án
const whole = /^v5_(screen_(set_cursor|clear_row|draw_\w+|set_pen_width)|controller_(set_cursor|clear_row)|control_repeat)$/;
const shadowType = (t, k) => (whole.test(t) || (t === 'v5_operator_round' && k === 'DECIMAL') ? 'math_whole_number' : t === 'v5_control_wait' ? 'math_positive_number' : t === 'v5_events_when_timer' ? 'math_positive_number_only' : /^v5_(operator_(comparison|convert)|variables_set_variable)$/.test(t) ? 'math_number_string' : 'math_number');
export function toTree(state) {
  const vars = state.variables || [], byId = Object.fromEntries(vars.map(v => [v.id, v])); const extra = [];
  const field = (k, v) => { if (v && typeof v === 'object') { let x = byId[v.id] || vars.find(q => q.name === v.name); if (!x) { x = { id: v.id || 'v' + v.name, name: v.name || 'myVariable', type: v.type || (k === 'BROADCAST_OPTION' ? 'broadcast_msg' : '') }; vars.includes(x) || extra.push(x); byId[x.id] = x; } return N('field', { name: k, id: x.id, ...(x.type ? { variabletype: x.type } : {}) }, [], x.name); } return N('field', { name: k }, [], String(v)); };
  const node = (b, tag = 'block') => {
    const n = N(tag, { type: b.type, id: b.id, ...(b.x !== undefined ? { x: Math.round(b.x), y: Math.round(b.y) } : {}), ...(b.disabledReasons?.length || b.enabled === false ? { disabled: 'true' } : {}) }), e = b.extraState, mut = () => ({ proccode: e.proccode, argumentids: JSON.stringify(e.argumentids), ...(b.type === 'procedures_definition' ? { argumentnames: JSON.stringify(e.argumentnames), argumentdefaults: JSON.stringify(words(e.proccode).filter(w => w[0] === '%').map(w => (w === '%b' ? 'false' : w === '%s' ? '' : 1))) } : {}), warp: 'false' });
    if (b.type === 'procedures_definition') n.kids.push(N('statement', { name: 'custom_block' }, [N('shadow', { type: 'procedures_prototype' }, [N('mutation', mut())])])); else if (b.type === 'procedures_call') n.kids.push(N('mutation', mut())); else if (e?.branches) n.kids.push(N('mutation', { branches: String(e.branches) }));
    for (const k in b.fields || {}) n.kids.push(field(k, b.fields[k])); for (const k in b.inputs || {}) { const i = b.inputs[k], kids = []; if (i.shadow) kids.push(node(i.shadow.type === 'math_number' ? { ...i.shadow, type: shadowType(b.type, k) } : i.shadow, 'shadow')); if (i.block) kids.push(node(i.block)); n.kids.push(N(isStat(k) ? 'statement' : 'value', { name: k }, kids)); } if (b.next?.block) n.kids.push(N('next', {}, [node(b.next.block)])); return n;
  };
  const tops = (state.blocks?.blocks || []).map(b => node(b)); const cm = (state.workspaceComments || []).map(c => N('comment', { id: c.id, x: Math.round(c.x || 0), y: Math.round(c.y || 0), h: Math.round(c.height || 100), w: Math.round(c.width || 200) }, [], c.text || ''));
  return N('xml', { xmlns: 'https://developers.google.com/blockly/xml' }, [N('variables', {}, [...vars, ...extra].map(v => N('variable', { ...(v.type ? { type: v.type } : {}), id: v.id }, [], v.name))), ...cm, ...tops]);
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
export const xmlText = n => `<${n.tag}${Object.entries(n.at).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${esc(n.text || '')}${n.kids.map(xmlText).join('')}</${n.tag}>`;
// Tên khối trong các bản VEXcode cũ
const LOOKS = { print: 'print', set_cursor: 'set_cursor', clear_all_rows: 'clear_all_rows', clear_row: 'clear_row', next_row: 'cursor_next_row', set_cursor_to_next_row: 'cursor_next_row' };
function rename(n) {
  const f = k => n.kids.find(c => c.tag === 'field' && c.at.name === k), m = /^v5_looks_(\w+)$/.exec(n.at.type || ''); if (/^v5_drivetrain_(stop|stop_driving|stop_drive)$/.test(n.at.type)) n.at.type = 'v5_motion_stop_driving';
  if (m && LOOKS[m[1]]) { const t = f('TARGET')?.text || 'Brain', k = LOOKS[m[1]]; if (/console/i.test(t)) n.at.type = { print: 'v5_console_print', clear_all_rows: 'v5_console_clear', cursor_next_row: 'v5_console_next_row' }[k] || n.at.type; else if (/brain/i.test(t)) n.at.type = 'v5_screen_' + k; else { n.at.type = 'v5_controller_' + k; n.kids.push(N('field', { name: 'CONTROLLER' }, [], t)); } }
}
// Đọc XML của VEXcode. missing: các khối mà khung này chưa có.
export function fromXml(xml) {
  const root = parseXml(xml), X = root.kids.find(k => k.tag === 'xml') || root, vars = [], missing = new Set(), cms = []; let uid = 0;
  for (const g of X.kids.filter(k => k.tag === 'variables')) for (const v of g.kids) vars.push({ name: v.text, id: v.at.id || 'v' + uid++, ...(v.at.type ? { type: v.at.type } : {}) }); const list = s => { try { return JSON.parse(s || '[]'); } catch { return []; } }, TY = t => t.replace(/\[.*$/, '');
  const conv = (n, sh) => {
    rename(n); let type = TY(n.at.type || ''); const o = { type }, inputs = {}, fields = {}; if (!sh && n.at.id) o.id = n.at.id; if (n.at.x !== undefined) { o.x = +n.at.x; o.y = +n.at.y; } if (n.at.disabled === 'true') o.disabledReasons = ['MANUALLY_DISABLED'];
    if (sh && !Blockly.Blocks[type]) { const v = n.kids.find(k => k.tag === 'field')?.text ?? '0'; if (/bool/.test(type)) return null; return v.trim() !== '' && Number.isFinite(+v) ? { type: 'math_number', fields: { NUM: +v } } : { type: 'text', fields: { TEXT: v } }; } if (!Blockly.Blocks[type]) { missing.add(type); return null; }
    for (const k of n.kids) {
      if (k.tag === 'mutation') o.extraState = k.at.proccode !== undefined ? { proccode: k.at.proccode, argumentids: list(k.at.argumentids), argumentnames: list(k.at.argumentnames) } : { branches: +k.at.branches || 2 };
      else if (k.tag === 'field') { if (k.at.name === 'VARIABLE' || k.at.name === 'BROADCAST_OPTION') { const ty = k.at.variabletype || (k.at.name === 'BROADCAST_OPTION' ? 'broadcast_msg' : ''); let v = vars.find(q => q.id === k.at.id) || vars.find(q => q.name === k.text && (q.type || '') === ty); if (!v) vars.push(v = { name: k.text, id: k.at.id || 'v' + uid++, ...(ty ? { type: ty } : {}) }); if (k.at.name === 'BROADCAST_OPTION') v.type = 'broadcast_msg'; fields[k.at.name] = { id: v.id }; } else fields[k.at.name] = k.text; }
      else if (k.tag === 'statement' && k.at.name === 'custom_block') { const m = k.kids[0]?.kids.find(q => q.tag === 'mutation')?.at || {}; o.extraState = { proccode: m.proccode || 'block', argumentids: list(m.argumentids), argumentnames: list(m.argumentnames) }; }
      else if (k.tag === 'value' || k.tag === 'statement') { const i = {}; for (const c of k.kids) { const r = conv(c, c.tag === 'shadow'); if (r) i[c.tag === 'shadow' ? 'shadow' : 'block'] = r; } if (i.shadow || i.block) inputs[k.at.name] = i; }
      else if (k.tag === 'next') { const c = k.kids.find(q => q.tag === 'block'); const r = c && conv(c); if (r) o.next = { block: r }; }
    } const ok = DEF[type] ? new Set([...(DEF[type][2] + DEF[type][3]).matchAll(/%([A-Z_a-z0-9]+)/g)].map(m => m[1])) : null; for (const f in fields) if (!ok || ok.has(f)) (o.fields ??= {})[f] = fields[f]; if (Object.keys(inputs).length) o.inputs = inputs; return o;
  };
  const blocks = []; for (const k of X.kids) { if (k.tag === 'block') { const b = conv(k); if (b) blocks.push(b); } if (k.tag === 'comment') cms.push({ text: k.text, x: +k.at.x || 0, y: +k.at.y || 0, width: +k.at.w || 200, height: +k.at.h || 100, id: k.at.id || 'c' + uid++ }); }
  return { state: { blocks: { languageVersion: 0, blocks }, variables: vars, ...(cms.length ? { workspaceComments: cms } : {}) }, missing: [...missing] };
}
export function toPython(ws, useCfg = true) {
  const tree = toTree(Blockly.serialization.workspaces.save(ws)), r = vexBlocksToPython(tree, cfg, { ext: SIM, ...(cfg && useCfg ? {} : { names }) });
  return { code: r.code || 'from vex import *\n', map: r.map || {}, skipped: r.loose || 0, notes: r.code ? r.notes.filter(n => !/cụm khối/.test(n)) : [] };
}
// Tệp dự án VEXcode V5. Báo lỗi nếu có khối chỉ dùng được trong mô phỏng.
export const simOnly = ws => ws.getAllBlocks(false).filter(b => b.type.startsWith('sim_')).length;
const CTL = { left: '', leftDir: 'false', right: '', rightDir: 'false', upDown: '', upDownDir: 'false', xB: '', xBDir: 'false', drive: 'none', id: 'primary' };
const AIV = { colors: [], codes: [], tags: true, AIObjects: true, AIObjectModel: [], aiModelDropDownValue: 18 }; // 18: mô hình pin và cup mùa 2026-27
// Trong VEXcode, truyền động phải kèm cảm biến Inertial (cổng 10) thì mới dùng được các khối hướng. Khối Inertial riêng, nếu có dùng, nằm ở cổng 9.
export function simConfig(motors = 4, gyro = false) {
  const set = { Drivetrain: { type: motors >= 4 ? '4-motor' : '2-motor', wheelSize: '4 in', gearRatio: '1:1', direction: 'fwd', gyroType: 'inertial', width: '295', unit: 'mm', wheelbase: '40', wheelbaseUnit: 'mm', xOffset: '0', xOffsetUnit: 'mm', yOffset: '0', yOffsetUnit: 'mm', thetaOffset: '0', gear: 'ratio18_1' }, Motor: { reversed: 'false', fwd: 'forward', rev: 'reverse', gear: 'ratio18_1' }, Controller: CTL, AIVision: { config: JSON.stringify(AIV), id: 'partner' } }; // VEXcode không mở được dự án nếu AI Vision thiếu config
  return Object.entries(SIM_DEVICES).filter(([, d]) => gyro || d.type !== 'Inertial').map(([name, d]) => ({ port: d.type === 'Drivetrain' ? (motors < 4 ? [1, 11, 10] : [1, 2, 11, 12, 10]) : d.type === 'Inertial' ? [9] : d.port, name, customName: true, deviceType: d.type, deviceClass: d.k, setting: set[d.type] || { id: 'partner' } }));
}
const SHELL = { hardwareTarget: 'brain', slot: 0, platform: 'V5', sdkVersion: '20240802.15.00.00', appVersion: '4.68.1', fileFormat: '2.0.0', targetBrainGen: 'First', v5Sounds: [], v5SoundsEnabled: false, aiVisionSettings: AIV };
const pack = o => JSON.stringify(Object.fromEntries(Object.entries({ ...SHELL, ...o }).map(([k, v]) => [k, v])));
export const blocksFile = ws => pack({ mode: 'Blocks', workspace: xmlText(toTree(Blockly.serialization.workspaces.save(ws))), robotConfig: cfg || simConfig(4, ws.getAllBlocks(false).some(b => b.getField('GYRO'))) });
export const textFile = (code, l) => pack({ mode: 'Text', textContent: code, textLanguage: l === 'cpp' ? 'cpp' : 'python', robotConfig: [] });

// ---- hộp khối ----
export const blockItem = t => ({ kind: 'block', type: t, ...(SHADOW[t] ? { inputs: Object.fromEntries(Object.entries(SHADOW[t]).map(([k, s]) => [k, { shadow: s }])) } : {}), ...(t === 'v5_drivetrain_turn_to_heading' ? {} : {}) });
export function toolbox(ws) {
  const out = [], need = t => { const m = /%(MOTOR|VISION|DISTANCE|GPS|GYRO|OPTICAL)\b/.exec(DEF[t]?.[2] || ''); return !m || devOf(DEVICE[m[1]]).length > 0; }, lb = (text, cls) => ({ kind: 'label', text, 'web-class': cls });
  GROUPS.forEach(([, en, vi, subs], gi) => { const items = []; for (const [se, sv, types] of subs) { const l = []; for (const t of types) { if (t === '*vars') { l.push({ kind: 'button', text: T('Make a Variable', 'Tạo biến'), callbackKey: 'mkvar' }, ...(ws?.getVariableMap().getVariablesOfType('') || []).map(v => ({ kind: 'block', type: 'v5_variables_variable', fields: { VARIABLE: { id: v.getId() } } })), ...(ws?.getVariableMap().getVariablesOfType('').length ? [blockItem('v5_variables_set_variable'), blockItem('v5_variables_change_variable')] : [])); } else if (t === '*func') { l.push({ kind: 'button', text: T('Make a Block', 'Tạo khối'), callbackKey: 'mkblock' }); for (const b of ws?.getBlocksByType('procedures_definition', true) || []) { l.push({ kind: 'block', type: 'procedures_call', extraState: b.p }); let i = 0; for (const w of words(b.p.proccode)) if (w[0] === '%') l.push({ kind: 'block', type: 'argument_reporter_' + { n: 'number', b: 'boolean', s: 'string' }[w[1]], fields: { VALUE: b.p.argumentnames[i++] } }); } } else if (need(t)) l.push(blockItem(t)); } if (l.length) { if (se === 'Events' && en === 'Logic') l.push({ kind: 'button', text: T('New event', 'Tạo sự kiện'), callbackKey: 'mkevent' }); items.push(...(T(se, sv) ? [lb(T(se, sv), 'flysub')] : []), ...l); } } if (items.length) out.push({ ...lb(T(en, vi), 'flyhead'), gi }, ...items); });
  return { kind: 'flyoutToolbox', contents: out };
}

// ---- chương trình mẫu ----
const num = n => ({ shadow: { type: 'math_number', fields: { NUM: n } } }), chain = l => l.reduceRight((n, b) => ({ ...b, ...(n ? { next: { block: n } } : {}) }), null);
const B = (type, fields = {}, vals = {}, stmts = {}) => ({ type, fields, inputs: { ...Object.fromEntries(Object.entries(vals).map(([k, n]) => [k, typeof n === 'number' ? num(n) : { ...(SHADOW[type]?.[k] ? { shadow: SHADOW[type][k] } : {}), block: n }])), ...Object.fromEntries(Object.entries(stmts).map(([k, l]) => [k, { block: chain(l) }])) } });
const AT = [[30, 30], [490, 30], [30, 270], [30, 400]], prog = (...l) => ({ blocks: { languageVersion: 0, blocks: l.map((x, i) => ({ ...x, x: AT[i][0], y: AT[i][1] })) } }), C1 = { CONTROLLER: 'Controller1' }, axis = a => B('v5_sensing_position_of_controller', { ...C1, AXIS: 'Axis' + a }), btn = b => B('v5_sensing_pressing_controller', { ...C1, BUTTON: 'Button' + b }), arm = { MOTOR: 'ArmMotor' };
export const BLOCK_SAMPLES = [
  { id: 'score', name: 'Ghi điểm với pinnacle', data: prog(chain([B('v5_events_when_started'), B('v5_drivetrain_set_drive_velocity', { UNITS: 'pct' }, { VELOCITY: 80 }), B('sim_score', { GOAL: 'R1' }), B('v5_control_repeat', {}, { TIMES: 3 }, { SUBSTACK: [B('sim_load', { OBJECT: 'pinnacle', LOADER: 'LR1' }), B('sim_fetch', { LOADER: 'LR1' }), B('sim_score', { GOAL: 'C' }), B('sim_load', { OBJECT: 'pinnacle', LOADER: 'LR2' }), B('sim_fetch', { LOADER: 'LR2' }), B('sim_score', { GOAL: 'R1' })] }), B('sim_roller', { ROLLER: 'RZ' }), B('v5_screen_print', {}, { DATA: B('sim_points') })])) },
  { id: 'square', name: 'Chạy hình vuông', data: prog(chain([B('v5_events_when_started'), B('sim_lift', {}, { V: 8 }), B('sim_goto', {}, { X: -30, Y: 16 }), B('v5_drivetrain_set_drive_velocity', { UNITS: 'pct' }, { VELOCITY: 60 }), B('v5_drivetrain_turn_to_heading', {}, { HEADING: 0 }), B('v5_control_repeat', {}, { TIMES: 4 }, { SUBSTACK: [B('v5_drivetrain_drive_for', { DIRECTION: 'fwd', UNITS: 'mm' }, { AMOUNT: 350 }), B('v5_drivetrain_turn_for', { TURNDIRECTION: 'right' }, { AMOUNT: 90 })] }), B('v5_motion_stop_driving')])) },
  { id: 'driver', name: 'Mẫu thi đấu: tự động và lái tay', data: prog(chain([B('v5_events_when_autonomous'), B('v5_drivetrain_set_drive_velocity', { UNITS: 'pct' }, { VELOCITY: 50 }), B('v5_drivetrain_drive_for', { DIRECTION: 'fwd', UNITS: 'mm' }, { AMOUNT: 300 }), B('v5_drivetrain_turn_for', { TURNDIRECTION: 'right' }, { AMOUNT: 90 })]), chain([B('v5_events_when_driver'), B('v5_control_forever', {}, {}, { SUBSTACK: [B('sim_arcade', {}, { F: axis(3), T: axis(1) }), B('v5_control_if_then_else', {}, { CONDITION: btn('R1') }, { SUBSTACK: [B('v5_motion_spin', { ...arm, DIRECTION: 'fwd' })], SUBSTACK2: [B('v5_control_if_then_else', {}, { CONDITION: btn('R2') }, { SUBSTACK: [B('v5_motion_spin', { ...arm, DIRECTION: 'rev' })], SUBSTACK2: [B('v5_motion_stop_motor', arm)] })] })] })]), chain([B('v5_events_when_controller_button', { ...C1, BUTTON: 'ButtonL1', EVENTTYPE: 'pressed' }), B('sim_claw', { CLAW: 'grab' })]), chain([B('v5_events_when_controller_button', { ...C1, BUTTON: 'ButtonL2', EVENTTYPE: 'pressed' }), B('sim_claw', { CLAW: 'release' })])) },
];

// ---- chuyển khối lưu từ bản cũ của trang ----
const dir = { FORWARD: 'fwd', REVERSE: 'rev' }, u = { INCHES: 'in', MM: 'mm' }, mot = { arm_motor: 'ArmMotor', claw_motor: 'ClawMotor', wrist_motor: 'WristMotor', roller_motor: 'RollerMotor' }, dw = x => (x === 'False' ? 'true' : 'false'), M = x => ({ MOTOR: mot[x.M] });
const OLD = {
  ev_start: ['v5_events_when_started'], ev_button: ['v5_events_when_controller_button', x => ({ ...C1, BUTTON: 'Button' + x.B, EVENTTYPE: 'pressed' })], ev_msg: ['v5_events_when_broadcasted', x => ({ BROADCAST_OPTION: { name: x.N, type: 'broadcast_msg' } })], ev_send: ['v5_events_broadcast', x => ({ BROADCAST_OPTION: { name: x.N, type: 'broadcast_msg' } })],
  dr_drive: ['v5_drivetrain_drive', x => ({ DIRECTION: dir[x.DIR] })], dr_for: ['v5_drivetrain_drive_for', x => ({ DIRECTION: dir[x.DIR], UNITS: u[x.UNIT], anddontwait_mutator: dw(x.W) }), { V: 'AMOUNT' }], dr_turn: ['v5_drivetrain_turn', x => ({ TURNDIRECTION: x.DIR.toLowerCase() })], dr_turnfor: ['v5_drivetrain_turn_for', x => ({ TURNDIRECTION: x.DIR.toLowerCase(), anddontwait_mutator: dw(x.W) }), { V: 'AMOUNT' }], dr_head: ['v5_drivetrain_turn_to_heading', x => ({ anddontwait_mutator: dw(x.W) }), { V: 'HEADING' }], dr_strafe: ['sim_strafe', x => ({ TURNDIRECTION: x.DIR.toLowerCase() })], dr_arcade: ['sim_arcade'], dr_stop: ['v5_motion_stop_driving'], dr_vel: ['v5_drivetrain_set_drive_velocity', 0, { V: 'VELOCITY' }], dr_tvel: ['v5_drivetrain_set_turn_velocity', 0, { V: 'VELOCITY' }], dr_sethead: ['v5_drivetrain_set_drive_heading', 0, { V: 'HEADING' }],
  me_lift: ['sim_lift', x => ({ anddontwait_mutator: dw(x.W) })], me_claw: ['sim_claw', x => ({ CLAW: x.A })], me_spin: ['v5_motion_spin', x => ({ ...M(x), DIRECTION: dir[x.DIR] })], me_for: ['v5_motion_spin_for', x => ({ ...M(x), DIRECTION: dir[x.DIR], anddontwait_mutator: dw(x.W) }), { V: 'AMOUNT' }], me_to: ['v5_motion_spin_to_position', x => ({ ...M(x), anddontwait_mutator: dw(x.W) }), { V: 'AMOUNT' }], me_stop: ['v5_motion_stop_motor', M], me_vel: ['v5_motion_set_motor_velocity', M, { V: 'VELOCITY' }], me_pos: ['v5_sensing_position_of_motor', M],
  he_load: ['sim_load', x => ({ OBJECT: x.K, LOADER: x.L })], he_fetch: ['sim_fetch', x => ({ LOADER: x.L })], he_score: ['sim_score', x => ({ GOAL: x.G })], he_up: ['sim_up', x => ({ UP: x.C.toLowerCase() })], he_roll: ['sim_roller', x => ({ ROLLER: x.R })], he_go: ['sim_goto'], he_reach: ['sim_reach'], he_face: ['sim_face'], he_park: ['sim_park'],
  co_wait: ['v5_control_wait', 0, { V: 'DURATION' }], co_until: ['v5_control_wait_until', 0, { C: 'CONDITION' }], co_repeat: ['v5_control_repeat', 0, { V: 'TIMES', DO: 'SUBSTACK' }], co_forever: ['v5_control_forever', 0, { DO: 'SUBSTACK' }], co_while: [x => (x.M ? 'v5_control_repeat_until' : 'v5_control_while'), 0, { C: 'CONDITION', DO: 'SUBSTACK' }], co_if: ['v5_control_if_then', 0, { C: 'CONDITION', DO: 'SUBSTACK' }], co_ifelse: ['v5_control_if_then_else', 0, { C: 'CONDITION', DO: 'SUBSTACK', E: 'SUBSTACK2' }], co_break: ['v5_control_break'], co_stop: ['v5_control_stop_project'],
  se_hold: ['sim_holding'], se_head: ['v5_sensing_drive_heading'], se_rot: ['v5_sensing_drive_rotation'], se_gps: ['v5_sensing_gps_position', x => ({ GPS: 'GPS16', POSITION: x.A[0].toUpperCase(), UNITS: u[x.UNIT] })], se_dist: ['v5_sensing_distance_object_distance', x => ({ DISTANCE: 'Distance17', UNITS: u[x.UNIT] })], se_found: ['v5_sensing_distance_found_object', () => ({ DISTANCE: 'Distance17' })], se_color: ['v5_sensing_optical_detect', x => ({ OPTICAL: 'Optical18', COLORS: x.C.toLowerCase() })], se_roll: ['sim_rollercolor', x => ({ UP: x.C.toLowerCase() })], se_axis: ['v5_sensing_position_of_controller', x => ({ ...C1, AXIS: 'Axis' + x.A })], se_btn: ['v5_sensing_pressing_controller', x => ({ ...C1, BUTTON: 'Button' + x.B })], se_time: ['v5_sensing_timer_value'], se_reset: ['v5_sensing_reset_timer'], se_left: ['sim_left'], se_score: ['sim_points'],
  sc_print: ['v5_screen_print', 0, { V: 'DATA' }], sc_row: ['v5_screen_cursor_next_row'], sc_clear: ['v5_screen_clear_all_rows'], math_arithmetic: ['v5_operator_math', x => ({ MATH: { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' }[x.OP] || '+' }), { A: 'NUM1', B: 'NUM2' }], logic_compare: ['v5_operator_comparison', x => ({ COMPARISON: { EQ: '==', LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[x.OP] || '==' }), { A: 'NUM1', B: 'NUM2' }], logic_operation: ['v5_operator_and_or', x => ({ CHECK: x.OP.toLowerCase() }), { A: 'OPERAND1', B: 'OPERAND2' }], logic_negate: ['v5_operator_not', 0, { BOOL: 'OPERAND' }], math_modulo: ['v5_operator_remainder', 0, { DIVIDEND: 'NUM1', DIVISOR: 'NUM2' }], math_random_int: ['v5_operator_random'], variables_get: ['v5_variables_variable', x => ({ VARIABLE: x.VAR })], variables_set: ['v5_variables_set_variable', x => ({ VARIABLE: x.VAR }), { VALUE: 'VALUE' }], math_change: ['v5_variables_change_variable', x => ({ VARIABLE: x.VAR }), { DELTA: 'VALUE' }],
};
export const isOld = s => /"type":"(ev_start|ev_button|dr_|me_|he_|co_|se_|sc_|math_arithmetic|logic_|variables_)/.test(JSON.stringify(s?.blocks || {}));
// Trả về { state, missing }
export function migrate(s) {
  const missing = new Set(), go = b => { const o = OLD[b.type]; let r = { ...b }; if (o) { r.type = typeof o[0] === 'function' ? o[0](b.fields || {}) : o[0]; r.fields = o[1] ? o[1](b.fields || {}) : {}; r.inputs = Object.fromEntries(Object.entries(b.inputs || {}).map(([k, v]) => [o[2]?.[k] || k, v])); } else if (!Blockly.Blocks[b.type] || /^(procedures_(def|call)(no)?return|logic_|math_(single|round|arith)|text_join)/.test(b.type)) { missing.add(b.type); return null; } if (r.inputs) r.inputs = Object.fromEntries(Object.entries(r.inputs).map(([k, v]) => { const q = {}; for (const t of ['shadow', 'block']) if (v[t]) { const c = go(v[t]); if (c) q[t] = c; } return [k, q]; })); if (b.next?.block) { const c = go(b.next.block); if (c) r.next = { block: c }; else delete r.next; } return r; };
  return { state: { ...s, blocks: { languageVersion: 0, blocks: (s.blocks?.blocks || []).map(go).filter(Boolean) } }, missing: [...missing] };
}
