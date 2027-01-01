// Hình học dùng chung: pin, cup, C-channel có lỗ, bánh xe.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS } from '../core/constants.js';
export { THREE, mergeGeometries };

// xoay một biên dạng (r,y) theo tiết diện ba cạnh bo tròn (tri=0 là tròn)
export function loft(profile, tri, seg = 30, cap = true) {
  const pos = [], idx = [], n = profile.length;
  for (const [r, y, k = tri] of profile) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(3 * a), s = r * (1 + k * c) / (1 + Math.abs(k)); pos.push(Math.sin(a) * s, y, -Math.cos(a) * s); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  if (cap) { const c = pos.length / 3, top = (n - 1) * (seg + 1); pos.push(0, profile[n - 1][1], 0); for (let i = 0; i < seg; i++) idx.push(top + i, c, top + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); const m = g; m.computeVertexNormals(); f.dispose(); return m;
}
// nửa pin: gờ giữa + thân thuôn lõm, từ y=0 tới y=3.25
export const pinHalf = () => mergeGeometries([
  loft([[1.51, 0, 0.1], [1.51, 0.2, 0.1], [1.46, 0.24, 0.1]], 0.1), loft([[1.2, 0.23], [1.12, 0.7], [0.98, 1.3], [0.84, 2], [0.74, 2.7], [0.7, 3.14], [0.62, 3.25]], 0.2)].map(g => { g.deleteAttribute('uv'); return g; }));
// nửa cup: eo ở y=0, miệng loe ở y=3.24
const lathe = pts => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28); g.deleteAttribute('uv'); return g; };
export const cupHalf = () => lathe([[0, 0.02], [0.8, 0.02], [0.84, 0.3], [1.34, 3.24], [1.58, 3.24], [1.58, 2.98], [1.36, 2.92], [0.98, 0.34], [0.98, 0]]);

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o });
export const mats = () => ({
  red: std(COLORS.red, { roughness: 0.42 }), blue: std(COLORS.blue, { roughness: 0.42 }), yellow: std(COLORS.yellow, { roughness: 0.42 }),
  gray: std('#55565a', { roughness: 0.5, side: THREE.DoubleSide }), clear: std('#eef3f6', { transparent: true, opacity: 0.34, roughness: 0.12, side: THREE.DoubleSide, depthWrite: false }),
});

let holeTex; // ô lưới lỗ vuông bo góc bước 0.5"
function holes() {
  if (holeTex) return holeTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#000'; x.beginPath(); x.roundRect(20, 20, 24, 24, 6); x.fill();
  holeTex = new THREE.CanvasTexture(c); holeTex.wrapS = holeTex.wrapT = THREE.RepeatWrapping; holeTex.anisotropy = 8; return holeTex;
}
export const perforated = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.38, alphaMap: holes(), alphaTest: 0.5, side: THREE.DoubleSide, ...o });
const T = 0.07;
function plate(w, h, l, x = 0, y = 0, z = 0) { // tấm có UV theo lưới 0.5"
  const g = new THREE.BoxGeometry(w, h, l), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)], m = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), k = m.indexOf(Math.max(...m)), dims = [w, h, l], [i1, i2] = [0, 1, 2].filter(q => q !== k); const thin = Math.min(dims[i1], dims[i2]) < 0.2; thin ? u.setXY(i, 0, 0) : u.setXY(i, (a[i1] + dims[i1] / 2) / 0.5, (a[i2] + dims[i2] / 2) / 0.5); }
  g.translate(x, y, z); return g;
}
export const sheet = plate;
// C-channel nằm dọc trục z, đáy quay về -y
export const channel = (w, h, l) => mergeGeometries([plate(w, T, l, 0, -h / 2 + T / 2, 0), plate(T, h, l, -w / 2 + T / 2, 0, 0), plate(T, h, l, w / 2 - T / 2, 0, 0)]);

