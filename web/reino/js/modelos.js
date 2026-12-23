/* Modelos hechos por código (low poly, colores planos y bordes biselados). Se sustituirán por .glb.
   Cada edificio: centrado en su huella, con el suelo en y = 0 y la fachada mirando a +z. */
import * as THREE from 'three';

const C = {piedra: '#9b968d', piedra2: '#837e76', madera: '#8a5f3a', madera2: '#6b4629', yeso: '#e3d3ae', paja: '#c9a24f', teja: '#a8503a', teja2: '#843b2c', pizarra: '#57606e',
  puerta: '#4a2f1c', ventana: '#2f4a5c', tela: '#b9423a', tela2: '#e8dcc0', agua: '#3f8fb5', hierro: '#4a4d52', dorado: '#d9a441', hoja: '#3f6b3a', hoja2: '#4f8045', tronco: '#6b4a30', roca: '#8b8781', roca2: '#736f6a'};

function sopa() {
  const pos = [], col = [], c = new THREE.Color(), v = new THREE.Vector3();
  const tri = (a, b, d, color) => { c.set(color); pos.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b); };
  const quad = (a, b, d, e, color) => { tri(a, b, d, color); tri(a, d, e, color); };
  /* añade una geometría de Three ya colocada */
  const geo = (g, color, m) => {
    const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position;
    c.set(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    g.dispose(); if (n !== g) n.dispose();
  };
  return {
    tri, quad, geo,
    /* caja con las aristas biseladas; (x, z) es el centro y y la base */
    caja(x, y, z, w, h, d, color, bisel) {
      const b = Math.min(bisel === undefined ? 0.06 : bisel, w / 3, h / 3, d / 3), H = [w / 2, h / 2, d / 2], o = [x, y + h / 2, z];
      const P = (s, eje) => [0, 1, 2].map(k => o[k] + s[k] * (H[k] - (k === eje ? 0 : b)));
      const cara = (pts, color) => {          // orienta cada cara hacia fuera
        const [a, q, r] = pts, ux = q[0] - a[0], uy = q[1] - a[1], uz = q[2] - a[2], wx = r[0] - a[0], wy = r[1] - a[1], wz = r[2] - a[2];
        const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
        const m = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length - o[k]);
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) pts = pts.slice().reverse();
        for (let i = 1; i + 1 < pts.length; i++) tri(pts[0], pts[i], pts[i + 1], color);
      };
      for (let eje = 0; eje < 3; eje++) for (const s of [-1, 1]) {
        const u = (eje + 1) % 3, t = (eje + 2) % 3;
        cara([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, k]) => { const g = [0, 0, 0]; g[eje] = s; g[u] = a; g[t] = k; return P(g, eje); }), color);
      }
      if (!b) return;
      for (let eje = 0; eje < 3; eje++) {
        const u = (eje + 1) % 3, t = (eje + 2) % 3;
        for (const su of [-1, 1]) for (const st of [-1, 1]) {
          const g = k => { const r = [0, 0, 0]; r[eje] = k; r[u] = su; r[t] = st; return r; };
          cara([P(g(-1), u), P(g(1), u), P(g(1), t), P(g(-1), t)], color);
        }
      }
      for (const a of [-1, 1]) for (const k of [-1, 1]) for (const e of [-1, 1]) cara([P([a, k, e], 0), P([a, k, e], 1), P([a, k, e], 2)], color);
    },
    /* tejado a dos aguas con la cumbrera a lo largo de x */
    tejado(x, y, z, w, h, d, color, hastial) {
      const a = [x - w / 2, y, z - d / 2], b = [x + w / 2, y, z - d / 2], e = [x + w / 2, y, z + d / 2], f = [x - w / 2, y, z + d / 2], g = [x - w / 2, y + h, z], i = [x + w / 2, y + h, z];
      quad(f, e, i, g, color); quad(b, a, g, i, color); tri(e, b, i, hastial || color); tri(a, f, g, hastial || color); quad(a, b, e, f, color);
    },
    cono(x, y, z, r, h, lados, color, giro) { geo(new THREE.ConeGeometry(r, h, lados), color, new THREE.Matrix4().makeRotationY(giro || 0).setPosition(x, y + h / 2, z)); },
    cilindro(x, y, z, r, h, lados, color, r2) { geo(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, h, lados), color, new THREE.Matrix4().makeTranslation(x, y + h / 2, z)); },
    fin() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
      return g;
    }
  };
}

