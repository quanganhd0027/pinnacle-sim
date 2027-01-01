// Lưu trong trình duyệt; mọi truy cập đều có thể thất bại nên bọc try.
const K = 'pinnacle.'; export const load = (k, d) => { try { const v = localStorage.getItem(K + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
export const save = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); return true; } catch { return false; } };
export const el = (t, p = {}, ...c) => { const e = document.createElement(t); for (const k in p) { const v = p[k]; if (v === undefined || v === null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k in e && !['list', 'type', 'for'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...c.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
export const $ = (s, r = document) => r.querySelector(s);
export const fill = (e, ...c) => { e.replaceChildren(...c.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
export const opts = (sel, list, v) => { fill(sel, list.map(([a, b]) => el('option', { value: a, text: b, selected: String(a) === String(v) }))); sel.value = v; return sel; };
