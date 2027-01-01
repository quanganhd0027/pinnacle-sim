// Trình thông dịch AST dạng generator: mỗi luồng nhường quyền theo nhịp vật lý nên wait() và vòng lặp vô hạn không treo mô phỏng.
export class LangError extends Error { constructor(m, line, type = 'Error') { super(m); this.line = line; this.type = type; } }
export class Blocking { constructor(poll, value) { this.poll = poll; this.value = value; } }
export class Fl { constructor(v) { this.v = v; } valueOf() { return this.v; } } // số thực có giá trị nguyên (5.0)
export class Tup extends Array {}
export class Enum { constructor(g, n, v) { this.g = g; this.n = n; this.v = v; } toString() { return this.n; } }
export class Host { constructor(name, m) { this.__name = name; Object.assign(this, m); } }
class Func { constructor(n, ps, body, env, o = {}) { Object.assign(this, { n, ps, body, env }, o); } }
class Cls { constructor(n, base, m, fields) { Object.assign(this, { n, base, m, fields }); } find(k) { return this.m.has(k) ? this.m.get(k) : this.base?.find?.(k); } }
class Inst { constructor(c) { this.c = c; this.f = new Map(); } }
class Env {
  constructor(up, fn = false) { this.v = new Map(); this.up = up; this.fn = fn; }
  has(n) { for (let e = this; e; e = e.up) { if (e.v.has(n)) return e; if (e.self && (e.self.f.has(n) || e.self.c.find(n) !== undefined)) return e; } return null; }
}
const BRK = { b: 1 }, CNT = { c: 1 };
export const num = x => (x instanceof Fl ? x.v : typeof x === 'boolean' ? +x : x);
export const mkf = v => (Number.isInteger(v) ? new Fl(v) : v);
const isNum = x => typeof x === 'number' || x instanceof Fl, isF = x => x instanceof Fl || (typeof x === 'number' && !Number.isInteger(x));
export const snake = n => (/^[A-Z0-9_]+$/.test(n) ? n : n.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/([A-Z])([A-Z][a-z])/g, '$1_$2').toLowerCase());
const key = k => (k instanceof Fl ? k.v : k instanceof Tup ? 'T' + JSON.stringify(k.map(num)) : typeof k === 'boolean' ? +k : k);

export const typeName = x => x === null || x === undefined ? 'NoneType' : typeof x === 'boolean' ? 'bool' : isF(x) ? 'float' : typeof x === 'number' ? 'int' : typeof x === 'string' ? 'str' : x instanceof Tup ? 'tuple' : Array.isArray(x) ? 'list' : x instanceof Map ? 'dict' : x instanceof Set ? 'set' : x instanceof Inst ? x.c.n : x instanceof Host ? x.__name : x instanceof Enum ? x.g : 'function';
export function str(x, q = false) {
  if (x === null || x === undefined) return 'None'; if (typeof x === 'boolean') return x ? 'True' : 'False'; if (x instanceof Fl) return Math.abs(x.v) >= 1e16 ? x.v.toExponential() : x.v.toFixed(1);
  if (typeof x === 'number') return String(x); if (typeof x === 'string') return q ? `'${x}'` : x; if (x instanceof Tup) return x.length === 1 ? `(${str(x[0], 1)},)` : `(${[...x].map(v => str(v, 1)).join(', ')})`;
  if (Array.isArray(x)) return `[${x.map(v => str(v, 1)).join(', ')}]`; if (x instanceof Map) return `{${[...x.values()].map(([k, v]) => `${str(k, 1)}: ${str(v, 1)}`).join(', ')}}`; if (x instanceof Set) return `{${[...x].map(v => str(v, 1)).join(', ')}}`;
  if (x instanceof Enum) return x.n; if (x instanceof Host) return x.toText?.() ?? `<${x.__name}>`; if (x instanceof Inst) return `<${x.c.n}>`; return `<function ${x.n || x.name || ''}>`;
}
export function fmtSpec(v, f) {
  const m = /^(?:(.)?([<>^]))?([+ ])?(0)?(\d+)?(,)?(?:\.(\d+))?([a-zA-Z%])?$/.exec(f); if (!m) return str(v); const [, fill, al, sign, z, w, comma, pr, ty] = m; let s;
  if (isNum(v) && (ty || pr !== undefined || comma)) { const n = num(v); if (ty === 'd') s = String(Math.trunc(n)); else if (ty === '%') s = (n * 100).toFixed(pr ?? 6) + '%'; else if (ty === 'x') s = Math.trunc(n).toString(16); else if (ty === 'e') s = n.toExponential(pr ?? 6); else if (ty === 'g' || (!ty && pr !== undefined)) s = String(+n.toPrecision(pr || 6)); else if (ty === 'f') s = n.toFixed(pr ?? 6); else s = str(v); if (comma) s = s.replace(/\B(?=(\d{3})+(?!\d))/, ','); if (sign === '+' && n >= 0) s = '+' + s; } else { s = str(v); if (pr !== undefined) s = s.slice(0, +pr); }
  const W = +w || 0; if (s.length >= W) return s; const a = al || (isNum(v) ? '>' : '<'), c = fill || (z ? '0' : ' '); if (z && !al && s[0] === '-') return '-' + s.slice(1).padStart(W - 1, '0'); return a === '>' ? s.padStart(W, c) : a === '<' ? s.padEnd(W, c) : s.padStart((W + s.length) >> 1, c).padEnd(W, c);
}
export function printf(f, a, cpp) { let i = 0; return String(f).replace(/%([-+0 ]*)(\d+)?(?:\.(\d+))?(?:l|ll|h|z)?([a-zA-Z%])/g, (_, fl, w, pr, t) => { if (t === '%') return '%'; const v = a[i++]; if (v === undefined) return ''; let s; const n = num(v); if (t === 's' || t === 'r') s = str(v, t === 'r'); else if ('diu'.includes(t)) s = String(Math.trunc(n)); else if ('fF'.includes(t)) s = Number(n).toFixed(pr ?? 6); else if (t === 'c') s = typeof v === 'string' ? v : String.fromCharCode(n); else if ('xX'.includes(t)) s = Math.trunc(n).toString(16); else if (t === 'g') s = String(+Number(n).toPrecision(pr || 6)); else if (t === 'e') s = Number(n).toExponential(pr ?? 6); else s = str(v); if (fl.includes('+') && n >= 0) s = '+' + s; const W = +w || 0; return fl.includes('-') ? s.padEnd(W) : s.padStart(W, fl.includes('0') ? '0' : ' '); }); }

