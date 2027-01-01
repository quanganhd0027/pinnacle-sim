// Bộ đọc XML nhỏ cho khối lệnh (chạy được cả trong Node lẫn trình duyệt).
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' };
const un = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m));
export function parseXml(src) {
  const root = { tag: '#', at: {}, kids: [], text: '' }, st = [root], re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) { const top = st.at(-1); if (m[5] !== undefined) { top.text += un(m[5]); continue; } if (!m[2]) continue; const t = m[2].toLowerCase(); if (m[1]) { for (let i = st.length - 1; i > 0; i--) if (st[i].tag === t) { st.length = i; break; } continue; } const at = {}; for (const a of (m[3] || '').matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) at[a[1]] = un(a[2] ?? a[3]); const n = { tag: t, at, kids: [], text: '' }; top.kids.push(n); if (!m[4]) st.push(n); }
  return root;
}
