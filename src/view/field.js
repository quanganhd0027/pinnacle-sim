// Sân Pinnacle: thảm, băng, thành sân, goal + AprilTag, roller, loader, driver box và kho.
import { THREE, mergeGeometries, std, box, cyl, label, pinHalf, cupHalf, mats, compact } from './geo.js';
import { TILE, HALF, WALL_H, WALL_T, TAPE, COLORS, GOALS, LOADERS, LOADER_D, LOADER_W, ROLLERS, ROLLER_LEN, ROLLER_Y, GOAL_BASE, TAGS, STEP } from '../core/constants.js';
import { loaderSlot } from '../core/layout.js';
import { quatY } from '../core/robot.js';
const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };

function floorTexture() {
  const S = 2808, k = S / (2 * HALF), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = COLORS.tile; x.fillRect(0, 0, S, S);
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 42000; i++) { const v = rnd() > 0.5; x.fillStyle = v ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)'; x.fillRect(rnd() * S, rnd() * S, 2.4, 2.4); }
  // mép ghép mộng đuôi én, hình 1.5.3: 9 răng mỗi ô, sâu 0.8"
  const seam = (px, pz, dx, dz) => { const n = 9, p = TILE / n, d = 0.8; x.beginPath(); for (let i = 0; i < n; i++) { const pts = [[i * p, 0], [(i + 0.36) * p, 0], [(i + 0.24) * p, d], [(i + 0.86) * p, d], [(i + 0.74) * p, 0], [(i + 1) * p, 0]]; for (const [a, b] of pts) { const X = (px + dx * a - Math.abs(dz) * b + HALF) * k, Y = (pz + dz * a - Math.abs(dx) * b + HALF) * k; i === 0 && a === 0 ? x.moveTo(X, Y) : x.lineTo(X, Y); } } x.stroke(); };
  x.strokeStyle = 'rgba(45,46,48,.62)'; x.lineWidth = 1.8; for (let i = -2; i <= 2; i++) for (let j = -3; j < 3; j++) { seam(i * TILE, j * TILE, 0, 1); seam(j * TILE, i * TILE, 1, 0); }
  x.fillStyle = '#fbfbfa'; const R = (a, b, w, h) => x.fillRect((a + HALF) * k, (b + HALF) * k, w * k, h * k); // băng nằm về phía tâm sân
  R(-TILE, -HALF, TAPE, 2 * HALF); R(TILE - TAPE, -HALF, TAPE, 2 * HALF); R(-TILE, -TILE, 2 * TILE, TAPE); R(-TILE, TILE - TAPE, 2 * TILE, TAPE);
  x.fillStyle = '#35363a'; x.font = `500 ${1.9 * k}px "Roboto Variable", Arial`; x.textAlign = 'center'; x.fillText('0°', HALF * k, 2.4 * k);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