export class Interp {
  constructor(ast, { globals, out, budget = 3000 }) {
    this.ast = ast; this.cpp = ast.lang === 'cpp'; this.out = out; this.budget = budget; this.ops = 0; this.depth = 0; this.line = 0;
    this.base = new Env(null); for (const k in globals) this.base.v.set(k, { v: globals[k] }); this.G = new Env(this.base, true); this._builtins();
  }
  err(m, n, type) { throw new LangError(m, n?.line ?? this.line, type); }
  truth(x) { if (x instanceof Fl) return x.v !== 0; if (Array.isArray(x)) return x.length > 0; if (x instanceof Map || x instanceof Set) return x.size > 0; return !!x; }

  *main() { yield* this.block(this.ast.body, this.G); }
  fn(name) { const c = this.G.v.get(name); return c?.v instanceof Func ? c.v : null; }

  *block(b, env) { for (const s of b) { const r = yield* this.stmt(s, env); if (r) return r; } }
  *scoped(b, env) { return yield* this.block(b, this.cpp ? new Env(env) : env); }
  fenv(env) { let e = env; while (!e.fn) e = e.up; return e; }

  *stmt(s, env) {
    this.line = s.line; if (++this.ops > this.budget) { this.ops = 0; yield; }
    switch (s.k) {
      case 'expr': yield* this.ev(s.e, env); return;
      case 'assign': { const v = yield* this.ev(s.e, env); for (const t of s.tg) yield* this.set(t, v, env); return; }
      case 'aug': { const a = yield* this.ev(s.tg, env), b = yield* this.ev(s.e, env); if (Array.isArray(a) && !(a instanceof Tup) && s.op === '+') { a.push(...this.iter(b, s)); return; } yield* this.set(s.tg, this.binop(s.op, a, b, s), env); return; }
      case 'var': { const v = yield* this.initVar(s, env); env.v.set(s.n, { v, ty: s.ty.ref ? null : s.ty.kind, isC: s.ty.isC }); return; }
      case 'if': if (this.truth(yield* this.ev(s.c, env))) return yield* this.scoped(s.a, env); if (s.b) return yield* this.scoped(s.b, env); return;
      case 'while': while (this.truth(yield* this.ev(s.c, env))) { if (++this.ops > this.budget) { this.ops = 0; yield; } const r = yield* this.scoped(s.body, env); if (r === BRK) return; if (r && r !== CNT) return r; } if (s.els) return yield* this.block(s.els, env); return;
      case 'dowhile': do { if (++this.ops > this.budget) { this.ops = 0; yield; } const r = yield* this.scoped(s.body, env); if (r === BRK) return; if (r && r !== CNT) return r; } while (this.truth(yield* this.ev(s.c, env))); return;
      case 'cfor': { const e = new Env(env); yield* this.block(s.init, e); while (!s.c || this.truth(yield* this.ev(s.c, e))) { if (++this.ops > this.budget) { this.ops = 0; yield; } const r = yield* this.scoped(s.body, e); if (r === BRK) return; if (r && r !== CNT) return r; if (s.st) yield* this.ev(s.st, e); } return; }
      case 'for': { const it = this.iter(yield* this.ev(s.it, env), s); for (const v of it) { if (++this.ops > this.budget) { this.ops = 0; yield; } const e = s.decl ? new Env(env) : env; if (s.decl) e.v.set(s.tg.n, { v }); else yield* this.set(s.tg, v, e); const r = yield* this.scoped(s.body, e); if (r === BRK) return; if (r && r !== CNT) return r; } if (s.els) return yield* this.block(s.els, env); return; }
      case 'break': return BRK; case 'continue': return CNT; case 'pass': return; case 'return': return { ret: s.e ? yield* this.ev(s.e, env) : null };
      case 'block': return yield* this.block(s.body, new Env(env));
      case 'def': { const ps = []; for (const q of s.ps) ps.push({ ...q, dv: q.d ? yield* this.ev(q.d, env) : undefined }); env.v.set(s.n, { v: new Func(s.n, ps, s.body, env, { ret: s.ret, method: s.method }) }); return; }
      case 'class': { const e = new Env(env); e.comp = true; const b = s.base ? this.look(s.base, env, s) : null, fields = []; for (const d of s.body) { if (d.k === 'var') fields.push(d); else yield* this.stmt(d, e); } const m = new Map(); for (const [k, c] of e.v) m.set(k, c.v); env.v.set(s.n, { v: new Cls(s.n, b instanceof Cls ? b : null, m, fields) }); return; }
      case 'global': { const f = this.fenv(env); f.gl ??= new Set(); s.n.forEach(n => f.gl.add(n)); return; }
      case 'del': { const t = s.e; if (t.k === 'name') this.fenv(env).v.delete(t.n); else if (t.k === 'idx') { const o = yield* this.ev(t.o, env), i = yield* this.ev(t.i, env); if (o instanceof Map) o.delete(key(i)); else o.splice(num(i) < 0 ? o.length + num(i) : num(i), 1); } return; }
      case 'assert': if (!this.truth(yield* this.ev(s.c, env))) this.err('assert thất bại' + (s.m ? ': ' + str(yield* this.ev(s.m, env)) : ''), s, 'AssertionError'); return;
      case 'raise': { const e = s.e ? yield* this.ev(s.e, env) : null; if (e instanceof Inst) { const x = new LangError(e.c.n, s.line, e.c.n); x.obj = e; throw x; } this.err(e?.msg ?? str(e), s, e?.type ?? 'Exception'); return; }
      case 'try': {
        let r; try { r = yield* this.block(s.body, env); } catch (x) {
          if (!(x instanceof LangError) || x.stop) { if (s.fin) yield* this.block(s.fin, env); throw x; } let done = false;
          for (const h of s.h) { let ok = !h.ty; if (h.ty) { const ty = yield* this.ev(h.ty, env), L = ty instanceof Tup ? [...ty] : [ty]; ok = L.some(t => t?.exc === 'Exception' || t?.exc === x.type || (t instanceof Cls && x.obj?.c === t)); } if (!ok) continue; if (h.as) yield* this.set({ k: 'name', n: h.as }, x.obj ?? x.message, env); r = yield* this.block(h.body, env); done = true; break; }
          if (!done) { if (s.fin) yield* this.block(s.fin, env); throw x; }
        } if (s.fin) r = (yield* this.block(s.fin, env)) || r; return r;
      }
      case 'switch': { const v = num(yield* this.ev(s.e, env)); let on = -1; for (let i = 0; i < s.cs.length && on < 0; i++) if (s.cs[i].v && this.eq(yield* this.ev(s.cs[i].v, env), v)) on = i; if (on < 0) on = s.cs.findIndex(c => !c.v); if (on < 0) return; const e = new Env(env); for (let i = on; i < s.cs.length; i++) { const r = yield* this.block(s.cs[i].body, e); if (r === BRK) return; if (r) return r; } return; }
    }
    this.err('Lệnh chưa hỗ trợ: ' + s.k, s);
  }