// Gộp mọi lưới đứng yên theo vật liệu để giảm lệnh vẽ; nút có userData.dyn giữ riêng vì chuyển động
export function compact(root) {
  root.updateMatrixWorld(true); const nodes = [root]; root.traverse(o => { if (o !== root && o.userData.dyn && !o.isMesh) nodes.push(o); });
  for (const n of nodes) { const by = new Map(), inv = n.matrixWorld.clone().invert(), gone = []; const walk = o => { for (const c of o.children) { if (c.userData.dyn) continue; if (c.isMesh) { const k = [].concat(c.material).map(m => m.uuid).join() + c.castShadow; if (Array.isArray(c.material)) { walk(c); continue; } if (!by.has(k)) by.set(k, { m: c.material, s: c.castShadow, g: [] }); const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); for (const a in g.attributes) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.applyMatrix4(inv.clone().multiply(c.matrixWorld)); by.get(k).g.push(g); gone.push(c); } walk(c); } }; walk(n);
    const keep = new Set(); for (const c of gone) c.traverse(x => { if (x !== c && (x.userData.dyn || Array.isArray(x.material))) keep.add(c); });
    for (const c of gone) { if (keep.has(c)) { c.geometry = new THREE.BufferGeometry(); c.visible = true; c.castShadow = false; } else c.removeFromParent(); } for (const { m, s, g } of by.values()) { const e = new THREE.Mesh(mergeGeometries(g), m); e.castShadow = s; e.receiveShadow = true; n.add(e); g.forEach(x => x.dispose()); } }
}
export const box = (w, h, l) => new THREE.BoxGeometry(w, h, l);
export const cyl = (r, l, seg = 24, axis = 'x', r2 = r) => { const g = new THREE.CylinderGeometry(r, r2, l, seg); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g; };

// bánh xe trục x: trả về [lốp/con lăn, vành]
export function wheel(type, d) {
  const r = d / 2, hub = [], tread = [];
  if (type === 'tank') { tread.push(new THREE.TorusGeometry(r - 0.24, 0.26, 10, 44).rotateY(Math.PI / 2).scale(1.9, 1, 1)); for (let i = 0; i < 30; i++) tread.push(box(0.95, 0.07, 0.13).translate(0, r - 0.02, 0).rotateX(i / 30 * 2 * Math.PI)); hub.push(cyl(r - 0.42, 0.5, 36)); }
  else {
    const mec = type === 'mecanum', n = 10; if (mec) for (const s of [-0.66, 0.66]) hub.push(cyl(r - 0.34, 0.1, 30).translate(s, 0, 0));
    for (const s of mec ? [0] : [-0.28, 0.28]) { for (let i = 0; i < n; i++) { const a = (i + (s > 0 ? 0.5 : 0)) / n * 2 * Math.PI, g = mec ? new THREE.CapsuleGeometry(0.34, 1.05, 4, 12).rotateZ(Math.PI / 2).rotateY(Math.PI / 4) : new THREE.CapsuleGeometry(0.22, 2 * Math.PI * (r - 0.25) / n * 0.5, 4, 8).rotateX(Math.PI / 2); g.translate(s, r - (mec ? 0.34 : 0.22), 0).rotateX(a); tread.push(g); } hub.push(cyl(r - (mec ? 0.5 : 0.36), mec ? 1.4 : 0.3, 30).translate(s, 0, 0)); }
  }
  for (let i = 0; i < 6; i++) hub.push(cyl(0.28, type === 'mecanum' ? 1.46 : type === 'tank' ? 0.62 : 0.92, 12).translate(0, r * 0.45, 0).rotateX(i * Math.PI / 3)); hub.push(cyl(0.42, type === 'mecanum' ? 1.8 : 1.15, 16));
  const clean = l => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })); return [clean(tread), clean(hub)];
}
export function label(text, { bg = '#fff', fg = '#1b365c', w = 256, h = 96, font = 64, border = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); if (border) { x.strokeStyle = border; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8); } x.fillStyle = fg; x.font = `700 ${font}px "Roboto Variable", Roboto, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4, w - 20); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
