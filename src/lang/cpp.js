// Bộ phân tích C++ (tập con dùng với VEXcode V5) -> cùng AST với Python.
import { LangError } from './interp.js';
const OPS = ['<<=', '>>=', '...', '::', '->', '++', '--', '&&', '||', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}'];
const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', 0: '\0' };
const PRIM = new Set('void bool char short int long float double unsigned signed auto size_t string int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t'.split(' '));
const INT = new Set('char short int long unsigned signed size_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t'.split(' '));
const MOD = new Set(['const', 'static', 'constexpr', 'volatile', 'extern', 'inline', 'virtual', 'register']);
const HOST = new Set('servo brain controller motor motor_group motor29 motor55 accelerometer sonar pwm_out signature colordesc code led potV2 analog_in message_link drivetrain smartdrive inertial gyro distance optical rotation gps bumper limit digital_out digital_in aivision vision competition timer task thread event encoder pot line triport pneumatics'.split(' '));

// tìm ngoặc đóng của lời gọi macro và tách đối số theo dấu phẩy ngoài cùng
function macroArgs(src, i, line) {
  const a = []; let d = 0, s = i + 1; for (let j = i; j < src.length; j++) { const c = src[j]; if (c === '"' || c === "'") { for (j++; j < src.length && src[j] !== c; j++) if (src[j] === '\\') j++; continue; } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (--d === 0) { a.push(src.slice(s, j)); return { a, end: j + 1 }; } } else if (c === ',' && d === 1) { a.push(src.slice(s, j)); s = j + 1; } } throw new LangError('Thiếu ")" khi gọi macro', line);
}
const ENUMT = new Set('color directionType velocityUnits rotationUnits distanceUnits timeUnits turnType brakeType percentUnits voltageUnits currentUnits torqueUnits temperatureUnits gearSetting fontType'.split(' '));
function tokenize(src, def = {}, deep = 0) {
  const T = []; let i = 0, line = 1; src = src.replace(/\r\n?/g, '\n'); if (deep > 20) throw new LangError('#define gọi lẫn nhau vô hạn', 1);
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; } if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); if (e < 0) throw new LangError('Chú thích /* chưa đóng', line); line += src.slice(i, e).split('\n').length - 1; i = e + 2; continue; }
    if (c === '#') {
      const l0 = line; let e = i; do { e = src.indexOf('\n', e + 1); if (e < 0) e = src.length; } while (e < src.length && /\\[ \t]*$/.test(src.slice(i, e))); const d = src.slice(i, e); line += d.split('\n').length - 1; const m = /^#\s*define\s+(\w+)(?:\(([^)]*)\))?\s*([\s\S]*)$/.exec(d.replace(/\\[ \t]*\n/g, ' ')); i = e; if (!m) continue;
      const bodyT = m[3].replace(/\/\/.*$/, '').trim(); if (m[2] !== undefined) { if (bodyT.includes('#')) throw new LangError('#define có toán tử # hoặc ## chưa được hỗ trợ', l0); def[m[1]] = { ps: m[2].split(',').map(x => x.trim()).filter(Boolean), body: bodyT }; } else def[m[1]] = { body: bodyT }; continue;
    }
    if (c === '"' || c === "'") { let s = '', j = i + 1; while (src[j] !== c) { if (j >= src.length || src[j] === '\n') throw new LangError('Chuỗi chưa đóng nháy', line); const oc = src[j] === '\\' && /^(?:[0-7]{1,3}|x[\da-fA-F]{1,2})/.exec(src.slice(j + 1, j + 4))?.[0]; if (oc) { s += String.fromCharCode(oc[0] === 'x' ? parseInt(oc.slice(1), 16) : parseInt(oc, 8)); j += oc.length + 1; } else if (src[j] === '\\') { s += ESC[src[j + 1]] ?? src[j + 1]; j += 2; } else s += src[j++]; } i = j + 1; T.push(c === "'" ? { t: 'NUM', v: s.charCodeAt(0), line } : { t: 'STR', v: s, line }); continue; }
    const nm = /^(0[xX][\da-fA-F']+|0[bB][01']+|(\d[\d']*\.?\d*|\.\d+)([eE][+-]?\d+)?)[uUlLfF]*/.exec(src.slice(i, i + 40)); if (nm) { const r = nm[1].replace(/'/g, ''); T.push({ t: 'NUM', v: Number(r), fl: !/^0[xXbB]/.test(r) && (/[.eE]/.test(r) || /[fF]$/.test(nm[0])), line }); i += nm[0].length; continue; }
    const id = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 200)); if (id) {
      const n = id[0], M = Object.hasOwn(def, n) ? def[n] : null, l0 = line; i += n.length; if (!M) { T.push({ t: 'ID', v: n, line }); continue; } let body = M.body;
      if (M.ps) { const sp = /^\s*/.exec(src.slice(i))[0].length; if (src[i + sp] !== '(') { T.push({ t: 'ID', v: n, line }); continue; } const { a, end } = macroArgs(src, i + sp, line); line += src.slice(i, end).split('\n').length - 1; i = end; if (a.length !== M.ps.length && !(M.ps.length === 0 && !a[0].trim())) throw new LangError(`Macro ${n} cần ${M.ps.length} đối số`, l0); body = body.replace(/"(?:\\.|[^"\\])*"|\b[A-Za-z_]\w*\b/g, w => { const k = M.ps.indexOf(w); return k < 0 ? w : a[k]; }); }
      const sub = { ...def }; delete sub[n]; T.push(...tokenize(body, sub, deep + 1).slice(0, -1).map(t => ({ ...t, line: l0 }))); continue;
    }
    const op = OPS.find(o => src.startsWith(o, i)); if (!op) throw new LangError(`Ký tự lạ "${c}"`, line); T.push({ t: 'OP', v: op, line }); i += op.length;
  }
  T.push({ t: 'EOF', line }); return T;
}

