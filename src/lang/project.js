// Nhận chương trình dán vào: đoán ngôn ngữ, mở tệp dự án VEXcode, và ghép cổng trong mã với bộ phận của robot mô phỏng.
import { deviceCode, vexBlocksToPython } from './vexblocks.js';
import { portMap } from './vexapi.js';
export class PasteError extends Error {}
const strip = (s, l) => (l === 'cpp' ? s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '') : s.replace(/#[^\n]*/g, ''));

export function guessLang(s) {
  const has = r => (s.match(r) || []).length; const c = has(/^\s*#\s*(include|define|pragma)\b/gm) * 3 + has(/\b(int|void)\s+\w+\s*\([^)]*\)\s*\{/g) * 3 + has(/;\s*(\/\/.*)?$/gm) + has(/[{}]\s*$/gm) * 0.5 + has(/::/g) + has(/^\s*\/\//gm), p = has(/^\s*def\s+\w+\s*\(.*\)\s*(->.*)?:/gm) * 3 + has(/^\s*(from\s+\w+\s+import|import\s+\w+)/gm) * 3 + has(/^\s*(if|elif|else|while|for)\b.*:\s*(#.*)?$/gm) * 2 + has(/\b(True|False|None|INCHES|DEGREES|PERCENT|SECONDS)\b/g) + has(/^\s*#\s/gm) * 0.5 + has(/[a-z]_[a-z]+\(/g) * 0.3;
  return c > p ? 'cpp' : 'py';
}
// -> {kind, lang, code, from, notes, own}
export function openProject(text, name = '') {
  let s = String(text ?? '').replace(/^\uFEFF/, ''); const t = s.trim(), notes = []; if (!t) throw new PasteError('Chưa có gì để chạy. Hãy dán chương trình vào ô trên.'); if (t.length > 3e6) throw new PasteError('Nội dung quá lớn (trên 3 MB).');
  const fence = /^```(\w*)\s*\n([\s\S]*?)\n```\s*$/.exec(t); if (fence) return openProject(fence[2], name);
  if (t[0] === '{' || /\.(v5blocks|v5python|v5cpp|iqblocks|iqpython|iqcpp|expblocks|json)$/i.test(name)) {
    let j; try { j = JSON.parse(t); } catch { if (t[0] === '{' && /^\{\s*"/.test(t)) throw new PasteError('Nội dung tệp dự án bị thiếu hoặc hỏng (JSON không đọc được). Hãy chép toàn bộ tệp, hoặc bấm "Mở tệp".'); }
    if (j && typeof j === 'object') {
      if (j.blocks?.blocks || Array.isArray(j.blocks)) return { kind: 'block', lang: 'py', own: j, code: '', from: 'Khối lệnh của trang này', notes };
      if (j.platform && j.platform !== 'V5') notes.push(`Dự án viết cho ${j.platform}, không phải V5: một số lệnh có thể khác`);
      if (typeof j.textContent === 'string' && j.textContent.trim()) { const lang = j.textLanguage === 'cpp' ? 'cpp' : 'py'; pros(j.textContent); return { kind: lang, lang, code: j.textContent, pre: preDecl(j.textContent, j.robotConfig || j.rconfig, lang), from: `Dự án VEXcode ${lang === 'cpp' ? 'C++' : 'Python'}`, notes }; }
      if (typeof j.workspace === 'string' && j.workspace.includes('<')) return fromXml(j.workspace, j.robotConfig || j.rconfig, 'Dự án khối VEXcode', notes);
      throw new PasteError('Tệp JSON này không phải dự án VEXcode V5 hay khối lệnh của trang.');
    }
  }
  if (/^<\?xml|^<xml[\s>]/i.test(t)) return fromXml(t, [], 'Khối VEXcode (XML)', notes);
  if (/^<!doctype|^<html/i.test(t)) throw new PasteError('Đây là trang HTML, không phải chương trình robot.');
  pros(s); const lang = /\.(cpp|cc|h|hpp|v5cpp)$/i.test(name) ? 'cpp' : /\.py$/i.test(name) ? 'py' : guessLang(s); return { kind: lang, lang, code: s, from: lang === 'cpp' ? 'C++' : 'Python', notes };
}
// Thiết bị chỉ khai báo trong phần cấu hình của dự án, không có trong mã
function preDecl(src, cfg, lang) {
  const { lines } = deviceCode(cfg, lang), s = strip(src, lang), known = n => lang === 'cpp' ? new RegExp(`\\b(?:\\w+\\s+)${n}\\s*[=({;,]`).test(s) : new RegExp(`^\\s*${n}\\s*=`, 'm').test(s);
  return lines.filter(l => !known(lang === 'cpp' ? /^\S+ (\w+)/.exec(l)[1] : l.split(' ')[0])).join('\n');
}
function pros(s) { if (/\bpros::|#\s*include\s*[<"](main\.h|pros\/|api\.h|lemlib|okapi)/.test(s)) throw new PasteError('Đây là chương trình PROS. Trang chỉ hiểu thư viện VEXcode V5 (vex.h hoặc from vex import *), nên cần viết lại các lệnh pros:: sang VEXcode.'); }
function fromXml(x, cfg, from, notes) { const r = vexBlocksToPython(x, cfg); if (!r.code) throw new PasteError(r.notes[0]); if (r.hasDriver && !r.hasAuton) notes.push('Dự án chỉ có phần lái tay ("when driver control"), không có phần tự động'); return { kind: 'vexblocks', xml: x, cfg, lang: 'py', code: r.code, from, notes: [...notes, ...r.notes], count: r.count }; }

export const ROLES = { driveL: 'Bánh trái', driveR: 'Bánh phải', arm: 'Tay nâng', claw: 'Kẹp', wrist: 'Cổ xoay', roller: 'Con lăn', none: 'Không dùng' };
// Liệt kê motor và ngõ khí nén khai báo trong mã
export function scanDevices(src, lang) {
  const s = strip(src, lang), out = [], sides = {}, groups = [];
  for (const m of s.matchAll(/(?:(\w+)\s*=\s*(?:vex::)?)?\b(?:MotorGroup|motor_group)\b\s*(\w+)?\s*(?=[({])/g)) { const i = m.index + m[0].length; let d = 0, e = i; for (; e < s.length; e++) { if ('({'.includes(s[e])) d++; else if (')}'.includes(s[e]) && --d === 0) break; } groups.push({ n: m[2] || m[1] || '', a: i, e, args: s.slice(i + 1, e) }); }
  for (const m of s.matchAll(/\b(?:DriveTrain|SmartDrive|Drivetrain|drivetrain|smartdrive)\b\s*(?:\w+)?\s*\(\s*(?:\w+::)?&?(\w+)\s*,\s*&?(\w+)/g)) { sides[m[1]] = -1; sides[m[2]] = 1; }
  for (const m of s.matchAll(/(?:(\w+)\s*=\s*(?:new\s+)?(?:vex::)?)?\b(?:Motor|Motor55|motor|motor29|motor55)\b\s*(\w+)?\s*[({]\s*(?:vex::)?(?:Ports\.\s*)?PORT(\d+)([^)}]*)[)}]/g)) {
    const g = groups.find(x => m.index >= x.a && m.index < x.e), n = m[2] || (g ? '' : m[1]) || '', g2 = g || groups.find(x => n && new RegExp(`\\b${n}\\b`).test(x.args)); const nm = n || g?.n || `PORT${m[3]}`; if (out.some(o => o.port === +m[3])) continue; out.push({ port: +m[3], name: nm, group: g2?.n || '', rev: /\btrue\b/i.test(m[4]), side: sides[n] || sides[g2?.n] || 0 });
  }
  for (const m of s.matchAll(/(?:(\w+)\s*=\s*(?:vex::)?)?\b(?:DigitalOut|digital_out|Pneumatics|pneumatics)\b\s*(\w+)?\s*[({]\s*(?:vex::)?\w+\.(?:three_wire_port|ThreeWirePort)\.([a-hA-H])\b/g)) if (!out.some(o => o.tri === m[3].toLowerCase())) out.push({ tri: m[3].toLowerCase(), name: m[2] || m[1] || `Ngõ ${m[3].toUpperCase()}` });
  return out;
}
const WORDS = n => ' ' + n.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase() + ' ';
function roleOf(d) {
  if (d.side) return d.side < 0 ? 'driveL' : 'driveR'; for (const w of [WORDS(d.name), WORDS(d.group || '')]) {
    if (/claw|clamp|grip|grab|pinch|jaw|kep/.test(w)) return 'claw'; if (/wrist|flip|twist|swivel/.test(w)) return 'wrist'; if (/\barms?\b|arm ?\d| tay |lift|crane|lever|elevat|dr4b|cascade|ladybrown|lady|nang/.test(w)) return 'arm'; if (/roller|intake|cuon|convey|spinner|hood/.test(w)) return 'roller';
    if (/left|trai| l ?\d? | l[fbm] ?\d? | [fbm]l ?\d? /.test(w)) return 'driveL'; if (/right|phai| r ?\d? | r[fbm] ?\d? | [fbm]r ?\d? /.test(w)) return 'driveR';
  } return null;
}
// Ghép tự động. Trả về null khi mã đã dùng đúng bảng cổng của robot đang chọn.
export function autoMap(devs, spec) {
  const pm = portMap(spec), base = p => { const x = pm[p]; return !x ? null : x.role === 'drive' ? (x.side < 0 ? 'driveL' : 'driveR') : x.role in ROLES ? x.role : null; }, mot = devs.filter(d => d.port), tri = devs.filter(d => d.tri), ok = { arm: 1, claw: 1, driveL: 1, driveR: 1, wrist: !!spec.claw.wrist, roller: !!spec.roller.on };
  const g = mot.map(d => ({ ...d, to: roleOf(d) })); if (g.every(d => base(d.port) && (!d.to || d.to === base(d.port))) && tri.length <= 1) return null;
  const named = g.some(d => d.to === 'driveL' || d.to === 'driveR'); for (const d of g) { d.to ??= named ? 'none' : base(d.port) || 'none'; if (!ok[d.to]) d.to = 'none'; }
  const L = g.filter(d => d.to === 'driveL'), R = g.filter(d => d.to === 'driveR'), same = L.length && R.length && [...L, ...R].every(d => d.rev === L[0].rev), rows = [0, 0], map = { ports: {}, tri: {} };
  for (const d of g) { const r = d.to === 'driveL' ? 0 : d.to === 'driveR' ? 1 : -1, w = WORDS(d.name); map.ports[d.port] = { to: d.to, rev: r < 0 ? false : same ? d.rev : r === 1, row: r < 0 ? 0 : /back|rear| [lr]b| b[lr]/.test(w) ? 1 : /front| [lr]f| f[lr]/.test(w) ? 0 : rows[r]++, flip: false }; }
  let claw = g.some(d => d.to === 'claw'); const t2 = tri.map(d => ({ ...d, to: roleOf(d) })); for (const d of t2) { const c = d.to === 'claw'; if (c) claw = true; map.tri[d.tri] = { to: c ? 'claw' : 'none', flip: false }; } if (!claw && t2.length) map.tri[t2[0].tri].to = 'claw';
  return map;
}
