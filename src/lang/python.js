// Bộ phân tích cú pháp Python (tập con đủ cho VEXcode) -> AST dùng chung.
import { LangError } from './interp.js';
const KW = new Set('False None True and as assert break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield async await'.split(' '));
const OPS = ['**=', '//=', '>>=', '<<=', '...', '!=', '>=', '<=', '==', '->', ':=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '//', '<<', '>>', '+', '-', '*', '/', '%', '@', '&', '|', '^', '~', '<', '>', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '='];
const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', 0: '\0' };

function tokenize(src) {
  const toks = [], ind = [0]; let i = 0, line = 1, depth = 0, bol = true; const err = m => { throw new LangError(m, line); };
  src = src.replace(/\r\n?/g, '\n'); if (!src.endsWith('\n')) src += '\n';
  while (i < src.length) {
    if (bol && !depth) {
      let c = 0; while (src[i] === ' ' || src[i] === '\t') { c += src[i] === '\t' ? 8 - c % 8 : 1; i++; }
      if (src[i] === '\n') { i++; line++; continue; } if (src[i] === '#') { while (src[i] !== '\n') i++; continue; } if (i >= src.length) break;
      if (c > ind.at(-1)) { ind.push(c); toks.push({ t: 'IN', line }); } while (c < ind.at(-1)) { ind.pop(); toks.push({ t: 'DE', line }); } if (c !== ind.at(-1)) err('Thụt lề không khớp với khối phía trên'); bol = false;
    }
    const ch = src[i];
    if (ch === '\n') { i++; if (!depth) { toks.push({ t: 'NL', line }); bol = true; } line++; continue; }
    if (ch === ' ' || ch === '\t') { i++; continue; } if (ch === '#') { while (src[i] !== '\n') i++; continue; } if (ch === '\\' && src[i + 1] === '\n') { i += 2; line++; continue; }
    const sm = /^([rRbBuUfF]{0,2})('''|"""|'|")/.exec(src.slice(i, i + 5));
    if (sm) {
      const pre = sm[1].toLowerCase(), q = sm[2], l0 = line; i += sm[0].length; let s = '';
      while (true) { if (i >= src.length) err('Chuỗi chưa đóng nháy'); if (src.startsWith(q, i)) { i += q.length; break; } if (src[i] === '\n') { if (q.length === 1) err('Chuỗi chưa đóng nháy'); line++; }
        if (src[i] === '\\' && !pre.includes('r')) { const e = src[i + 1], oc = /^(?:[0-7]{1,3}|x[\da-fA-F]{2}|u[\da-fA-F]{4})/.exec(src.slice(i + 1, i + 6))?.[0]; if (oc) { s += String.fromCharCode(/^[xu]/.test(oc) ? parseInt(oc.slice(1), 16) : parseInt(oc, 8)); i += oc.length + 1; continue; } if (e === '\n') line++; else s += ESC[e] ?? '\\' + e; i += 2; } else s += src[i++]; }
      toks.push({ t: 'STR', v: s, f: pre.includes('f'), line: l0 }); continue;
    }
    const nm = /^(0[xX][\da-fA-F_]+|0[bB][01_]+|(\d[\d_]*\.?[\d_]*|\.\d+)([eE][+-]?\d+)?)/.exec(src.slice(i, i + 40));
    if (nm) { const r = nm[0].replace(/_/g, ''); toks.push({ t: 'NUM', v: Number(r), fl: !/^0[xXbB]/.test(r) && /[.eE]/.test(r), line }); i += nm[0].length; continue; }
    const id = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i, i + 200)); if (id) { toks.push({ t: KW.has(id[0]) ? 'KW' : 'ID', v: id[0], line }); i += id[0].length; continue; }
    const op = OPS.find(o => src.startsWith(o, i)); if (!op) err(`Ký tự lạ "${ch}"`); if ('([{'.includes(op)) depth++; if (')]}'.includes(op)) depth--; toks.push({ t: 'OP', v: op, line }); i += op.length;
  }
  while (ind.length > 1) { ind.pop(); toks.push({ t: 'DE', line }); } toks.push({ t: 'EOF', line }); return toks;
}

export function parsePython(src, line0 = 0) {
  const T = tokenize(src); let p = 0; const cur = () => T[p], is = v => (T[p].t === 'OP' || T[p].t === 'KW') && T[p].v === v;
  const err = (m, t = cur()) => { throw new LangError(m, t.line + line0); }, show = t => t.v ?? { NL: 'hết dòng', IN: 'thụt lề', DE: 'hết khối', EOF: 'hết chương trình' }[t.t];
  const eat = v => (is(v) ? (p++, true) : false), need = v => { if (!eat(v)) err(`Thiếu "${v}" trước "${show(cur())}"`); }, name = () => { if (cur().t !== 'ID') err(`Cần một tên, gặp "${show(cur())}"`); return T[p++].v; };
  const N = (k, o, l = cur().line) => ({ k, line: l + line0, ...o });
  const BIN = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '//', '%', '@']];
  const bin = l => { if (l === BIN.length) return unary(); let a = bin(l + 1); while (cur().t === 'OP' && BIN[l].includes(cur().v)) { const t = T[p++]; a = N('bin', { op: t.v, a, b: bin(l + 1) }, t.line); } return a; };
  const unary = () => { if (cur().t === 'OP' && ['-', '+', '~'].includes(cur().v)) { const t = T[p++]; return N('un', { op: t.v, a: unary() }, t.line); } const a = postfix(); if (is('**')) { const t = T[p++]; return N('bin', { op: '**', a, b: unary() }, t.line); } return a; };
  const args = () => { const pos = [], kw = {}; while (!is(')')) { if (cur().t === 'ID' && T[p + 1].v === '=' && T[p + 1].t === 'OP') { const n = name(); p++; kw[n] = expr(); } else { const star = eat('*'), e = expr(); pos.push(star ? N('star', { a: e }) : is('for') ? comp(e, 'list') : e); } if (!eat(',')) break; } need(')'); return { pos, kw }; };
  const postfix = () => { let a = atom(); while (true) { const l = cur().line; if (eat('.')) { const t = cur(); if (t.t !== 'ID' && t.t !== 'KW') err('Cần tên thuộc tính sau dấu chấm'); p++; a = N('attr', { o: a, n: t.v }, l); } else if (eat('(')) a = N('call', { f: a, ...args() }, l); else if (eat('[')) { a = N('idx', { o: a, i: sub() }, l); need(']'); } else return a; } };
  const sub = () => { let a = is(':') ? null : expr(); if (!eat(':')) return a; const b = is(':') || is(']') ? null : expr(); const c = eat(':') && !is(']') ? expr() : null; return N('slice', { a, b, c }); };
  const comp = (e, kind, v) => { const gens = []; while (eat('for')) { const tg = target(), g = (need('in'), { tg, it: orE(), ifs: [] }); while (eat('if')) g.ifs.push(orE()); gens.push(g); } return N('comp', { kind, e, v, gens }); };
  const fstr = (s, line) => { const parts = []; let b = '', i = 0; while (i < s.length) { if ((s[i] === '{' || s[i] === '}') && s[i + 1] === s[i]) { b += s[i]; i += 2; continue; } if (s[i] === '{') { let d = 1, j = i + 1; while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; } if (d) throw new LangError('f-string thiếu dấu }', line); let body = s.slice(i + 1, j - 1), fmt = ''; const m = /^((?:[^:[(]|\[[^\]]*\]|\([^)]*\))*):(.*)$/.exec(body); if (m) { body = m[1]; fmt = m[2]; } if (b) parts.push(b); b = ''; const e = parsePython(body.replace(/=$/, ''), line - 1).body[0]; if (!e || e.k !== 'expr') throw new LangError('Biểu thức trong f-string không hợp lệ', line); parts.push({ e: e.e, fmt }); i = j; continue; } b += s[i++]; } if (b) parts.push(b); return parts; };
  const atom = () => {
    const t = T[p++];
    if (t.t === 'NUM') return N('num', { v: t.v, fl: t.fl }, t.line);
    if (t.t === 'STR') { let parts = [], all = [t]; while (cur().t === 'STR') all.push(T[p++]); if (all.some(x => x.f)) { for (const x of all) parts.push(...(x.f ? fstr(x.v, x.line + line0) : [x.v])); return N('fstr', { parts }, t.line); } return N('str', { v: all.map(x => x.v).join('') }, t.line); }
    if (t.t === 'ID') return N('name', { n: t.v }, t.line);
    if (t.t === 'KW') { if (t.v === 'True' || t.v === 'False') return N('bool', { v: t.v === 'True' }, t.line); if (t.v === 'None') return N('none', {}, t.line); }
    if (t.v === '(') { if (eat(')')) return N('tuple', { e: [] }, t.line); const e = expr(); if (is('for')) { const c = comp(e, 'list'); need(')'); return c; } if (is(',')) { const l = [e]; while (eat(',')) { if (is(')')) break; l.push(expr()); } need(')'); return N('tuple', { e: l }, t.line); } need(')'); return e; }
    if (t.v === '[') { if (eat(']')) return N('list', { e: [] }, t.line); const e = expr(); if (is('for')) { const c = comp(e, 'list'); need(']'); return c; } const l = [e]; while (eat(',')) { if (is(']')) break; l.push(expr()); } need(']'); return N('list', { e: l }, t.line); }
    if (t.v === '{') { const ks = [], vs = []; if (eat('}')) return N('dict', { ks, vs }, t.line); do { if (is('}')) break; const a = expr(); if (eat(':')) { ks.push(a); vs.push(expr()); if (is('for')) { const c = comp(a, 'dict', vs[0]); need('}'); return c; } } else ks.push(a); } while (eat(',')); need('}'); return vs.length ? N('dict', { ks, vs }, t.line) : N('set', { e: ks }, t.line); }
    p--; err(`Không hiểu "${show(t)}" ở đây`);
  };
  const cmp = () => { const a = bin(0), ops = [], rs = []; const l = cur().line; while (true) { let op = null; if (cur().t === 'OP' && ['<', '>', '==', '>=', '<=', '!='].includes(cur().v)) op = T[p++].v; else if (is('in')) { p++; op = 'in'; } else if (is('is')) { p++; op = eat('not') ? 'is not' : 'is'; } else if (is('not') && T[p + 1].v === 'in') { p += 2; op = 'not in'; } if (!op) break; ops.push(op); rs.push(bin(0)); } return ops.length ? N('cmp', { a, ops, rs }, l) : a; };
  const notE = () => { const l = cur().line; return eat('not') ? N('not', { a: notE() }, l) : cmp(); };
  const andE = () => { let a = notE(); while (is('and')) { const l = T[p++].line; a = N('and', { a, b: notE() }, l); } return a; };
  const orE = () => { let a = andE(); while (is('or')) { const l = T[p++].line; a = N('or', { a, b: andE() }, l); } return a; };
  const expr = () => { if (is('lambda')) { const l = T[p++].line, ps = params(':'); need(':'); return N('lambda', { ps, body: expr() }, l); } const a = orE(); if (is('if')) { const l = T[p++].line, c = orE(); need('else'); return N('cond', { c, a, b: expr() }, l); } return a; };
  const exprList = () => { const l = cur().line, e = expr(); if (!is(',')) return e; const a = [e]; while (eat(',')) { if (['NL', 'EOF'].includes(cur().t) || is('=') || is(')')) break; a.push(expr()); } return N('tuple', { e: a }, l); };
  const target = () => { const l = cur().line, paren = eat('('), e = [postfix()]; while (eat(',')) { if (is('in')) break; e.push(postfix()); } if (paren) need(')'); return e.length > 1 ? N('tuple', { e }, l) : e[0]; };
  const params = end => { const ps = []; while (!is(end)) { const star = eat('*'), n = name(); if (end === ')' && eat(':')) expr(); ps.push({ n, star, d: eat('=') ? expr() : null }); if (!eat(',')) break; } return ps; };
  const block = () => { need(':'); if (cur().t !== 'NL') return simple(); p++; if (cur().t !== 'IN') err('Cần thụt lề một khối lệnh sau dấu ":"'); p++; const b = []; while (cur().t !== 'DE') { if (cur().t === 'EOF') break; b.push(...stmt()); } if (cur().t === 'DE') p++; return b; };
  const simple = () => { const out = []; do { if (cur().t === 'NL') break; out.push(small()); } while (eat(';')); if (cur().t === 'NL') p++; else if (cur().t !== 'EOF') err(`Thừa "${show(cur())}" ở cuối lệnh`); return out; };
  const small = () => {
    const t = cur(), l = t.line;
    if (t.t === 'KW') switch (t.v) {
      case 'pass': p++; return N('pass', {}, l); case 'break': p++; return N('break', {}, l); case 'continue': p++; return N('continue', {}, l);
      case 'return': p++; return N('return', { e: ['NL', 'EOF'].includes(cur().t) || is(';') ? null : exprList() }, l);
      case 'global': case 'nonlocal': { p++; const n = [name()]; while (eat(',')) n.push(name()); return N('global', { n }, l); }
      case 'import': case 'from': while (!['NL', 'EOF'].includes(cur().t)) p++; return N('pass', {}, l);
      case 'del': p++; return N('del', { e: postfix() }, l); case 'raise': p++; return N('raise', { e: cur().t === 'NL' ? null : expr() }, l);
      case 'assert': { p++; const c = expr(); return N('assert', { c, m: eat(',') ? expr() : null }, l); }
    }
    const e = exprList();
    if (is('=')) { const tg = [e]; let v; while (eat('=')) { v = exprList(); if (is('=')) tg.push(v); } tg.forEach(chk); return N('assign', { tg, e: v }, l); }
    if (is(':') && e.k === 'name') { p++; expr(); return eat('=') ? N('assign', { tg: [e], e: exprList() }, l) : N('pass', {}, l); }
    if (cur().t === 'OP' && /^(\*\*|\/\/|>>|<<|[-+*/%&|^])=$/.test(cur().v)) { const op = T[p++].v.slice(0, -1); chk(e); return N('aug', { tg: e, op, e: exprList() }, l); }
    return N('expr', { e }, l);
  };
  const chk = e => { if (e.k === 'tuple' || e.k === 'list') e.e.forEach(chk); else if (!['name', 'attr', 'idx'].includes(e.k)) throw new LangError('Không thể gán giá trị vào biểu thức này (dùng == để so sánh)', e.line); };
  const stmt = () => {
    const t = cur(), l = t.line; if (t.t === 'IN') err('Dòng này thụt lề thừa'); if (t.t === 'OP' && t.v === '@') { while (cur().t !== 'NL') p++; p++; return stmt(); }
    if (t.t === 'KW') switch (t.v) {
      case 'if': { p++; const c = expr(), a = block(); let b = null; if (is('elif')) { b = (T[p] = { ...T[p], v: 'if' }, stmt()); } else if (eat('else')) b = block(); return [N('if', { c, a, b }, l)]; }
      case 'while': { p++; const c = expr(), body = block(), els = eat('else') ? block() : null; return [N('while', { c, body, els }, l)]; }
      case 'for': { p++; const tg = target(); need('in'); const it = exprList(), body = block(), els = eat('else') ? block() : null; return [N('for', { tg, it, body, els }, l)]; }
      case 'def': { p++; const n = name(); need('('); const ps = params(')'); need(')'); if (eat('->')) expr(); return [N('def', { n, ps, body: block() }, l)]; }
      case 'class': { p++; const n = name(); let base = null; if (eat('(')) { if (!is(')')) base = name(); need(')'); } return [N('class', { n, base, body: block() }, l)]; }
      case 'try': { p++; const body = block(), h = []; let fin = null; while (is('except')) { p++; let ty = null, as = null; if (!is(':')) { ty = expr(); if (eat('as')) as = name(); } h.push({ ty, as, body: block() }); } if (eat('else')) body.push(...block()); if (eat('finally')) fin = block(); return [N('try', { body, h, fin }, l)]; }
      case 'with': case 'async': case 'yield': case 'await': err(`Trình mô phỏng chưa hỗ trợ "${t.v}"`);
    }
    return simple();
  };
  const body = []; while (cur().t !== 'EOF') { if (cur().t === 'NL') { p++; continue; } body.push(...stmt()); }
  return { k: 'prog', lang: 'py', body };
}