/* casa genérica: zócalo de piedra, paredes, tejado, puerta y ventanas */
function casa(s, w, d, h, pared, techo, o = {}) {
  s.caja(0, 0, 0, w + 0.1, 0.22, d + 0.1, C.piedra2);
  s.caja(0, 0.2, 0, w, h, d, pared);
  s.tejado(0, h + 0.2, 0, w + 0.3, o.alto || d * 0.42, d + 0.35, techo, pared);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) s.caja(x, 0.2, z, 0.14, h, 0.14, C.madera2, 0.03);
  s.caja(o.puerta || 0, 0.2, d / 2 + 0.02, 0.42, 0.7, 0.08, C.puerta, 0.02);
  for (const x of o.ventanas || [-w * 0.3, w * 0.3]) s.caja(x, 0.2 + h * 0.42, d / 2 + 0.02, 0.3, 0.3, 0.06, C.ventana, 0.02);
  for (const x of [-w / 2 - 0.02, w / 2 + 0.02]) s.caja(x, 0.2 + h * 0.42, 0, 0.06, 0.3, 0.34, C.ventana, 0.02);
  if (o.chimenea) s.caja(w * 0.28, h + 0.2, -d * 0.2, 0.28, d * 0.45, 0.28, C.piedra);
}
function bandera(s, x, y, z, alto, color) {
  s.cilindro(x, y, z, 0.035, alto, 5, C.madera2);
  s.caja(x + 0.27, y + alto - 0.36, z, 0.5, 0.32, 0.04, color, 0.01);
}