  cast(v, kind, n) { if (kind === 'int') { if (v instanceof Enum) return v.v; return typeof v === 'string' ? this.err('Không thể gán chuỗi vào số nguyên', n) : Math.trunc(num(v)); } if (kind === 'float') return isNum(v) || typeof v === 'boolean' ? mkf(num(v)) : v; if (kind === 'bool') return this.truth(v); return v; }
  *initVar(s, env) {
    const ty = s.ty, zero = k => (k === 'int' ? 0 : k === 'float' ? new Fl(0) : k === 'bool' ? false : k === 'string' ? '' : null);
    if (s.dims.length) { const d = []; for (const x of s.dims) d.push(x ? num(yield* this.ev(x, env)) : null); const iv = s.init ? yield* this.ev(s.init, env) : null; if (typeof iv === 'string') return iv; const mk = (i, src) => { const n = d[i] ?? src?.length ?? 0; return Array.from({ length: n }, (_, j) => (i + 1 < d.length ? mk(i + 1, src?.[j]) : src && j < src.length ? this.cast(src[j], ty.kind, s) : zero(ty.kind))); }; return mk(0, iv); }
    if (ty.kind === 'vector') { const ek = ty.inner?.kind; if (s.init) { const v = yield* this.ev(s.init, env); return Array.isArray(v) ? v.map(x => this.cast(x, ek, s)) : v; } if (s.ctor?.length) { const n = num(yield* this.ev(s.ctor[0], env)), f = s.ctor[1] ? yield* this.ev(s.ctor[1], env) : zero(ek); return Array(n).fill(f); } if (ty.size) return Array(num(yield* this.ev(ty.size, env))).fill(zero(ek)); return []; }
    if (ty.kind === 'host' || ty.kind === 'color' || ty.kind === 'user') {
      if (s.init) return yield* this.ev(s.init, env); const a = []; for (const x of s.ctor || []) a.push(yield* this.ev(x, env)); const c = this.look(ty.n, env, s);
      if (c instanceof Cls && s.ctor?.length && !c.find('__init__')) { const o = yield* this.call(c, [], {}, s); c.fields.forEach((f, i) => { if (i < a.length) o.f.set(f.n, this.cast(a[i], f.ty.kind, s)); }); return o; } return c instanceof Enum ? c : yield* this.call(c, a, {}, s);
    }
    if (s.init) { const v = yield* this.ev(s.init, env); return ty.ref ? v : this.cast(v, ty.kind, s); } if (s.ctor?.length) return this.cast(yield* this.ev(s.ctor[0], env), ty.kind, s); return zero(ty.kind);
  }