export function parseCpp(src) {
  const T = tokenize(src); let p = 0; const types = new Set();
  const cur = () => T[p], at = (k, v) => T[p + k]?.v === v && T[p + k].t !== 'STR', is = v => at(0, v) && cur().t !== 'NUM', show = t => (t.t === 'EOF' ? 'hết chương trình' : t.v);
  const err = (m, t = cur()) => { throw new LangError(m, t.line); }, eat = v => (is(v) ? (p++, true) : false), need = v => { if (!eat(v)) { const prev = T[p - 1] || cur(); throw new LangError(`Thiếu "${v}" trước "${show(cur())}"`, v === ';' ? prev.line : cur().line); } };
  const id = () => { if (cur().t !== 'ID') err(`Cần một tên, gặp "${show(cur())}"`); return T[p++].v; }, N = (k, o, l = cur().line) => ({ k, line: l, ...o });

  // thử đọc kiểu dữ liệu; trả null (không tiêu thụ) nếu không phải khai báo
  function type() {
    const s = p; let isC = false, mods = false; while (cur().t === 'ID' && MOD.has(cur().v)) { if (cur().v === 'const' || cur().v === 'constexpr') isC = true; mods = true; p++; }
    while ((at(0, 'std') || at(0, 'vex')) && at(1, '::')) p += 2; if (cur().t !== 'ID') { p = s; return null; }
    let n = cur().v, prim = PRIM.has(n), host = HOST.has(n), user = types.has(n), tmpl = ['vector', 'array'].includes(n); if (!prim && !host && !user && !tmpl && !ENUMT.has(n)) { p = s; return null; } p++;
    if (host && is('::') && T[p + 1]?.t === 'ID' && T[p + 2]?.t === 'ID') { p++; n = T[p++].v; } // vision::signature
    if (INT.has(n)) while (cur().t === 'ID' && (INT.has(cur().v) || cur().v === 'double')) { if (cur().v === 'double') n = 'double'; p++; } let inner = null, size = null;
    if (tmpl) { if (!eat('<')) { p = s; return null; } inner = type(); if (eat(',')) size = tern(); need('>'); } while (eat('const')) ; let ref = false; while (is('*') || is('&')) { if (n === 'char' && is('*')) n = 'string'; ref = true; p++; }
    return { n, isC, ref, kind: INT.has(n) ? 'int' : n === 'float' || n === 'double' ? 'float' : n === 'bool' ? 'bool' : host ? 'host' : user ? 'user' : tmpl ? 'vector' : n, inner, size, mods };
  }
  const isDecl = () => { const s = p, t = type(); const ok = t && cur().t === 'ID' && !at(1, '.') && !at(1, '::'); p = s; return !!ok; };

  const LV = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  const bin = l => { if (l === LV.length) return unary(); let a = bin(l + 1); while (cur().t === 'OP' && LV[l].includes(cur().v)) { const t = T[p++], b = bin(l + 1); a = t.v === '||' ? N('or', { a, b, bool: 1 }, t.line) : t.v === '&&' ? N('and', { a, b, bool: 1 }, t.line) : l === 5 || l === 6 ? N('cmp', { a, ops: [t.v], rs: [b] }, t.line) : N('bin', { op: t.v, a, b }, t.line); } return a; };
  const tern = () => { const c = bin(0); if (is('?')) { const l = T[p++].line, a = assign(); need(':'); return N('cond', { c, a, b: assign() }, l); } return c; };
  const assign = () => { const a = tern(); if (cur().t === 'OP' && /^(<<|>>|[-+*/%&|^])?=$/.test(cur().v)) { const t = T[p++], op = t.v.slice(0, -1), b = assign(); if (!['name', 'attr', 'idx'].includes(a.k)) err('Không thể gán vào biểu thức này', t); return N('aexpr', { tg: a, op, e: b }, t.line); } return a; };
  const expr = () => { let a = assign(); while (is(',')) { const l = T[p++].line; a = N('comma', { a, b: assign() }, l); } return a; };
  const unary = () => {
    const t = cur(); if (t.t === 'OP') { if (['-', '+', '~'].includes(t.v)) { p++; return N('un', { op: t.v, a: unary() }, t.line); } if (t.v === '!') { p++; return N('not', { a: unary() }, t.line); } if (t.v === '++' || t.v === '--') { p++; return N('inc', { tg: unary(), d: t.v === '++' ? 1 : -1, pre: 1 }, t.line); } if (t.v === '&' || t.v === '*') { p++; return unary(); } }
    if (is('(')) { const s = p; p++; const ty = type(); if (ty && eat(')')) return N('cast', { ty, a: unary() }, t.line); p = s; } if (is('new')) { p++; return unary(); } return postfix();
  };
  const list = end => { const a = []; while (!is(end)) { a.push(is('{') ? brace() : assign()); if (!eat(',')) break; } need(end); return a; };
  const brace = () => { const l = cur().line; need('{'); return N('list', { e: list('}') }, l); };
  const postfix = () => { let a = atom(); while (true) { const l = cur().line; if (eat('.') || eat('->')) a = N('attr', { o: a, n: id() }, l); else if (eat('(')) a = N('call', { f: a, pos: list(')'), kw: {} }, l); else if (eat('[')) { const i = expr(); need(']'); a = N('idx', { o: a, i }, l); } else if (is('++') || is('--')) { const d = T[p++].v === '++' ? 1 : -1; a = N('inc', { tg: a, d, pre: 0 }, l); } else return a; } };
  const atom = () => {
    const t = T[p++]; if (t.t === 'NUM') return N('num', { v: t.v, fl: t.fl }, t.line); if (t.t === 'STR') { let v = t.v; while (cur().t === 'STR') v += T[p++].v; return N('str', { v }, t.line); }
    if (t.t === 'ID') {
      if (t.v === 'true' || t.v === 'false') return N('bool', { v: t.v === 'true' }, t.line); if (t.v === 'nullptr' || t.v === 'NULL') return N('none', {}, t.line); if (t.v === 'this') return N('name', { n: 'self' }, t.line);
      if (t.v === 'static_cast') { need('<'); const ty = type(); need('>'); need('('); const a = expr(); need(')'); return N('cast', { ty, a }, t.line); }
      if (PRIM.has(t.v) && t.v !== 'string' && is('(')) { p++; const a = expr(); need(')'); return N('cast', { ty: { kind: INT.has(t.v) ? 'int' : t.v === 'bool' ? 'bool' : 'float' }, a }, t.line); }
      let n = t.v, q = null; while (eat('::')) { q = n; n = id(); } return N('name', { n, q }, t.line);
    }
    if (t.v === '(') { const e = expr(); need(')'); return e; } if (t.v === '{') { p--; return brace(); }
    if (t.v === '[') { while (!is(']')) p++; p++; let ps = []; if (eat('(')) ps = params(); if (eat('->')) type(); return N('lambda', { ps, block: block() }, t.line); }
    p--; err(`Không hiểu "${show(t)}" ở đây`);
  };
  const params = () => { const ps = []; if (is('void') && at(1, ')')) p++; while (!is(')')) { const ty = type(); if (!ty) err(`Kiểu dữ liệu "${show(cur())}" chưa được hỗ trợ`); if (eat('(')) { need('*'); const n = id(); need(')'); need('('); while (!eat(')')) p++; ps.push({ n, d: null }); } else { const n = cur().t === 'ID' ? id() : `_${ps.length}`; while (eat('[')) { if (!is(']')) expr(); need(']'); } ps.push({ n, ty, d: eat('=') ? assign() : null }); } if (!eat(',')) break; } need(')'); return ps; };
  const block = () => { need('{'); const b = []; while (!is('}')) { if (cur().t === 'EOF') err('Thiếu dấu "}" đóng khối'); b.push(...stmt()); } p++; return b; };
  const body = () => (is('{') ? block() : stmt());
  function declRest(ty, l) { // sau kiểu: danh sách biến
    const out = []; do {
      while (is('*') || is('&')) p++; const nl = cur().line, n = id(); let dims = [], init = null, ctor = null;
      while (eat('[')) { dims.push(is(']') ? null : tern()); need(']'); }
      if (eat('=')) init = is('{') ? brace() : assign(); else if (is('{')) { const b = brace(); if (ty.kind === 'host' || ty.kind === 'user') ctor = b.e; else if (ty.kind === 'vector' || dims.length) init = b; else init = b.e[0] ?? null; } else if (eat('(')) ctor = list(')');
      out.push(N('var', { n, ty, dims, init, ctor }, nl));
    } while (eat(',')); need(';'); return out;
  }
  const stmt = () => {
    const t = cur(), l = t.line; if (eat(';')) return []; if (is('{')) return [N('block', { body: block() }, l)];
    if (t.t === 'ID') switch (t.v) {
      case 'if': { p++; eat('constexpr'); need('('); const c = expr(); need(')'); const a = body(), b = eat('else') ? body() : null; return [N('if', { c, a, b }, l)]; }
      case 'while': { p++; need('('); const c = expr(); need(')'); return [N('while', { c, body: body() }, l)]; }
      case 'waitUntil': if (at(1, '(')) { p += 2; const c = expr(); need(')'); need(';'); return [N('while', { c: N('not', { a: c }, l), body: [N('expr', { e: N('call', { f: N('name', { n: 'wait', q: null }, l), pos: [N('num', { v: 5 }, l)], kw: {} }, l) }, l)] }, l)]; } break;
      case 'do': { p++; const b = body(); if (!eat('while')) err('Thiếu while sau do'); need('('); const c = expr(); need(')'); need(';'); return [N('dowhile', { c, body: b }, l)]; }
      case 'for': { p++; need('('); let init = []; if (isDecl()) { const s = p, ty = type(), n = id(); if (eat(':')) { const it = expr(); need(')'); return [N('for', { tg: N('name', { n }, l), it, body: body(), decl: 1 }, l)]; } p = s; init = declRest(type(), l); } else if (!eat(';')) { init = [N('expr', { e: expr() }, l)]; need(';'); } const c = is(';') ? null : expr(); need(';'); const st = is(')') ? null : expr(); need(')'); return [N('cfor', { init, c, st, body: body() }, l)]; }
      case 'return': { p++; const e = is(';') ? null : expr(); need(';'); return [N('return', { e }, l)]; } case 'break': p++; need(';'); return [N('break', {}, l)]; case 'continue': p++; need(';'); return [N('continue', {}, l)];
      case 'switch': { p++; need('('); const e = expr(); need(')'); need('{'); const cs = []; while (!eat('}')) { if (eat('case')) { const v = tern(); need(':'); cs.push({ v, body: [] }); } else if (eat('default')) { need(':'); cs.push({ v: null, body: [] }); } else { if (!cs.length) err('Thiếu case trong switch'); cs.at(-1).body.push(...stmt()); } } return [N('switch', { e, cs }, l)]; }
      case 'using': case 'typedef': while (!eat(';')) p++; return [];
    }
    if (isDecl()) return declRest(type(), l); const e = expr(); need(';'); return [N('expr', { e }, l)];
  };
  const cls = () => { const l = cur().line; p++; const n = id(); types.add(n); let base = null; if (eat(':')) { eat('public'); base = id(); } if (eat(';')) return []; need('{'); const body = []; while (!eat('}')) { if (['public', 'private', 'protected'].includes(cur().v) && at(1, ':')) { p += 2; continue; } const ml = cur().line; if (is(n) && at(1, '(')) { p += 2; const ps = params(), ini = []; if (eat(':')) do { const f = id(); const c = is('{') ? '}' : ')'; p++; const v = list(c); ini.push(N('expr', { e: N('aexpr', { tg: N('attr', { o: N('name', { n: 'self' }, ml), n: f }, ml), op: '', e: v[0] }, ml) }, ml)); } while (eat(',')); body.push(N('def', { n: '__init__', ps: [{ n: 'self' }, ...ps], body: [...ini, ...block()], method: 1 }, ml)); continue; }
    const ty = type(); if (!ty) err(`Kiểu dữ liệu "${show(cur())}" chưa được hỗ trợ`); if (at(1, '(')) { const f = id(); p++; const ps = params(); eat('const'); eat('override'); body.push(N('def', { n: f, ps: [{ n: 'self' }, ...ps], body: block(), method: 1, ret: ty }, ml)); } else body.push(...declRest(ty, ml)); } need(';'); return [N('class', { n, base, body, cpp: 1 }, l)]; };
  const top = () => {
    const l = cur().line; if (eat(';')) return []; if (is('using') || is('typedef')) return stmt(); if (is('namespace')) { while (!eat(';')) p++; return []; }
    if (is('struct') || is('class')) return cls(); if (is('enum')) { p++; eat('class'); if (cur().t === 'ID') types.add(id()); need('{'); const out = []; let prev = null; while (!is('}')) { const n = id(); const e = eat('=') ? tern() : prev ? N('bin', { op: '+', a: N('name', { n: prev }, l), b: N('num', { v: 1 }, l) }, l) : N('num', { v: 0 }, l); out.push(N('assign', { tg: [N('name', { n }, l)], e }, l)); prev = n; if (!eat(',')) break; } need('}'); need(';'); return out; }
    const s = p, ty = type(); if (!ty) { p = s; if (cur().t === 'ID' && cur().v === 'template') err('template chưa được hỗ trợ'); const e = expr(); need(';'); return [N('expr', { e }, l)]; }
    if (cur().t === 'ID' && at(1, '(')) { const q = p, n = id(); p++; // hàm hay khởi tạo đối tượng?
      const fn = is(')') || (is('void') && at(1, ')')) || (() => { const z = p, k = type(); const r = !!k && (cur().t === 'ID' || is(',') || is(')') || is('(')); p = z; return r; })();
      if (fn && ty.kind !== 'host' || (fn && is(')') && at(1, '{'))) { const ps = params(); if (eat(';')) return []; return [N('def', { n, ps, body: block(), ret: ty }, l)]; } p = q; }
    return declRest(ty, l);
  };
  const out = []; while (cur().t !== 'EOF') out.push(...top()); return { k: 'prog', lang: 'cpp', body: out };
}