const EDIF = {
  casa_p: s => casa(s, 1.55, 1.45, 0.95, C.yeso, C.paja, {ventanas: [-0.5], puerta: 0.2, chimenea: true}),
  casa_m: s => casa(s, 2.45, 2.1, 1.2, C.yeso, C.teja, {chimenea: true}),
  casa_real: s => {
    s.caja(0, 0, 0, 5.6, 0.35, 5.4, C.piedra2);
    s.caja(0, 0.3, -0.6, 4.2, 2.1, 3, C.piedra, 0.1);
    s.tejado(0, 2.4, -0.6, 4.6, 1.5, 3.4, C.teja2, C.piedra);
    for (const x of [-2.2, 2.2]) {
      s.cilindro(x, 0.3, 0.9, 0.75, 3, 8, C.piedra);
      s.cilindro(x, 3.3, 0.9, 0.88, 0.25, 8, C.piedra2);
      s.cono(x, 3.55, 0.9, 0.95, 1.4, 8, C.pizarra);
      bandera(s, x, 4.8, 0.9, 0.9, C.tela);
      s.caja(x, 1.7, 1.65, 0.24, 0.5, 0.08, C.ventana, 0.02);
    }
    s.caja(0, 0.3, 1, 1.5, 1.5, 0.5, C.piedra2, 0.08);
    s.caja(0, 0.35, 1.27, 0.85, 1.1, 0.08, C.puerta, 0.03);
    for (const x of [-1.25, 1.25]) s.caja(x, 1.2, 0.92, 0.35, 0.6, 0.08, C.ventana, 0.02);
    s.caja(0, 0, 2.55, 1.6, 0.18, 0.5, C.piedra);
  },
  taberna: s => {
    casa(s, 3.4, 2.3, 1.35, C.madera, C.teja, {puerta: -0.6, ventanas: [0.4, 1.2], chimenea: true});
    s.cilindro(1.5, 0, 1.35, 0.24, 0.55, 8, C.madera2); s.cilindro(1.05, 0, 1.4, 0.2, 0.45, 8, C.madera);
    s.caja(-1.35, 1.15, 1.35, 0.55, 0.42, 0.06, C.dorado, 0.02); s.caja(-1.35, 1.55, 1.25, 0.08, 0.08, 0.35, C.hierro, 0.01);
  },
  posada: s => {
    casa(s, 3.3, 3, 2.15, C.yeso, C.pizarra, {ventanas: [-1.1, 1.1], chimenea: true, alto: 1.3});
    s.caja(0, 1.25, 0, 3.4, 0.16, 3.1, C.madera2, 0.03);
    for (const x of [-1.1, 0, 1.1]) s.caja(x, 1.65, 1.53, 0.32, 0.36, 0.06, C.ventana, 0.02);
    s.caja(0, 1.05, 1.75, 1.2, 0.1, 0.55, C.tela, 0.02);
  },
  pozo: s => {
    s.cilindro(0, 0, 0, 0.42, 0.42, 8, C.piedra); s.cilindro(0, 0.4, 0, 0.3, 0.04, 8, C.agua);
    for (const x of [-0.36, 0.36]) s.caja(x, 0.4, 0, 0.09, 0.8, 0.09, C.madera2, 0.02);
    s.tejado(0, 1.2, 0, 1, 0.35, 0.75, C.teja); s.cilindro(0, 0.72, 0, 0.08, 0.18, 6, C.madera);
  },
  tienda: s => {
    casa(s, 2.4, 1.9, 1.15, C.yeso, C.teja2, {ventanas: [-0.75], puerta: 0.55});
    s.caja(-0.55, 0.45, 1.3, 1.25, 0.16, 0.5, C.madera, 0.03);
    for (let k = 0; k < 5; k++) s.caja(-1.05 + k * 0.25, 1.1, 1.25, 0.25, 0.07, 0.62, k % 2 ? C.tela2 : C.tela, 0.01);
    for (const x of [-1.1, 0]) s.caja(x, 0, 1.45, 0.08, 1.1, 0.08, C.madera2, 0.02);
    for (let k = 0; k < 3; k++) s.caja(-0.9 + k * 0.35, 0.62, 1.3, 0.22, 0.18, 0.22, [C.dorado, C.hoja2, C.tela][k], 0.05);
  },
  herreria: s => {
    casa(s, 2.4, 1.7, 1.15, C.piedra, C.pizarra, {ventanas: [-0.7], puerta: 0.3});
    s.caja(0.85, 0, -0.75, 0.55, 2.4, 0.55, C.piedra2);
    s.caja(-0.75, 0, 1.2, 0.3, 0.28, 0.3, C.madera2); s.caja(-0.75, 0.28, 1.2, 0.55, 0.16, 0.24, C.hierro, 0.04);
    s.caja(0.95, 0, 1.2, 0.6, 0.4, 0.45, C.piedra2); s.caja(0.95, 0.4, 1.2, 0.4, 0.06, 0.3, '#e0602a', 0.01);
  },
  torre: s => {
    for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) s.caja(x, 0, z, 0.2, 2.9, 0.2, C.madera2, 0.04);
    for (const y of [0.9, 1.9]) for (const k of [-0.65, 0.65]) { s.caja(0, y, k, 1.4, 0.1, 0.1, C.madera, 0.02); s.caja(k, y, 0, 0.1, 0.1, 1.4, C.madera, 0.02); }
    s.caja(0, 2.8, 0, 1.8, 0.18, 1.8, C.madera);
    for (const k of [-0.85, 0.85]) { s.caja(0, 3.3, k, 1.8, 0.14, 0.1, C.madera2, 0.02); s.caja(k, 3.3, 0, 0.1, 0.14, 1.8, C.madera2, 0.02); }
    for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) s.caja(x, 2.98, z, 0.12, 1.2, 0.12, C.madera2, 0.02);
    s.cono(0, 4.15, 0, 1.45, 0.9, 4, C.paja, Math.PI / 4);
    bandera(s, 0, 4.9, 0, 0.8, C.tela);
  },
  /* empalizada: poste central y medios tramos hacia +x, que se repiten hacia cada vecino */
  poste: s => { s.cilindro(0, 0, 0, 0.17, 1.05, 6, C.madera2); s.cono(0, 1.05, 0, 0.17, 0.28, 6, C.madera); },
  tramo: s => {
    for (const x of [0.17, 0.39]) { s.cilindro(x, 0, 0, 0.115, 0.88 + (x > 0.3 ? 0.06 : 0), 6, C.madera); s.cono(x, x > 0.3 ? 0.94 : 0.88, 0, 0.115, 0.2, 6, C.madera); }
    s.caja(0.25, 0.55, 0.11, 0.5, 0.09, 0.06, C.madera2, 0.01);
  },
  puerta: s => {
    for (const x of [-0.45, 0.45]) { s.caja(x, 0, 0, 0.16, 1.55, 0.3, C.madera2, 0.04); s.cono(x, 1.55, 0, 0.14, 0.25, 4, C.madera, Math.PI / 4); }
    s.caja(0, 1.25, 0, 1.06, 0.18, 0.24, C.madera, 0.03);
    for (const x of [-0.34, 0.34]) s.caja(x, 0, -0.28, 0.09, 1.05, 0.44, C.puerta, 0.02);
  }
};
const cache = new Map();
export function geoEdificio(tipo) {
  if (!cache.has(tipo)) { const s = sopa(); (EDIF[tipo] || EDIF.casa_p)(s); cache.set(tipo, s.fin()); }
  return cache.get(tipo);
}