  look(n, env, node) {
    const e = env.has(n); if (e) { if (e.v.has(n)) return e.v.get(n).v; return e.self.f.has(n) ? e.self.f.get(n) : this.bind(e.self.c.find(n), e.self); }
    const alt = snake(n), b = this.base.v.get(alt); if (this.cpp && b && !/^[a-z]/.test(n)) return b.v;
    const names = new Set(); for (let q = env; q; q = q.up) for (const k of q.v.keys()) names.add(k); const g = near(n, names); this.err(`Chưa khai báo "${n}"${g ? `, có phải ý bạn là "${g}"?` : ''}`, node, 'NameError');
  }
  bind(f, self) { return f instanceof Func ? new Func(f.n, f.ps, f.body, f.env, { ...f, self }) : f; }
  *set(t, v, env) {
    if (t.k === 'name') {
      if (this.cpp) { const e = env.has(t.n); if (!e || e === this.base) { if (env === this.G) { this.G.v.set(t.n, { v }); return; } if (e && typeof e.v.get(t.n).v === 'boolean') { e.v.get(t.n).v = v; return; } this.err(`Chưa khai báo biến "${t.n}"`, t); } if (!e.v.has(t.n)) { e.self.f.set(t.n, v); return; } const c = e.v.get(t.n); if (c.isC) this.err(`"${t.n}" là hằng (const), không thể gán lại`, t); c.v = c.ty ? this.cast(v, c.ty, t) : v; return; }
      const f = this.fenv(env); if (f.gl?.has(t.n)) { const e = f.up?.has(t.n); (e && e !== this.base ? e : this.G).v.set(t.n, { v }); } else (env.comp ? env : f).v.set(t.n, { v }); return;
    }
    if (t.k === 'tuple' || t.k === 'list') { const a = this.iter(v, t); if (a.length !== t.e.length) this.err(`Cần ${t.e.length} giá trị nhưng có ${a.length}`, t, 'ValueError'); for (let i = 0; i < a.length; i++) yield* this.set(t.e[i], a[i], env); return; }
    if (t.k === 'attr') { const o = yield* this.ev(t.o, env); if (o instanceof Inst) { const fd = o.c.fields?.find(f => f.n === t.n); o.f.set(t.n, fd ? this.cast(v, fd.ty.kind, t) : v); return; } if (o instanceof Cls) { o.m.set(t.n, v); return; } this.err(`Không thể gán thuộc tính "${t.n}"`, t); }
    if (t.k === 'idx') { const o = yield* this.ev(t.o, env), i = yield* this.ev(t.i, env); if (o instanceof Map) { o.set(key(i), [i, v]); return; } if (!Array.isArray(o) || o instanceof Tup) this.err(`Không thể gán phần tử của ${typeName(o)}`, t, 'TypeError'); o[this.at(o, i, t)] = v; return; }
    this.err('Không thể gán', t);
  }
  at(o, i, n) { let k = num(i); if (!Number.isInteger(k)) this.err('Chỉ số phải là số nguyên', n, 'TypeError'); if (k < 0 && !this.cpp) k += o.length; if (k < 0 || k >= o.length) this.err(`Chỉ số ${num(i)} vượt ngoài danh sách có ${o.length} phần tử`, n, 'IndexError'); return k; }
  iter(v, n) { if (typeof v === 'string') return [...v]; if (Array.isArray(v)) return v; if (v instanceof Map) return [...v.values()].map(e => e[0]); if (v instanceof Set) return [...v]; if (v?.[Symbol.iterator]) return v; this.err(`Không lặp được trên ${typeName(v)}`, n, 'TypeError'); }
  eq(a, b) { a = num(a); b = num(b); if (a instanceof Enum && b instanceof Enum) return a.n === b.n && a.g === b.g; if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => this.eq(x, b[i])); return (a ?? null) === (b ?? null); }

  binop(op, a, b, n) {
    if (a instanceof Host && a.shl && op === '<<') { a.shl(b); return a; }
    if (a instanceof Enum) a = a.v; if (b instanceof Enum) b = b.v; const na = isNum(a) || typeof a === 'boolean', nb = isNum(b) || typeof b === 'boolean';
    if (na && nb) {
      const f = isF(a) || isF(b), x = num(a), y = num(b); let r;
      switch (op) { case '+': r = x + y; break; case '-': r = x - y; break; case '*': r = x * y; break;
        case '/': if (y === 0) { if (this.cpp && f) return x / y; this.err('Chia cho 0', n, 'ZeroDivisionError'); } if (this.cpp) { r = f ? x / y : Math.trunc(x / y); break; } return mkf(x / y);
        case '//': if (y === 0) this.err('Chia cho 0', n, 'ZeroDivisionError'); r = Math.floor(x / y); break; case '%': if (y === 0) this.err('Chia cho 0', n, 'ZeroDivisionError'); r = this.cpp ? x % y : x - y * Math.floor(x / y); break;
        case '**': r = x ** y; if (y < 0) return mkf(r); break; case '&': return x & y; case '|': return x | y; case '^': return x ^ y; case '<<': return x << y; case '>>': return x >> y; }
      return f ? mkf(r) : r;
    }
    if (op === '+') { if (typeof a === 'string' && typeof b === 'string') return a + b; if (this.cpp && typeof a === 'string') return a + String.fromCharCode(num(b)); if (Array.isArray(a) && Array.isArray(b)) return a instanceof Tup ? Tup.from([...a, ...b]) : [...a, ...b]; }
    if (op === '*') { if (typeof a === 'string' && nb) return a.repeat(Math.max(0, num(b))); if (Array.isArray(a) && nb) { const r = []; for (let i = 0; i < num(b); i++) r.push(...a); return a instanceof Tup ? Tup.from(r) : r; } if (na && !nb) return this.binop('*', b, a, n); }
    if (op === '%' && typeof a === 'string') return printf(a, b instanceof Tup ? [...b] : [b]); if (op === '-' && a instanceof Set) return new Set([...a].filter(x => !b.has(x)));
    this.err(`Không thực hiện được ${typeName(a)} ${op} ${typeName(b)}${op === '+' && (typeof a === 'string' || typeof b === 'string') ? '. Hãy dùng str(...) để đổi sang chuỗi' : ''}`, n, 'TypeError');
  }
  cmp(op, a, b, n) {
    switch (op) { case '==': return this.eq(a, b); case '!=': return !this.eq(a, b); case 'is': return (a ?? null) === (b ?? null) || this.eq(a, b); case 'is not': return !this.eq(a, b); case 'in': case 'not in': { const r = typeof b === 'string' ? b.includes(a) : b instanceof Map ? b.has(key(a)) : b instanceof Set ? b.has(key(a)) : this.iter(b, n).some(x => this.eq(x, a)); return op === 'in' ? r : !r; } }
    if (a instanceof Enum) a = a.v; if (b instanceof Enum) b = b.v; let x = num(a), y = num(b); if (Array.isArray(x) && Array.isArray(y)) { let i = 0; while (i < x.length && i < y.length && this.eq(x[i], y[i])) i++; if (i >= x.length || i >= y.length) { x = x.length; y = y.length; } else return this.cmp(op, x[i], y[i], n); }
    if (x === null || y === null || x === undefined || y === undefined || typeof x !== typeof y) this.err(`Không so sánh được ${typeName(a)} ${op} ${typeName(b)}`, n, 'TypeError'); return op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y;
  }

  *ev(e, env) {
    switch (e.k) {
      case 'num': return e.fl ? mkf(e.v) : e.v; case 'str': return e.v; case 'bool': return e.v; case 'none': return null; case 'name': return this.look(e.n, env, e);
      case 'fstr': { let s = ''; for (const q of e.parts) s += typeof q === 'string' ? q : (v => (q.fmt ? fmtSpec(v, q.fmt) : str(v)))(yield* this.ev(q.e, env)); return s; }
      case 'bin': return this.binop(e.op, yield* this.ev(e.a, env), yield* this.ev(e.b, env), e);
      case 'un': { const v = yield* this.ev(e.a, env); if (!isNum(v) && typeof v !== 'boolean') this.err(`Không đổi dấu được ${typeName(v)}`, e, 'TypeError'); const x = num(v), r = e.op === '-' ? -x : e.op === '~' ? ~x : x; return isF(v) ? mkf(r) : r; }
      case 'not': return !this.truth(yield* this.ev(e.a, env)); case 'and': { const a = yield* this.ev(e.a, env); if (!this.truth(a)) return e.bool ? false : a; const b = yield* this.ev(e.b, env); return e.bool ? this.truth(b) : b; } case 'or': { const a = yield* this.ev(e.a, env); if (this.truth(a)) return e.bool ? true : a; const b = yield* this.ev(e.b, env); return e.bool ? this.truth(b) : b; }
      case 'cmp': { let a = yield* this.ev(e.a, env); for (let i = 0; i < e.ops.length; i++) { const b = yield* this.ev(e.rs[i], env); if (!this.cmp(e.ops[i], a, b, e)) return false; a = b; } return true; }
      case 'cond': return this.truth(yield* this.ev(e.c, env)) ? yield* this.ev(e.a, env) : yield* this.ev(e.b, env); case 'comma': yield* this.ev(e.a, env); return yield* this.ev(e.b, env);
      case 'list': { const r = []; for (const x of e.e) r.push(yield* this.ev(x, env)); return r; } case 'tuple': { const r = new Tup(); for (const x of e.e) r.push(yield* this.ev(x, env)); return r; } case 'set': { const r = new Set(); for (const x of e.e) r.add(key(yield* this.ev(x, env))); return r; }
      case 'dict': { const m = new Map(); for (let i = 0; i < e.ks.length; i++) { const k = yield* this.ev(e.ks[i], env); m.set(key(k), [k, yield* this.ev(e.vs[i], env)]); } return m; }
      case 'lambda': return new Func('lambda', e.ps, e.block || [{ k: 'return', e: e.body, line: e.line }], env, {});
      case 'comp': { const out = e.kind === 'dict' ? new Map() : [], self = this, E2 = new Env(env); E2.comp = true; const go = function* (i) { if (i === e.gens.length) { const k = yield* self.ev(e.e, E2); if (e.kind === 'dict') out.set(key(k), [k, yield* self.ev(e.v, E2)]); else out.push(k); return; } const g = e.gens[i]; for (const v of self.iter(yield* self.ev(g.it, E2), e)) { yield* self.set(g.tg, v, E2); let ok = true; for (const c of g.ifs) if (!self.truth(yield* self.ev(c, E2))) { ok = false; break; } if (ok) yield* go(i + 1); } }; yield* go(0); return out; }
      case 'cast': return this.cast(yield* this.ev(e.a, env), e.ty.kind, e);
      case 'aexpr': { let v = yield* this.ev(e.e, env); if (e.op) v = this.binop(e.op, yield* this.ev(e.tg, env), v, e); yield* this.set(e.tg, v, env); return v; }
      case 'inc': { const a = yield* this.ev(e.tg, env), b = this.binop('+', a, e.d, e); yield* this.set(e.tg, b, env); return e.pre ? b : a; }
      case 'attr': return this.attr(yield* this.ev(e.o, env), e.n, e);
      case 'idx': { const o = yield* this.ev(e.o, env); if (e.i?.k === 'slice') { const s = e.i, A = s.a ? num(yield* this.ev(s.a, env)) : null, B = s.b ? num(yield* this.ev(s.b, env)) : null, st = s.c ? num(yield* this.ev(s.c, env)) : 1; const a = typeof o === 'string' ? [...o] : [...this.iter(o, e)]; let r; if (st < 0) { r = a.reverse(); if (st !== -1) r = r.filter((_, i) => i % -st === 0); } else { r = a.slice(A ?? 0, B ?? undefined); if (st > 1) r = r.filter((_, i) => i % st === 0); } return typeof o === 'string' ? r.join('') : o instanceof Tup ? Tup.from(r) : r; } const i = yield* this.ev(e.i, env); if (o instanceof Map) { const v = o.get(key(i)); if (!v) this.err(`Không có khóa ${str(i, 1)}`, e, 'KeyError'); return v[1]; } if (typeof o === 'string') { const c = o[this.at(o, i, e)]; return this.cpp ? c.charCodeAt(0) : c; } if (!Array.isArray(o)) this.err(`Không lấy phần tử từ ${typeName(o)} được`, e, 'TypeError'); return o[this.at(o, i, e)]; }
      case 'call': { const f = yield* this.ev(e.f, env), a = []; for (const x of e.pos) { if (x.k === 'star') a.push(...this.iter(yield* this.ev(x.a, env), e)); else a.push(yield* this.ev(x, env)); } const kw = {}; for (const k in e.kw) kw[k] = yield* this.ev(e.kw[k], env); this.line = e.line; return yield* this.call(f, a, kw, e); }
    }
    this.err('Biểu thức chưa hỗ trợ: ' + e.k, e);
  }

  attr(o, n, node) {
    if (o instanceof Inst) { if (o.f.has(n)) return o.f.get(n); const m = o.c.find(n); if (m !== undefined) return this.bind(m, o); this.err(`${o.c.n} không có "${n}"`, node, 'AttributeError'); }
    if (o instanceof Cls) { const m = o.find(n); if (m !== undefined) return m; }
    if (o instanceof Host) { let v = o[n]; if (v === undefined) v = o[snake(n)]; if (v === undefined) { const g = near(snake(n), Object.keys(o).filter(k => !k.startsWith('__'))); this.err(`${o.__name} không có "${n}"${g ? `, có phải ý bạn là "${g}"?` : ''}`, node, 'AttributeError'); } return typeof v === 'function' ? Object.assign((...a) => v.apply(o, a), { params: v.params, kw: v.kw }) : v; }
    const m = this.method(o, n); if (m) return m; this.err(`${typeName(o)} không có "${n}"`, node, 'AttributeError');
  }
  *call(f, a, kw, n) {
    if (f instanceof Func) {
      if (this.depth > 180) this.err('Đệ quy quá sâu', n, 'RecursionError'); const env = new Env(f.env, true); let ps = f.ps; if (f.self) { env.self = this.cpp ? f.self : null; if (ps[0]) { env.v.set(ps[0].n, { v: f.self }); ps = ps.slice(1); } }
      let i = 0; for (const q of ps) { if (q.star) { env.v.set(q.n, { v: Tup.from(a.slice(i)) }); i = a.length; continue; } let v; if (i < a.length) v = a[i++]; else if (q.n in kw) v = kw[q.n]; else if (q.dv !== undefined) v = q.dv; else if (q.d) v = yield* this.ev(q.d, f.env); else this.err(`${f.n}() thiếu tham số "${q.n}"`, n, 'TypeError'); env.v.set(q.n, { v: q.ty && !q.ty.ref ? this.cast(v, q.ty.kind, n) : v, ty: q.ty && !q.ty.ref ? q.ty.kind : null }); }
      if (i < a.length) this.err(`${f.n}() nhận ${ps.length} tham số nhưng được truyền ${a.length}`, n, 'TypeError'); this.depth++; try { const r = yield* this.block(f.body, env); const v = r?.ret ?? null; return f.ret && f.ret.kind !== 'void' && !f.ret.ref ? this.cast(v, f.ret.kind, n) : v; } finally { this.depth--; }
    }
    if (f instanceof Cls) { const o = new Inst(f); for (let c = f, l = []; c; c = c.base) { l = c.fields || []; for (const d of l) if (!o.f.has(d.n)) o.f.set(d.n, yield* this.initVar(d, this.G)); } const init = f.find('__init__'); if (init) yield* this.call(this.bind(init, o), a, kw, n); else if (a.length && f.fields?.length) f.fields.forEach((d, i) => { if (i < a.length) o.f.set(d.n, a[i]); }); return o; }
    if (f instanceof Host && f.__call) { const h = f; f = Object.assign((...x) => h.__call(...x), { kw: h.__call.kw }); }
    if (typeof f !== 'function') this.err(`${typeName(f)} không phải là hàm`, n, 'TypeError');
    if (f.gen) return yield* f.gen(a, kw, n);
    for (const k in kw) { const i = f.params?.indexOf(k) ?? -1; if (i >= 0) a[i] = kw[k]; else if (f.kw) { a.push({ __kw: k, v: kw[k] }); } else this.err(`Không có tham số tên "${k}"`, n, 'TypeError'); }
    let r; try { r = f(...a); } catch (x) { if (x instanceof LangError) { x.line ??= n.line; throw x; } throw new LangError(x.message, n.line); }
    if (r instanceof Blocking) { while (!r.poll()) yield; r = r.value ? r.value() : null; } return r === undefined ? null : r;
  }

  method(o, n) {
    const I = this, E = (m, t) => { throw new LangError(m, null, t); };
    if (typeof o === 'string') return { upper: () => o.toUpperCase(), lower: () => o.toLowerCase(), strip: () => o.trim(), split: s => (s ? o.split(s) : o.trim().split(/\s+/)), join: a => I.iter(a).map(x => str(x)).join(o), replace: (a, b) => o.replaceAll(a, b), startswith: s => o.startsWith(s), endswith: s => o.endsWith(s), find: s => o.indexOf(s), isdigit: () => /^\d+$/.test(o), format: (...a) => { let i = 0; return o.replace(/\{(\d*)(?::([^}]*))?\}/g, (_, k, f) => fmtSpec(a[k === '' ? i++ : +k], f || '')); }, length: () => o.length, size: () => o.length, c_str: () => o, substr: (a, l) => o.substr(num(a), l === undefined ? undefined : num(l)), empty: () => !o, count: s => o.split(s).length - 1 }[n];
    if (Array.isArray(o)) { const sortM = Object.assign(() => 0, { gen: function* (a, kw) { const r = yield* I.sorted(o, kw); o.splice(0, o.length, ...r); return null; } }); const noCap = { length: () => o.length, size: () => o.length, append: x => { o.push(x); }, push_back: x => { o.push(x); }, emplace_back: x => { o.push(x); }, pop: i => { if (!o.length) E('Danh sách rỗng', 'IndexError'); return i === undefined ? o.pop() : o.splice(num(i), 1)[0]; }, pop_back: () => { o.pop(); }, clear: () => { o.length = 0; }, insert: (i, x) => { o.splice(num(i), 0, x); }, extend: a => { o.push(...I.iter(a)); }, remove: x => { const i = o.findIndex(v => I.eq(v, x)); if (i < 0) E('Không tìm thấy phần tử', 'ValueError'); o.splice(i, 1); }, index: x => { const i = o.findIndex(v => I.eq(v, x)); if (i < 0) E('Không tìm thấy phần tử', 'ValueError'); return i; }, count: x => o.filter(v => I.eq(v, x)).length, reverse: () => { o.reverse(); }, copy: () => [...o], sort: sortM, back: () => o.at(-1), front: () => o[0], empty: () => !o.length, at: i => o[I.at(o, i)], begin: () => 0, end: () => o.length }; return noCap[n]; }
    if (o instanceof Map) return { keys: () => [...o.values()].map(e => e[0]), values: () => [...o.values()].map(e => e[1]), items: () => [...o.values()].map(e => Tup.of(e[0], e[1])), get: (k, d = null) => o.get(key(k))?.[1] ?? d, pop: (k, d = null) => { const v = o.get(key(k)); o.delete(key(k)); return v ? v[1] : d; }, update: m => { for (const [k, v] of m) o.set(k, v); }, clear: () => o.clear(), setdefault: (k, d = null) => { if (!o.has(key(k))) o.set(key(k), [k, d]); return o.get(key(k))[1]; } }[n];
    if (o instanceof Set) return { add: x => { o.add(key(x)); }, remove: x => { o.delete(key(x)); }, discard: x => { o.delete(key(x)); }, clear: () => o.clear() }[n];
  }
  *sorted(a, kw) { const ks = []; for (const x of a) ks.push([kw.key ? yield* this.call(kw.key, [x], {}, { line: this.line }) : x, x]); ks.sort((p, q) => (this.eq(p[0], q[0]) ? 0 : this.cmp('<', p[0], q[0], { line: this.line }) ? -1 : 1)); const r = ks.map(k => k[1]); return this.truth(kw.reverse) ? r.reverse() : r; }

  _builtins() {
    const I = this, B = (o) => { for (const k in o) if (!this.base.v.has(k)) this.base.v.set(k, { v: o[k] }); }, gen = g => Object.assign(() => 0, { gen: g }), E = (m, t) => { throw new LangError(m, null, t); }, H = (n, m) => new Host(n, m);
    const mm = { pi: Math.PI, e: Math.E, inf: Infinity, tau: 2 * Math.PI }; for (const k of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sqrt', 'exp', 'hypot', 'log10', 'log2']) mm[k] = (...a) => mkf(Math[k](...a.map(num)));
    Object.assign(mm, { log: (x, b) => mkf(b === undefined ? Math.log(num(x)) : Math.log(num(x)) / Math.log(num(b))), pow: (a, b) => mkf(num(a) ** num(b)), fabs: x => mkf(Math.abs(num(x))), floor: x => (I.cpp ? mkf(Math.floor(num(x))) : Math.floor(num(x))), ceil: x => (I.cpp ? mkf(Math.ceil(num(x))) : Math.ceil(num(x))), degrees: x => mkf(num(x) * 180 / Math.PI), radians: x => mkf(num(x) * Math.PI / 180), copysign: (a, b) => mkf(Math.abs(num(a)) * (num(b) < 0 ? -1 : 1)), fmod: (a, b) => mkf(num(a) % num(b)), trunc: x => Math.trunc(num(x)), isnan: x => Number.isNaN(num(x)) });
    const mnx = s => gen(function* (a, kw) { const l = a.length === 1 && !isNum(a[0]) ? I.iter(a[0]) : a; if (!l.length) E('Danh sách rỗng', 'ValueError'); let b, bk; for (const x of l) { const k = kw.key ? yield* I.call(kw.key, [x], {}, { line: I.line }) : x; if (bk === undefined || I.cmp(s, k, bk, { line: I.line })) { b = x; bk = k; } } return b; });
    const rnd = H('random', { seed: () => null, getrandbits: n => Math.floor(Math.random() * 2 ** num(n)), randint: (a, b) => Math.floor(Math.random() * (num(b) - num(a) + 1)) + num(a), random: () => mkf(Math.random()), choice: a => a[Math.floor(Math.random() * a.length)], uniform: (a, b) => mkf(num(a) + Math.random() * (num(b) - num(a))), shuffle: a => { a.sort(() => Math.random() - 0.5); }, randrange: (a, b) => (b === undefined ? Math.floor(Math.random() * num(a)) : num(a) + Math.floor(Math.random() * (num(b) - num(a)))) });
    B({ abs: x => (isF(x) ? mkf(Math.abs(num(x))) : Math.abs(num(x))), min: mnx('<'), max: mnx('>') });
    if (this.cpp) {
      B({ ...mm, M_PI: Math.PI, fmin: (a, b) => mkf(Math.min(num(a), num(b))), fmax: (a, b) => mkf(Math.max(num(a), num(b))), round: x => mkf(Math.sign(num(x)) * Math.round(Math.abs(num(x)))), sgn: x => Math.sign(num(x)), rand: () => Math.floor(Math.random() * 32767), srand: () => null, printf: (f, ...a) => I.out(printf(f, a, 1)), to_string: x => (isF(x) ? num(x).toFixed(6) : str(x)), cout: H('cout', { shl: x => I.out(x?.endl ? '\n' : cstr(x)) }), endl: { endl: 1 }, clamp: (v, a, b) => (num(v) < num(a) ? a : num(v) > num(b) ? b : v) }); return;
    }
    const exc = {}; for (const k of ['Exception', 'ValueError', 'TypeError', 'IndexError', 'KeyError', 'ZeroDivisionError', 'RuntimeError', 'NameError', 'AttributeError']) exc[k] = Object.assign(m => ({ type: k, msg: m === undefined ? k : str(m) }), { exc: k });
    const ty = (n, f) => Object.assign(f, { tname: n });
    B({
      ...exc, __name__: '__main__', math: H('math', mm), random: rnd, urandom: rnd, print: Object.assign((...a) => { let sep = ' ', end = '\n'; const v = []; for (const x of a) if (x?.__kw) { if (x.__kw === 'sep') sep = x.v; if (x.__kw === 'end') end = x.v; } else v.push(str(x)); I.out(v.join(sep) + end); }, { kw: 1 }),
      len: x => x?.length ?? x?.size ?? E(`${typeName(x)} không có độ dài`, 'TypeError'), range: (a, b, c = 1) => { a = num(a); b = b === undefined ? undefined : num(b); c = num(c); if (b === undefined) { b = a; a = 0; } if (!c) E('Bước nhảy không được bằng 0', 'ValueError'); if (![a, b, c].every(Number.isInteger)) E('range() cần số nguyên', 'TypeError'); return { *[Symbol.iterator]() { for (let i = a; c > 0 ? i < b : i > b; i += c) yield i; }, get length() { return Math.max(0, Math.ceil((b - a) / c)); } }; },
      int: ty('int', x => { const v = typeof x === 'string' ? Number(x.trim()) : Math.trunc(num(x ?? 0)); if (Number.isNaN(v) || (typeof x === 'string' && !Number.isInteger(v))) E(`Không đổi được '${str(x)}' sang số nguyên`, 'ValueError'); return v; }), float: ty('float', x => { const v = Number(typeof x === 'string' ? x.trim() : num(x ?? 0)); if (Number.isNaN(v)) E(`Không đổi được '${str(x)}' sang số thực`, 'ValueError'); return mkf(v); }), str: ty('str', x => str(x)), bool: ty('bool', x => I.truth(x)),
      list: ty('list', x => (x === undefined ? [] : [...I.iter(x)])), tuple: ty('tuple', x => Tup.from(x === undefined ? [] : [...I.iter(x)])), dict: ty('dict', x => new Map(x ? [...x] : [])), set: ty('set', x => new Set(x ? [...I.iter(x)].map(key) : [])), enumerate: (a, s = 0) => [...I.iter(a)].map((x, i) => Tup.of(i + num(s), x)), zip: (...a) => { const l = a.map(x => [...I.iter(x)]); return Array.from({ length: Math.min(...l.map(x => x.length)) }, (_, i) => Tup.from(l.map(x => x[i]))); },
      sorted: gen(function* (a, kw) { return yield* I.sorted([...I.iter(a[0])], kw); }), reversed: a => [...I.iter(a)].reverse(), map: gen(function* (a) { const r = []; for (const x of I.iter(a[1])) r.push(yield* I.call(a[0], [x], {}, { line: I.line })); return r; }), filter: gen(function* (a) { const r = []; for (const x of I.iter(a[1])) if (I.truth(yield* I.call(a[0], [x], {}, { line: I.line }))) r.push(x); return r; }),
      sum: (a, s = 0) => [...I.iter(a)].reduce((p, c) => I.binop('+', p, c), s), any: a => [...I.iter(a)].some(x => I.truth(x)), all: a => [...I.iter(a)].every(x => I.truth(x)), round: (x, n) => { const v = num(x); if (n === undefined || n === null) { const r = Math.round(v); return Math.abs(v % 1) === 0.5 && r % 2 ? r - 1 : r; } return mkf(+v.toFixed(num(n))); }, pow: (a, b) => I.binop('**', a, b), divmod: (a, b) => Tup.of(I.binop('//', a, b), I.binop('%', a, b)), chr: x => String.fromCharCode(num(x)), ord: x => x.charCodeAt(0), type: x => H('type', { toText: () => `<class '${typeName(x)}'>` }),
      Number: { tname: 'Number' }, isinstance: (x, t) => { const L = Array.isArray(t) ? t : [t], n = typeName(x); return L.some(k => (k instanceof Cls ? (() => { for (let c = x?.c; c; c = c.base) if (c === k) return true; return false; })() : k?.tname === n || (k?.tname === 'Number' && ['int', 'float', 'bool'].includes(n)) || (k?.tname === 'int' && n === 'bool'))); },
    });
  }
}
const cstr = x => (typeof x === 'boolean' ? String(+x) : isNum(x) ? String(+num(x).toPrecision(6)) : str(x));
function near(n, names) { let best = null, bd = Math.min(3, Math.ceil(n.length / 3)) + 0.5; for (const k of names) { const d = lev(n.toLowerCase(), k.toLowerCase()); if (d < bd) { bd = d; best = k; } } return best; }
function lev(a, b) { if (Math.abs(a.length - b.length) > 3) return 9; const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t; } } return d[b.length]; }