export function tagTexture(id) { // 9x9, viền trắng rồi khung đen, giải mã từ hình 1.5.2
  const g = TAGS[id], c = document.createElement('canvas'); c.width = c.height = 180; const x = c.getContext('2d'), q = 20, p = (i, j, b) => { x.fillStyle = b ? '#0b0b0b' : '#fff'; x.fillRect(i * q, j * q, q, q); }; x.fillStyle = '#fff'; x.fillRect(0, 0, 180, 180);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const e = Math.max(Math.abs(i - 4), Math.abs(j - 4)); if (e === 2) p(i, j, true); }
  // vòng ngoài là bit dữ liệu (3 bit giữa mỗi cạnh), lõi 3x3 bên trong
  for (let i = 0; i < 3; i++) { p(3 + i, 0, g.t[i] === '#'); p(8, 3 + i, g.r[i] === '#'); p(3 + i, 8, g.b[i] === '#'); p(0, 3 + i, g.l[i] === '#'); for (let j = 0; j < 3; j++) p(3 + j, 3 + i, g.m[i][j] === '#'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}

function octagon(w, cut, h, bevel = 0.22) { const a = w / 2, s = new THREE.Shape(); s.moveTo(-a + cut, -a); for (const [x, y] of [[a - cut, -a], [a, -a + cut], [a, a - cut], [a - cut, a], [-a + cut, a], [-a, a - cut], [-a, -a + cut]]) s.lineTo(x, y); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, bevel, 0); }
function goal(g) { // côn trên cao 3.25", goal đen có thêm đế hộp
  const o = new THREE.Group(), col = { red: '#d81f2b', blue: COLORS.blueField, black: '#333437' }[g.color], m = std(col, { roughness: 0.48 }), baseH = g.h - 3.25, TH = 3.25, top = 1.62, bot = GOAL_BASE / 2 - 0.08, cB = 1.25, cT = 0.85;
  if (baseH > 0.1) o.add(mesh(octagon(GOAL_BASE, 1.15, baseH + 0.02), m));
  const ring = (a, c, y) => [[-a + c, -a], [a - c, -a], [a, -a + c], [a, a - c], [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c]].map(([x, z]) => [x, y, z]);
  const rs = [ring(bot, cB, baseH), ring(bot, cB, baseH + 0.35), ring(top, cT, g.h - 0.12), ring(top - 0.12, cT, g.h), ring(0.9, 0.5, g.h), ring(0.72, 0.4, g.h - 1.6)], pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < 8; i++) { const a = rs[j][i], b = rs[j][(i + 1) % 8], c = rs[j + 1][(i + 1) % 8], d = rs[j + 1][i]; tri(a, d, b); tri(b, d, c); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.computeVertexNormals(); o.add(mesh(q, std(col, { roughness: 0.48, side: THREE.DoubleSide })));
  const inn = mesh(box(1.3, 0.1, 1.3), std('#1d1e20')); inn.position.y = g.h - 1.55; o.add(inn);
  const tg = new THREE.MeshStandardMaterial({ map: tagTexture(g.tag), roughness: 0.7 }), fr = std(new THREE.Color(col).multiplyScalar(0.55), { roughness: 0.6 }), sl = Math.atan2(bot - top, TH - 0.47), yc = baseH + 1.5, rc = bot - (1.5 - 0.35) * Math.tan(sl);
  for (let i = 0; i < 4; i++) { const h = new THREE.Group(); h.rotation.y = i * Math.PI / 2; const f = mesh(box(2.1, 2.1, 0.08), fr, false), t = mesh(new THREE.PlaneGeometry(1.8, 1.8), tg, false); for (const [e, z] of [[f, 0.02], [t, 0.07]]) { const p = new THREE.Group(); p.position.set(0, yc, rc); p.rotation.x = -sl; e.position.z = z; p.add(e); h.add(p); } o.add(h); }
  for (let i = 0; i < 4; i++) { const s = mesh(cyl(0.11, 0.06, 10, 'y'), std('#f4f4f4'), false), a = i * Math.PI / 2; s.position.set(Math.sin(a) * (bot - 0.32), baseH + 0.37, Math.cos(a) * (bot - 0.32)); o.add(s); }
  o.position.set(g.x, 0, g.z); return o;
}
function walls() {
  const o = new THREE.Group(), rail = std('#dfe2e5', { metalness: 0.35, roughness: 0.4 }), dark = std('#2c2e31', { roughness: 0.6 }), glass = std('#dfeaf0', { transparent: true, opacity: 0.2, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), L = 2 * HALF + 2 * WALL_T;
  for (let s = 0; s < 4; s++) { const g = new THREE.Group(); g.rotation.y = s * Math.PI / 2; const z = HALF + WALL_T / 2; const add = (geo, m, x, y, zz = z, c = true) => { const e = mesh(geo, m, c); e.position.set(x, y, zz); g.add(e); };
    add(box(L, 1.1, WALL_T), rail, 0, 0.55); add(box(L, 1.0, WALL_T * 0.8), rail, 0, WALL_H - 0.5); add(box(L - 2, WALL_H - 2, 0.12), glass, 0, WALL_H / 2, HALF + 0.4, false);
    for (let i = -3; i <= 3; i++) add(box(0.9, WALL_H - 1.8, 0.9), rail, i * TILE, WALL_H / 2, HALF + 1.1); for (const i of [-1, 1]) add(box(1.8, WALL_H + 0.1, 1.8), dark, i * (HALF + 1), WALL_H / 2); o.add(g); }
  return o;
}
function roller(r) { // lăng trụ ba mặt trên đỉnh thành sân: [lên-trong, ngoài, xuống]
  const o = new THREE.Group(), spin = new THREE.Group(), R = 1.75, inr = R / 2; r.faces.forEach((c, i) => { const g = box(ROLLER_LEN - 1.3, 0.16, R * Math.sqrt(3) * 0.97), m = mesh(g, std(COLORS[c], { roughness: 0.45 })); const p = new THREE.Group(); p.rotation.x = [Math.PI / 3, -Math.PI / 3, Math.PI][i]; m.position.y = inr; p.add(m); spin.add(p); });
  const core = mesh(cyl(inr * 0.9, ROLLER_LEN - 1.4, 3), std('#33353a')); spin.add(core); o.add(spin); const br = std('#1e1f22', { roughness: 0.6 });
  for (const s of [-1, 1]) { const b = mesh(box(0.55, 3.1, 1.6), br); b.position.set(s * (ROLLER_LEN / 2 - 0.25), -0.5, 0.25); o.add(b); const e = mesh(cyl(1.75, 0.22, 3), br); e.position.x = s * (ROLLER_LEN / 2 - 0.62); spin.add(e); }
  const ax = mesh(cyl(0.2, ROLLER_LEN + 0.3, 12), std('#b9bec5', { metalness: 0.8, roughness: 0.3 })); o.add(ax); o.position.set(r.x, ROLLER_Y, r.z + Math.sign(r.z) * 1); if (r.dir > 0) o.rotation.y = 0; else o.rotation.y = Math.PI; o.userData.spin = spin; return o;
}
const tube = (pts, r, m) => { const g = new THREE.Group(); for (let i = 0; i < pts.length - 1; i++) { const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a), e = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m); e.position.copy(a).addScaledVector(d, 0.5); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(e); const k = mesh(new THREE.SphereGeometry(r, 10, 8), m); k.position.copy(b); g.add(k); } return g; };
function loader(l) { // khung hình thang màu liên minh, gài trên thành sân
  const o = new THREE.Group(), m = std(l.color === 'red' ? COLORS.red : COLORS.blueField, { roughness: 0.4 }), dk = std('#55585c', { metalness: 0.4 }), w = LOADER_W / 2 + 0.5, n = LOADER_W / 2 - 0.35, D = LOADER_D;
  const loop = y => [[-0.1, y, -w], [D, y, -n], [D, y, n], [-0.1, y, w]]; o.add(tube(loop(1), 0.17, m), tube(loop(8.6), 0.17, m), tube([[-2.6, WALL_H + 0.2, -w], [0.1, WALL_H + 0.2, -w], [0.1, 1, -w]], 0.17, m), tube([[-2.6, WALL_H + 0.2, w], [0.1, WALL_H + 0.2, w], [0.1, 1, w]], 0.17, m));
  for (const s of [-1, 1]) { o.add(tube([[D, 1, s * n], [D, 8.6, s * n]], 0.14, m)); const k = mesh(cyl(0.34, 0.5, 14, 'z'), std('#1c1d20')); k.position.set(0.7, WALL_H + 0.2, s * (w + 0.1)); o.add(k); }
  const bar = mesh(cyl(0.36, LOADER_W + 1.2, 16, 'z'), dk); bar.position.set(-2.4, WALL_H + 0.2, 0); o.add(bar); const fl = mesh(box(D - 0.3, 0.12, LOADER_W - 0.5), m); fl.position.set(D / 2, 0.3, 0); o.add(fl); o.position.set(l.x, 0, l.z); if (l.dir < 0) o.rotation.y = Math.PI; return o;
}
function driverBox(c) {
  const o = new THREE.Group(), s = c === 'red' ? -1 : 1, m = std(c === 'red' ? COLORS.red : COLORS.blueField, { roughness: 0.8 }), X = HALF + 7.4, line = (w, l, x, z) => { const e = mesh(box(w, 0.06, l), m, false); e.position.set(s * x, 0.03, z); o.add(e); }; line(0.9, 144.8, X, 0); for (const z of [-72, 72]) line(23, 0.9, X + 11.3, z); return o;
}
export function buildField() {
  const g = new THREE.Group(), mat = new THREE.Mesh(box(2 * HALF, 0.6, 2 * HALF), [std('#85878a'), std('#85878a'), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.94 }), std('#85878a'), std('#85878a'), std('#85878a')]); mat.position.y = -0.3; mat.receiveShadow = true; g.add(mat);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), std('#e9ebed', { roughness: 0.95 })); gnd.position.y = -0.62; gnd.receiveShadow = true; g.add(gnd); const w = walls(); g.add(w); for (const q of GOALS) g.add(goal(q)); const rollers = {}; for (const r of ROLLERS) { rollers[r.id] = roller(r); g.add(rollers[r.id]); } for (const l of LOADERS) g.add(loader(l));
  for (const c of ['red', 'blue']) { const b = driverBox(c); b.position.y = -0.6; g.add(b); } for (const k in rollers) rollers[k].userData.spin.userData.dyn = true; compact(g); return { group: g, rollers };
}