/* árboles y rocas (1 pino, 2 pino alto, 3 roca, 4 peñasco, 5 arbusto); nivel 1 = versión simple para lejos */
export function geoAdorno(t, nivel) {
  const clave = 'a' + t + '_' + nivel;
  if (cache.has(clave)) return cache.get(clave);
  const s = sopa(), lejos = nivel === 1;
  const pina = (h, r, pisos) => {
    if (lejos) return s.cono(0, 0.3, 0, r, h, 4, C.hoja);
    s.cilindro(0, 0, 0, 0.12, 0.55, 5, C.tronco);
    for (let k = 0; k < pisos; k++) s.cono(0, 0.4 + k * h / (pisos + 1.4), 0, r * (1 - k * 0.22), h / (pisos * 0.62), 6, k % 2 ? C.hoja2 : C.hoja, k * 0.7);
  };
  const roca = (x, z, r, color) => {
    const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = Math.sin(p.getX(i) * 91 + p.getY(i) * 47 + p.getZ(i) * 13) * 0.18 + 1; p.setXYZ(i, p.getX(i) * v, p.getY(i) * v * 0.75, p.getZ(i) * v); }
    s.geo(g, color, new THREE.Matrix4().makeTranslation(x, r * 0.4, z));
  };
  if (t === 1) pina(1.7, 0.65, 3);
  else if (t === 2) pina(2.6, 0.75, 4);
  else if (t === 3) { roca(0, 0, 0.45, C.roca); if (!lejos) roca(0.38, 0.25, 0.22, C.roca2); }
  else if (t === 4) { roca(0, 0, 0.9, C.roca2); if (!lejos) { roca(0.6, 0.35, 0.4, C.roca); roca(-0.55, 0.45, 0.3, C.roca); } }
  else if (lejos) s.cono(0, 0, 0, 0.35, 0.45, 4, C.hoja2);
  else { roca(0, 0, 0.32, C.hoja2); roca(0.25, 0.15, 0.2, C.hoja); }
  const g = s.fin(); cache.set(clave, g); return g;
}