// Pin và cup vẽ bằng instancing: mỗi nửa một màu
const V = THREE.Vector3, ONE = new V(1, 1, 1), FLIP = new THREE.Quaternion(1, 0, 0, 0);
export class ObjectLayer {
  constructor(scene, max = 120) {
    const m = mats(), pg = pinHalf(), cg = cupHalf(); this.L = {}; for (const c of ['red', 'blue', 'yellow']) this.L['p' + c] = new THREE.InstancedMesh(pg, m[c], max); for (const c of ['gray', 'clear']) this.L['c' + c] = new THREE.InstancedMesh(cg, m[c], max);
    for (const k in this.L) { const e = this.L[k]; e.castShadow = k !== 'cclear'; e.receiveShadow = true; e.frustumCulled = false; if (k === 'cclear') e.renderOrder = 3; scene.add(e); } this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.p = new V(); this.M = new THREE.Matrix4();
  }
  begin() { for (const k in this.L) this.L[k].count = 0; }
  put(el, up, x, y, z, q) { // q đưa trục +y về hướng đầu trên của chồng
    const t = el.kind === 'pin' ? 'p' : 'c'; this.p.set(x, y, z); this.q.copy(q); const [hi, lo] = up ? [el.a, el.b] : [el.b, el.a]; for (const [c, f] of [[hi, 0], [lo, 1]]) { const e = this.L[t + c]; this.M.compose(this.p, f ? this.q2.copy(this.q).multiply(FLIP) : this.q, ONE); e.setMatrixAt(e.count++, this.M); }
  }
  end() { for (const k in this.L) this.L[k].instanceMatrix.needsUpdate = true; }
  sim(s) {
    const q = new THREE.Quaternion(), u = new V(), Y = new V(0, 1, 0); this.begin();
    for (const a of s.asms.values()) { const r = a.body.rotation(); q.set(r.x, r.y, r.z, r.w); a.items.forEach((it, i) => { const p = s.itemPos(a, i); this.put(it.el, it.up, p.x, p.y, p.z, q); }); }
    for (const r of s.robots) if (r.held) r.held.items.forEach((it, i) => { const p = r.heldPose(i); u.set(p.up.x, p.up.y, p.up.z); const f = r.held.from, b = r.held.blend ?? 1; q.setFromAxisAngle(new V(r.fx, 0, r.fz), r.tilt).multiply(new THREE.Quaternion().setFromAxisAngle(Y, -r.heading)); const k = f && b < 1 ? b * b * (3 - 2 * b) : 1; this.put(it.el, it.up, f ? f.x + (i ? 0 : 0) + (p.x - f.x) * k : p.x, f ? f.y + i * STEP * f.up.y * (1 - k) + (p.y - f.y) * k : p.y, f ? f.z + (p.z - f.z) * k : p.z, q); });
    this.supply(s); this.end();
  }
  supply(s) { // kho trong driver box, xếp như hình 3.0.2
    const Z = new V(0, 0, 1), X = new V(1, 0, 0), q = new THREE.Quaternion(), cz = [...Array(4)].map((_, i) => -41.2 + i * 4.13).concat([...Array(5)].map((_, i) => -21 + i * 4.13), [...Array(5)].map((_, i) => 3.5 + i * 4.13), [...Array(4)].map((_, i) => 27.8 + i * 4.13));
    for (const c of ['red', 'blue']) { const k = s.supply[c], d = c === 'red' ? -1 : 1, lie = (ax, sg) => q.setFromAxisAngle(ax, sg * Math.PI / 2); const Yb = -0.6;
      for (let i = 0; i < k.cup; i++) this.put({ kind: 'cup', a: 'clear', b: 'gray' }, true, d * (i < 18 ? 97.7 : 89.7), Yb + 1.58, i < 18 ? cz[i] : i % 2 ? 68.2 : -68.2, lie(Z, d)); for (let i = 0; i < k.ally; i++) this.put({ kind: 'pin', a: 'yellow', b: c }, true, d * 82.4, Yb + 1.45, i < 10 ? -23.4 + i * 5.15 : i % 2 ? 68.2 : -68.2, lie(Z, d)); for (let i = 0; i < k.yy; i++) this.put({ kind: 'pin', a: 'yellow', b: 'yellow' }, true, d * 90.3, Yb + 1.45, -21.9 + i * 8.7, lie(X, 1)); }
  }
}
export { mesh, tube };
