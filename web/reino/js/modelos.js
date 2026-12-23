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

/* ---------- edificios por nivel (1-5): más altos, mejores materiales, detalles y banderas ---------- */
const BLANCA = '#cfc9bb', AZUL = '#3d5a80';
const ALTO = [1, 1.1, 1.2, 1.32, 1.45];
const techoDe = (base, n) => n >= 5 ? AZUL : n >= 4 ? C.teja2 : n >= 3 && base === C.paja ? C.teja : base;
const paredDe = (base, n) => n >= 5 ? BLANCA : n >= 4 ? C.piedra : base;
function bandera(s, x, y, z, alto, color) {
  s.cilindro(x, y, z, 0.035, alto, 5, C.madera2);
  s.caja(x + 0.27, y + alto - 0.36, z, 0.5, 0.32, 0.04, color, 0.01);
}
/* adornos comunes según el nivel, sobre un edificio de w × d con la cumbrera a la altura `tope` */
function extras(s, n, w, d, tope) {
  if (n >= 2) for (const x of [-w / 2, w / 2]) s.caja(x, 0, d / 2 + 0.06, 0.16, 0.3, 0.16, C.piedra, 0.03);
  if (n >= 3) { s.caja(-w / 2 + 0.2, 0, d / 2 + 0.18, 0.07, 0.65, 0.07, C.hierro, 0.01); s.caja(-w / 2 + 0.2, 0.65, d / 2 + 0.18, 0.15, 0.16, 0.15, C.dorado, 0.03); }
  if (n >= 4) bandera(s, -w / 2 + 0.1, tope - 0.35, 0, 0.85, C.tela);
  if (n >= 5) {
    bandera(s, w / 2 - 0.1, tope - 0.35, 0, 0.85, C.tela);
    s.caja(0, tope - 0.02, 0, w * 0.9, 0.09, 0.09, C.dorado, 0.02);
    for (const x of [-w / 2, w / 2]) s.cono(x, tope, 0, 0.09, 0.3, 4, C.dorado, Math.PI / 4);
  }
}
/* casa genérica: zócalo de piedra, paredes, tejado, puerta y ventanas */
function casa(s, n, w, d, h0, pared0, techo0, o = {}) {
  const h = h0 * ALTO[n - 1], pared = paredDe(pared0, n), techo = techoDe(techo0, n), tejado = o.alto || d * 0.42;
  s.caja(0, 0, 0, w + 0.1, n >= 3 ? 0.3 : 0.22, d + 0.1, C.piedra2);
  s.caja(0, 0.2, 0, w, h, d, pared);
  s.tejado(0, h + 0.2, 0, w + 0.3, tejado, d + 0.35, techo, pared);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) s.caja(x, 0.2, z, 0.14, h, 0.14, n >= 4 ? C.piedra2 : C.madera2, 0.03);
  if (n >= 2 && n < 4) s.caja(0, h * 0.72 + 0.2, d / 2, w, 0.09, 0.06, C.madera2, 0.01);
  s.caja(o.puerta || 0, 0.2, d / 2 + 0.02, 0.42, 0.7, 0.08, C.puerta, 0.02);
  for (const x of o.ventanas || [-w * 0.3, w * 0.3]) {
    s.caja(x, 0.2 + Math.min(h * 0.42, 0.5), d / 2 + 0.02, 0.3, 0.3, 0.06, C.ventana, 0.02);
    if (h > 1.3) s.caja(x, 0.2 + h - 0.42, d / 2 + 0.02, 0.28, 0.28, 0.06, C.ventana, 0.02);
  }
  for (const x of [-w / 2 - 0.02, w / 2 + 0.02]) s.caja(x, 0.2 + h * 0.42, 0, 0.06, 0.3, 0.34, C.ventana, 0.02);
  if (o.chimenea || n >= 2) s.caja(w * 0.28, h + 0.2, -d * 0.2, 0.28, d * 0.45, 0.28, C.piedra);
  extras(s, n, w, d, h + 0.2 + tejado);
  return h + 0.2 + tejado;
}
/* toldo a rayas con dos postes y mostrador, para las tiendas */
function puesto(s, x, z, color, mercancia) {
  s.caja(x, 0.45, z, 1.25, 0.16, 0.45, C.madera, 0.03);
  for (let k = 0; k < 5; k++) s.caja(x - 0.5 + k * 0.25, 1.1, z - 0.05, 0.25, 0.07, 0.6, k % 2 ? C.tela2 : color, 0.01);
  for (const dx of [-0.55, 0.55]) s.caja(x + dx, 0, z + 0.15, 0.08, 1.1, 0.08, C.madera2, 0.02);
  for (let k = 0; k < 3; k++) s.caja(x - 0.35 + k * 0.35, 0.61, z, 0.22, 0.18, 0.22, mercancia[k], 0.05);
}
function tienda(s, n, techo, toldo, mercancia, extra) {
  casa(s, n, 2.4, 1.85, 1.15, C.yeso, techo, {ventanas: [-0.75], puerta: 0.55});
  puesto(s, -0.55, 1.2, toldo, mercancia);
  if (extra) extra();
}
function torre(s, n, piedra) {
  const h = 2.8 * ALTO[n - 1], cuerpo = paredDe(piedra ? C.piedra : C.madera, n);
  if (piedra || n >= 4) { s.cilindro(0, 0, 0, 0.82, h, 8, cuerpo, 0.68); s.caja(0, 0.1, 0.76, 0.4, 0.7, 0.1, C.puerta, 0.02); s.caja(0, h * 0.6, 0.73, 0.14, 0.4, 0.1, C.ventana, 0.02); }
  else {
    for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) s.caja(x, 0, z, 0.2, h, 0.2, C.madera2, 0.04);
    for (let y = 0.9; y < h - 0.3; y += 1) for (const k of [-0.65, 0.65]) { s.caja(0, y, k, 1.4, 0.1, 0.1, C.madera, 0.02); s.caja(k, y, 0, 0.1, 0.1, 1.4, C.madera, 0.02); }
  }
  s.caja(0, h, 0, 1.85, 0.2, 1.85, n >= 4 ? C.piedra2 : C.madera);
  if (piedra || n >= 3) for (const x of [-0.75, 0, 0.75]) for (const z of [-0.8, 0.8]) { s.caja(x, h + 0.2, z, 0.3, 0.34, 0.22, cuerpo, 0.03); s.caja(z, h + 0.2, x, 0.22, 0.34, 0.3, cuerpo, 0.03); }
  else for (const k of [-0.85, 0.85]) { s.caja(0, h + 0.5, k, 1.8, 0.14, 0.1, C.madera2, 0.02); s.caja(k, h + 0.5, 0, 0.1, 0.14, 1.8, C.madera2, 0.02); }
  for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) s.caja(x, h + 0.18, z, 0.12, 1.2, 0.12, C.madera2, 0.02);
  s.cono(0, h + 1.35, 0, 1.45, 0.9 + n * 0.08, 4, techoDe(C.paja, n), Math.PI / 4);
  bandera(s, 0, h + 2.1, 0, 0.8 + n * 0.05, C.tela);
  if (n >= 5) { s.cilindro(0, h - 0.2, 0, 0.85, 0.12, 8, C.dorado); }
  if (piedra) for (const z of [-0.9, 0.9]) s.caja(0.4, h + 0.55, z, 0.06, 0.5, 0.06, C.dorado, 0.01);
}

const EDIF = {
  casa_p: (s, n) => casa(s, n, 1.55, 1.45, 0.95, C.yeso, C.paja, {ventanas: [-0.5], puerta: 0.2, chimenea: true}),
  casa_m: (s, n) => casa(s, n, 2.45, 2.1, 1.2, C.yeso, C.teja, {chimenea: true}),
  casa_g: (s, n) => {
    casa(s, n, 3.4, 2.2, 1.6, C.yeso, C.teja2, {ventanas: [-1.15, 1.15], chimenea: true, alto: 1.1});
    s.caja(0, 0.2, 1.25, 1.1, 1.3, 0.35, paredDe(C.madera, n));
    s.tejado(0, 1.5, 1.25, 1.3, 0.45, 0.6, techoDe(C.teja2, n), paredDe(C.madera, n));
    s.caja(0, 0.2, 1.45, 0.42, 0.7, 0.06, C.puerta, 0.02);
  },
  casa_real: (s, n) => {
    const h = 2.1 * ALTO[n - 1], muro = n >= 5 ? BLANCA : C.piedra, techo = n >= 5 ? AZUL : n >= 3 ? C.teja2 : C.teja2;
    s.caja(0, 0, 0, 5.6, 0.35, 5.4, C.piedra2);
    s.caja(0, 0.3, -0.6, 4.2, h, 3, muro, 0.1);
    s.tejado(0, h + 0.3, -0.6, 4.6, 1.5, 3.4, techo, muro);
    const torres = n >= 3 ? [[-2.2, 0.9], [2.2, 0.9], [-2.2, -1.9], [2.2, -1.9]] : [[-2.2, 0.9], [2.2, 0.9]];
    for (const [x, z] of torres) {
      const th = h + 0.9;
      s.cilindro(x, 0.3, z, 0.72, th, 8, muro);
      s.cilindro(x, th + 0.3, z, 0.86, 0.25, 8, C.piedra2);
      s.cono(x, th + 0.55, z, 0.92, 1.3 + n * 0.1, 8, n >= 5 ? AZUL : C.pizarra);
      bandera(s, x, th + 1.75 + n * 0.1, z, 0.9, C.tela);
      s.caja(x, th * 0.55, z + 0.74, 0.24, 0.5, 0.08, C.ventana, 0.02);
    }
    if (n >= 4) {                                  // torreón central
      s.cilindro(0, h, -0.6, 0.9, 2.2, 8, muro); s.cono(0, h + 2.2, -0.6, 1.15, 1.6, 8, n >= 5 ? AZUL : C.pizarra); bandera(s, 0, h + 3.7, -0.6, 1.2, C.tela);
    }
    s.caja(0, 0.3, 1, 1.5, 1.5, 0.5, C.piedra2, 0.08);
    s.caja(0, 0.35, 1.27, 0.85, 1.1, 0.08, C.puerta, 0.03);
    for (const x of [-1.25, 1.25]) { s.caja(x, 1.2, 0.92, 0.35, 0.6, 0.08, C.ventana, 0.02); if (n >= 2) s.caja(x * 1.0, 1.95, 0.95, 0.5, 0.7, 0.05, C.tela, 0.01); }
    s.caja(0, 0, 2.55, 1.6, 0.18, 0.5, C.piedra);
    if (n >= 5) { s.caja(0, h + 0.28, 0.93, 4.2, 0.14, 0.12, C.dorado, 0.02); s.caja(0, 1.85, 1.27, 0.5, 0.5, 0.06, C.dorado, 0.08); }
  },
  cuartel: (s, n) => {
    casa(s, n, 4.4, 2.3, 1.35, C.madera, C.pizarra, {ventanas: [-1.6, -0.8, 0.8, 1.6]});
    for (const x of [-1.7, -1.1]) { s.cilindro(x, 0, 1.6, 0.05, 0.8, 5, C.madera2); s.caja(x, 0.55, 1.6, 0.28, 0.28, 0.14, C.paja, 0.05); }
    for (let k = 0; k < 4; k++) s.caja(0.9 + k * 0.28, 0, 1.55, 0.06, 1.1, 0.06, C.hierro, 0.01);
    s.caja(1.32, 0.7, 1.55, 1.1, 0.08, 0.08, C.madera2, 0.01);
    bandera(s, 2.3, 0, 1.5, 2.2, C.tela);
  },
  carcel: (s, n) => {
    const h = 1.5 * ALTO[n - 1], muro = n >= 5 ? BLANCA : n >= 3 ? C.piedra : C.piedra2;
    s.caja(0, 0, 0, 3.4, h, 2.4, muro, 0.08);
    s.caja(0, h, 0, 3.6, 0.2, 2.6, C.piedra2);
    for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) for (const z of [-1.15, 1.15]) s.caja(x, h + 0.2, z, 0.3, 0.26, 0.2, muro, 0.03);
    s.caja(0, 0, 1.22, 0.6, 0.85, 0.08, C.hierro, 0.02);
    for (const x of [-1.1, 1.1]) { s.caja(x, h * 0.5, 1.2, 0.45, 0.4, 0.05, '#1d2530', 0.01); for (let k = -1; k <= 1; k++) s.caja(x + k * 0.13, h * 0.5, 1.24, 0.04, 0.4, 0.04, C.hierro, 0); }
    extras(s, n, 3.2, 2.2, h + 0.4);
  },
  hospital: (s, n) => {
    const top = casa(s, n, 4.3, 2.6, 1.45, BLANCA, C.teja, {ventanas: [-1.55, -0.75, 0.75, 1.55]});
    s.caja(0, 1.2, 1.36, 0.62, 0.2, 0.05, C.tela, 0.01); s.caja(0, 0.99, 1.36, 0.2, 0.62, 0.05, C.tela, 0.01);
    if (n >= 3) { s.cilindro(0, top - 0.5, 0, 0.45, 0.9, 6, BLANCA); s.cono(0, top + 0.4, 0, 0.6, 0.7, 6, techoDe(C.teja, n)); }
    for (const x of [-1.9, 1.9]) s.caja(x, 0, 1.65, 0.6, 0.18, 0.4, C.hoja2, 0.08);
  },
  taberna: (s, n) => {
    casa(s, n, 3.4, 2.3, 1.35, C.madera, C.teja, {puerta: -0.6, ventanas: [0.4, 1.2], chimenea: true});
    s.cilindro(1.5, 0, 1.35, 0.24, 0.55, 8, C.madera2); s.cilindro(1.05, 0, 1.4, 0.2, 0.45, 8, C.madera);
    s.caja(-1.35, 1.15, 1.35, 0.55, 0.42, 0.06, C.dorado, 0.02); s.caja(-1.35, 1.55, 1.25, 0.08, 0.08, 0.35, C.hierro, 0.01);
    if (n >= 3) { s.caja(1.4, 0.3, -1.3, 0.9, 0.08, 0.3, C.madera, 0.02); for (let k = 0; k < 3; k++) s.cilindro(1.15 + k * 0.28, 0.38, -1.3, 0.11, 0.25, 7, C.madera2); }
  },
  posada: (s, n) => {
    casa(s, n, 3.3, 3, 1.9, C.yeso, C.pizarra, {ventanas: [-1.1, 1.1], chimenea: true, alto: 1.3});
    s.caja(0, 1.25, 0, 3.4, 0.16, 3.1, C.madera2, 0.03);
    s.caja(0, 1.05, 1.75, 1.2, 0.1, 0.55, C.tela, 0.02);
    if (n >= 3) for (const x of [-1, 1]) { s.caja(x, 2.45, 0.9, 0.55, 0.6, 0.7, paredDe(C.yeso, n)); s.tejado(x, 3.05, 0.9, 0.7, 0.3, 0.8, techoDe(C.pizarra, n)); }
  },
  templo: (s, n) => {
    const h = 1.8 * ALTO[n - 1], muro = n >= 4 ? BLANCA : C.piedra, techo = techoDe(C.pizarra, n);
    s.caja(0, 0, 0, 3.6, 0.25, 4.7, C.piedra2);
    s.caja(0, 0.2, -0.45, 2.6, h, 3.4, muro, 0.08);
    s.geo(new THREE.ConeGeometry(2.05, 1.3, 4), techo, new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(new THREE.Matrix4().makeScale(1, 1, 1.28)).setPosition(0, h + 0.85, -0.45));
    s.caja(0, 0.2, 1.55, 1.3, h + 1.1, 1.1, muro, 0.08);
    s.cono(0, h + 1.3, 1.55, 1, 1.2 + n * 0.22, 4, techo, Math.PI / 4);
    s.caja(0, h + 2.5 + n * 0.2, 1.55, 0.08, 0.5, 0.08, C.dorado, 0.01); s.caja(0, h + 2.74 + n * 0.2, 1.55, 0.3, 0.08, 0.08, C.dorado, 0.01);
    s.caja(0, 0.2, 2.13, 0.55, 0.95, 0.08, C.puerta, 0.04);
    s.caja(0, h + 0.4, 2.13, 0.45, 0.45, 0.06, n >= 3 ? C.dorado : C.ventana, 0.1);
    for (const x of [-1.33, 1.33]) for (const z of [-1.4, -0.4, 0.6]) { s.caja(x, 0.7, z, 0.06, 0.7, 0.3, n >= 3 ? '#4f8fc0' : C.ventana, 0.02); if (n >= 4) s.caja(x * 1.08, 0.2, z + 0.5, 0.2, h * 0.8, 0.2, C.piedra2, 0.03); }
  },
  pozo: (s, n) => {
    s.cilindro(0, 0, 0, 0.42, 0.34 + n * 0.04, 8, paredDe(C.piedra, n)); s.cilindro(0, 0.34 + n * 0.04, 0, 0.3, 0.04, 8, C.agua);
    for (const x of [-0.36, 0.36]) s.caja(x, 0.4, 0, 0.09, 0.8 + n * 0.05, 0.09, n >= 4 ? C.piedra2 : C.madera2, 0.02);
    s.tejado(0, 1.2 + n * 0.05, 0, 1, 0.35, 0.75, techoDe(C.teja, n)); s.cilindro(0, 0.72, 0, 0.08, 0.18, 6, C.madera);
    if (n >= 3) s.cilindro(0, 0, 0, 0.49, 0.08, 8, C.piedra2);
    if (n >= 5) s.cono(0, 1.78, 0, 0.1, 0.3, 4, C.dorado, 0);
  },
  establo: (s, n) => {
    const techo = techoDe(C.paja, n), muro = paredDe(C.madera, n), h = 1.05 * ALTO[n - 1];
    s.caja(0, 0, -0.75, 4.6, h, 0.2, muro);
    for (const x of [-2.2, -0.75, 0.75, 2.2]) { s.caja(x, 0, 0.4, 0.18, h, 0.18, C.madera2, 0.03); s.caja(x, 0, -0.2, 0.12, 0.6, 1.1, muro, 0.02); }
    s.tejado(0, h, -0.15, 4.9, 0.7, 2, techo, muro);
    for (const x of [-1.5, 0, 1.5]) { s.caja(x, 0, -0.2, 0.6, 0.3, 0.5, C.paja, 0.08); }
    for (let k = -2; k <= 2; k += 0.8) s.caja(k, 0, 1.25, 0.1, 0.5, 0.1, C.madera2, 0.02);
    s.caja(-0.2, 0.3, 1.25, 4, 0.08, 0.08, C.madera, 0.01);
    s.caja(0.9, 0.35, 0.8, 0.7, 0.4, 0.3, '#7a4a2e', 0.08); s.caja(1.3, 0.6, 0.8, 0.22, 0.45, 0.2, '#7a4a2e', 0.05); for (const x of [0.65, 1.15]) s.caja(x, 0, 0.8, 0.12, 0.38, 0.22, '#5d371f', 0.02);
    extras(s, n, 4.4, 1.4, h + 0.7);
  },
  tienda: (s, n) => tienda(s, n, C.teja2, C.tela, [C.dorado, C.hoja2, C.tela]),
  armeria: (s, n) => tienda(s, n, C.pizarra, AZUL, [C.hierro, C.hierro, C.dorado], () => {
    s.caja(0.95, 1.15, 1, 0.5, 0.55, 0.08, C.hierro, 0.12); s.caja(0.95, 1.3, 1.06, 0.1, 0.34, 0.05, C.dorado, 0.01);
    for (const x of [1.15, 1.35]) s.caja(x, 0, 1.15, 0.05, 0.95, 0.05, C.hierro, 0.01);
  }),
  panaderia: (s, n) => tienda(s, n, C.teja, C.dorado, ['#d9a05b', '#c98a42', '#e0b070'], () => {
    s.cilindro(1.05, 0, 0.95, 0.35, 0.4, 8, C.piedra2); s.cono(1.05, 0.4, 0.95, 0.4, 0.35, 8, '#b5643c'); s.caja(1.05, 0.15, 1.28, 0.24, 0.2, 0.04, '#e0602a', 0.02);
  }),
  alquimista: (s, n) => tienda(s, n, '#6a4a8c', '#6a4a8c', ['#4fd17a', '#5aa9e6', '#d85a9a'], () => {
    s.cilindro(1.05, 0, 1.1, 0.24, 0.3, 8, C.hierro, 0.3); s.cilindro(1.05, 0.3, 1.1, 0.22, 0.05, 8, '#4fd17a');
    s.cono(-0.7, 1.7 * ALTO[n - 1], 0, 0.3, 1.1, 6, '#6a4a8c');
  }),
  sastre: (s, n) => tienda(s, n, C.teja2, '#2f8a86', ['#b9423a', '#2f8a86', '#e8dcc0'], () => {
    s.caja(1.05, 0, 1.2, 0.08, 0.6, 0.08, C.madera2, 0.01); s.cono(1.05, 0.5, 1.2, 0.25, 0.5, 7, '#b9423a'); s.caja(1.05, 0.98, 1.2, 0.14, 0.14, 0.14, C.yeso, 0.05);
  }),
  herreria: (s, n) => {
    casa(s, n, 2.4, 1.7, 1.15, C.piedra, C.pizarra, {ventanas: [-0.7], puerta: 0.3});
    s.caja(0.85, 0, -0.75, 0.55, 2.4 * ALTO[n - 1], 0.55, C.piedra2);
    s.caja(-0.75, 0, 1.2, 0.3, 0.28, 0.3, C.madera2); s.caja(-0.75, 0.28, 1.2, 0.55, 0.16, 0.24, C.hierro, 0.04);
    s.caja(0.95, 0, 1.2, 0.6, 0.4, 0.45, C.piedra2); s.caja(0.95, 0.4, 1.2, 0.4, 0.06, 0.3, '#e0602a', 0.01);
  },
  mercado: (s, n) => {
    s.caja(0, 0, 0, 4.8, 0.08 + n * 0.02, 4.8, n >= 3 ? C.piedra : '#b08a5c', 0.02);
    const toldos = [C.tela, AZUL, C.hoja2, C.dorado];
    [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].forEach(([x, z], k) => puesto(s, x, z, toldos[k], [C.dorado, toldos[(k + 1) % 4], C.tela2]));
    s.cilindro(0, 0, 0, 0.55, 0.45, 8, paredDe(C.piedra2, n)); s.cilindro(0, 0.45, 0, 0.12, 0.9 * ALTO[n - 1], 6, C.piedra);
    bandera(s, 0, 0.45 + 0.9 * ALTO[n - 1], 0, 0.9, C.tela);
    if (n >= 4) for (const x of [-2.25, 2.25]) for (const z of [-2.25, 2.25]) { s.caja(x, 0, z, 0.14, 1.3, 0.14, C.hierro, 0.02); s.caja(x, 1.3, z, 0.24, 0.24, 0.24, C.dorado, 0.06); }
  },
  granja: (s, n) => {
    s.caja(1.35, 0, 0, 2.9, 0.1, 4.7, '#7d5a35', 0.02);
    for (let k = 0; k < 6; k++) for (let j = 0; j < 9; j++) s.cono(0.25 + k * 0.44, 0.08, -2.1 + j * 0.52, 0.13, 0.22 + n * 0.03, 4, n >= 4 ? C.dorado : C.hoja2);
    const h = 1.1 * ALTO[n - 1], muro = paredDe('#9a4535', n), techo = techoDe(C.paja, n);
    s.caja(-1.6, 0, -0.9, 2.3, h, 2.2, muro);
    s.tejado(-1.6, h, -0.9, 2.55, 0.9, 2.45, techo, muro);
    s.caja(-1.6, 0, 0.23, 0.8, 0.85, 0.06, C.puerta, 0.02);
    for (const x of [-2.3, -1.5]) s.cilindro(x, 0, 1.3, 0.35, 0.45, 8, C.paja);
    extras(s, n, 2.1, 2, h + 0.9);
  },
  molino: (s, n) => {
    const h = 2.4 * ALTO[n - 1], muro = paredDe(C.yeso, n);
    s.cilindro(0, 0, 0, 1.1, 0.3, 8, C.piedra2); s.cilindro(0, 0.25, 0, 0.95, h, 8, muro, 0.68);
    s.cono(0, h + 0.25, 0, 0.9, 0.95, 8, techoDe(C.paja, n));
    s.caja(0, 0.25, 0.92, 0.45, 0.75, 0.1, C.puerta, 0.02);
    const y = h, z = 0.95;
    s.cilindro(0, y - 0.1, z, 0.1, 0.2, 6, C.hierro);
    for (const [dx, dy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let k = 1; k <= 4; k++) {
      s.caja(dx * k * 0.25, y + dy * k * 0.25 - 0.09, z + 0.05, 0.2, 0.2, 0.07, C.madera2, 0.02);
      s.caja(dx * k * 0.25 - dy * 0.14, y + dy * k * 0.25 + dx * 0.14 - 0.09, z + 0.02, 0.22, 0.22, 0.03, n >= 4 ? C.tela : C.tela2, 0.01);
    }
  },
  aserradero: (s, n) => {
    const h = 1.2 * ALTO[n - 1], muro = paredDe(C.madera, n);
    s.caja(-1.2, 0, -0.3, 2, h, 2.6, muro); s.tejado(-1.2, h, -0.3, 2.3, 0.75, 2.9, techoDe(C.paja, n), muro);
    for (const x of [0.3, 2.2]) for (const z of [-1.5, 0.3]) s.caja(x, 0, z, 0.14, 1.1, 0.14, C.madera2, 0.02);
    s.tejado(1.25, 1.1, -0.6, 2.3, 0.45, 2.3, techoDe(C.paja, n), C.madera);
    s.caja(1.25, 0, -0.6, 1.4, 0.45, 0.7, C.madera2); s.geo(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 12).rotateX(Math.PI / 2), C.hierro, new THREE.Matrix4().makeTranslation(1.25, 0.65, -0.6));
    for (const [x, y] of [[0.5, 0.18], [0.95, 0.18], [1.4, 0.18], [0.72, 0.5], [1.17, 0.5]]) s.geo(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 7).rotateZ(Math.PI / 2), C.tronco, new THREE.Matrix4().makeTranslation(x + 0.4, y, 1.2));
    extras(s, n, 1.9, 2.4, h + 0.75);
  },
  mina: (s, n) => {
    const roca = (x, y, z, r, color) => s.geo(new THREE.IcosahedronGeometry(r, 0), color, new THREE.Matrix4().makeScale(1, 0.8, 1).setPosition(x, y, z));
    roca(-0.9, 0.4, -0.7, 1.2, C.roca2); roca(0.8, 0.5, -0.8, 1.35, C.roca); roca(0, 1.1, -0.9, 1, C.roca2);
    const piedra = n >= 4;
    for (const x of [-0.6, 0.6]) s.caja(x, 0, 0.35, 0.22, 1.2 + n * 0.08, 0.3, piedra ? C.piedra : C.madera2, 0.04);
    s.caja(0, 1.2 + n * 0.08, 0.35, 1.6, 0.22, 0.4, piedra ? C.piedra2 : C.madera, 0.04);
    s.caja(0, 0, 0.22, 1, 1.15, 0.1, '#14100d', 0);
    for (const x of [-0.25, 0.25]) s.caja(x, 0, 1.15, 0.07, 0.07, 1.6, C.hierro, 0.01);
    s.caja(0, 0.15, 1.25, 0.7, 0.4, 0.55, C.madera2, 0.05); roca(0, 0.62, 1.25, 0.24, n >= 3 ? C.dorado : C.roca);
    if (n >= 2) bandera(s, 1.7, 0, 1.4, 1.2 + n * 0.1, C.tela);
    if (n >= 5) for (const x of [-1.6, -1.2]) roca(x, 0.15, 1.4, 0.22, C.dorado);
  },
  torre: (s, n) => torre(s, n, false),
  torre_arq: (s, n) => torre(s, n, true),
  camino: (s, n) => suelo(s, {t: 'camino', i: -0.5, j: -0.5, w: 1, h: 1, nivel: n}, () => 0.02),
  plaza: (s, n) => suelo(s, {t: 'plaza', i: -2, j: -2, w: 4, h: 4, nivel: n}, () => 0.02),
  estatua: (s, n) => {
    const piedra = n >= 4 ? BLANCA : C.piedra, figura = n >= 5 ? C.dorado : n >= 3 ? '#6f8f86' : C.piedra2;
    s.caja(0, 0, 0, 1.6, 0.18, 1.6, C.piedra2, 0.04); if (n >= 2) s.caja(0, 0.18, 0, 1.2, 0.14, 1.2, piedra, 0.03);
    s.caja(0, 0.3, 0, 0.75, 0.45 + n * 0.09, 0.75, piedra, 0.08);
    const y = 0.75 + n * 0.09;
    for (const x of [-0.13, 0.13]) s.caja(x, y, 0, 0.16, 0.45, 0.2, figura, 0.04);
    s.caja(0, y + 0.45, 0, 0.5, 0.55, 0.3, figura, 0.1); s.caja(0, y + 1, 0, 0.28, 0.3, 0.28, figura, 0.09);
    s.caja(-0.32, y + 0.55, 0, 0.14, 0.45, 0.16, figura, 0.04); s.caja(0.34, y + 0.85, 0, 0.14, 0.5, 0.16, figura, 0.04);
    s.caja(0.34, y + 1.3, 0, 0.07, 0.7 + n * 0.06, 0.07, C.hierro, 0.01);
    if (n >= 4) s.caja(0, y + 0.45, -0.2, 0.52, 0.7, 0.08, C.tela, 0.02);
  },
  fuente: (s, n) => {
    const piedra = n >= 4 ? BLANCA : n >= 2 ? C.piedra : C.piedra2;
    s.cilindro(0, 0, 0, 1.4, 0.4, 10, piedra); s.cilindro(0, 0.4, 0, 1.2, 0.04, 10, C.agua);
    s.cilindro(0, 0.4, 0, 0.22, 0.5 + n * 0.08, 8, piedra);
    if (n >= 2) { s.cilindro(0, 0.9 + n * 0.08, 0, 0.3, 0.2, 8, piedra, 0.65); s.cilindro(0, 1.1 + n * 0.08, 0, 0.55, 0.03, 8, C.agua); }
    if (n >= 3) { s.cilindro(0, 1.1 + n * 0.08, 0, 0.12, 0.45, 6, piedra); s.cono(0, 1.55 + n * 0.08, 0, 0.14, 0.4, 6, C.agua); }
    if (n >= 4) for (let k = 0; k < 8; k++) s.caja(Math.cos(k * 0.785) * 1.36, 0.4, Math.sin(k * 0.785) * 1.36, 0.16, 0.16, 0.16, n >= 5 ? C.dorado : C.piedra2, 0.05);
    if (n >= 5) s.cono(0, 1.95 + n * 0.08, 0, 0.12, 0.3, 4, C.dorado, 0);
  },
  jardin: (s, n) => {
    s.caja(0, 0, 0, 2.8, 0.1, 2.8, '#6f9a3f', 0.02);
    for (const k of [-1.36, 1.36]) { s.caja(0, 0.08, k, 2.8, 0.14 + n * 0.03, 0.14, n >= 3 ? C.piedra : C.madera, 0.02); if (k < 0) { s.caja(k, 0.08, 0, 0.14, 0.14 + n * 0.03, 2.6, n >= 3 ? C.piedra : C.madera, 0.02); s.caja(-k, 0.08, 0, 0.14, 0.14 + n * 0.03, 2.6, n >= 3 ? C.piedra : C.madera, 0.02); } }
    const flores = ['#d9534f', C.dorado, '#c56ad0', '#f2f2f2'];
    [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]].forEach(([x, z], k) => {
      s.caja(x, 0.08, z, 0.9, 0.12, 0.9, C.tronco, 0.04);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if ((a + b + k) % 2 && n < 3) continue; s.cono(x + a * 0.28, 0.18, z + b * 0.28, 0.1, 0.16 + n * 0.02, 4, flores[(k + (n >= 4 ? a + 1 : 0)) % 4]); }
    });
    if (n >= 2) { s.cono(0, 0.1, 0, 0.35, 0.7 + n * 0.1, 6, C.hoja); }
    if (n >= 5) for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) { s.caja(x, 0.1, z, 0.2, 0.55, 0.2, BLANCA, 0.04); s.cono(x, 0.65, z, 0.12, 0.22, 4, C.dorado, 0.78); }
  },
  farola: (s, n) => {
    const h = 1.2 + n * 0.12, palo = n >= 3 ? C.hierro : C.madera2;
    s.cilindro(0, 0, 0, 0.14, 0.14, 6, C.piedra2); s.cilindro(0, 0.1, 0, n >= 3 ? 0.05 : 0.065, h, 6, palo);
    const luz = (x, y) => { s.caja(x, y, 0, 0.2, 0.22, 0.2, '#ffd873', 0.04); s.cono(x, y + 0.22, 0, 0.18, 0.16, 4, n >= 5 ? C.dorado : palo, 0.78); };
    if (n >= 4) { s.caja(0, h, 0, 0.66, 0.05, 0.05, palo, 0.01); luz(-0.3, h - 0.24); luz(0.3, h - 0.24); }
    luz(0, h + 0.1);
  },
  bandera: (s, n) => {
    const h = 1.8 + n * 0.3;
    s.cilindro(0, 0, 0, 0.22, 0.16 + (n >= 3 ? 0.1 : 0), 8, n >= 3 ? C.piedra : C.madera);
    s.cilindro(0, 0.1, 0, 0.045, h, 6, C.madera2);
    s.caja(0.34, h - 0.45, 0, 0.62, 0.46 + n * 0.03, 0.04, C.tela, 0.01);
    if (n >= 2) s.caja(0.34, h - 0.29, 0.03, 0.62, 0.12, 0.02, C.tela2, 0);
    if (n >= 4) s.caja(0.34, h - 0.29, 0.05, 0.16, 0.16, 0.02, C.dorado, 0);
    s.cono(0, h + 0.1, 0, 0.08, 0.2, 4, n >= 3 ? C.dorado : C.madera, 0.78);
  },
  arbol: (s, n) => {
    const h = 0.55 + n * 0.1, r = 0.38 + n * 0.05;
    if (n >= 3) s.cilindro(0, 0, 0, 0.46, 0.14, 8, n >= 5 ? BLANCA : C.piedra);
    s.cilindro(0, 0, 0, 0.09, h, 6, C.tronco);
    const copa = (y, rr, color) => s.geo(new THREE.IcosahedronGeometry(rr, 0), color, new THREE.Matrix4().makeTranslation(0, y, 0));
    copa(h + r * 0.7, r, C.hoja2); if (n >= 2) copa(h + r * 1.6, r * 0.7, C.hoja);
    if (n >= 4) for (let k = 0; k < 5; k++) s.caja(Math.cos(k * 1.26) * r * 0.85, h + r * 0.55, Math.sin(k * 1.26) * r * 0.85, 0.11, 0.11, 0.11, n >= 5 ? C.dorado : '#d9534f', 0.04);
  }
};

/* caminos y plazas: losetas pegadas al terreno. `alt(x, z)` da la altura del suelo en cada punto */
const FIRME = ['#9c7a52', '#a89f8f', '#8f8a82', '#b8b1a3', '#d6d0c2'], JUNTA = ['#8a6a45', '#857d6e', '#66625c', '#7d776b', '#c9a24f'];
function suelo(s, e, alt) {
  const n = Math.max(1, Math.min(5, e.nivel || 1));
  const loseta = (x0, z0, x1, z1, y, color) => s.quad([x0, alt(x0, z0) + y, z0], [x0, alt(x0, z1) + y, z1], [x1, alt(x1, z1) + y, z1], [x1, alt(x1, z0) + y, z0], color);
  for (let b = 0; b < e.h; b++) for (let a = 0; a < e.w; a++) {
    const x = e.i + a, z = e.j + b, orla = e.t === 'plaza' && (!a || !b || a === e.w - 1 || b === e.h - 1);
    loseta(x, z, x + 1, z + 1, 0.05, JUNTA[n - 1]);
    if (n === 1 && e.t === 'camino') { loseta(x + 0.04, z + 0.04, x + 0.96, z + 0.96, 0.07, FIRME[0]); continue; }
    const g = n >= 3 ? 0.035 : 0.012;
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) {
      const claro = 0.9 + ((Math.abs(Math.sin((x * 2 + u) * 12.9 + (z * 2 + v) * 78.2)) * 437) % 1) * 0.16;
      const color = new THREE.Color(orla && n >= 2 ? JUNTA[n - 1] : FIRME[n - 1]).multiplyScalar(claro);
      loseta(x + u * 0.5 + g, z + v * 0.5 + g, x + u * 0.5 + 0.5 - g, z + v * 0.5 + 0.5 - g, 0.07, color);
    }
  }
  if (e.t === 'plaza' && n >= 3) {                       // rosetón central
    const cx = e.i + e.w / 2, cz = e.j + e.h / 2;
    loseta(cx - 0.7, cz - 0.7, cx + 0.7, cz + 0.7, 0.085, JUNTA[n - 1]); loseta(cx - 0.45, cz - 0.45, cx + 0.45, cz + 0.45, 0.1, n >= 5 ? C.dorado : C.teja2);
  }
}
export function geoSuelos(lista, alt) {
  const s = sopa();
  for (const e of lista) suelo(s, e, alt);
  return s.fin();
}

/* ---- vallas, empalizadas y murallas: poste central y medios tramos hacia +x, que se repiten hacia cada vecino ---- */
const MUROS = {
  valla: {
    poste: (s, n) => { s.caja(0, 0, 0, 0.18, 0.55 + n * 0.05, 0.18, n >= 4 ? C.piedra : C.madera2, 0.03); if (n >= 5) s.cono(0, 0.8, 0, 0.1, 0.16, 4, C.dorado, Math.PI / 4); },
    tramo: (s, n) => {
      if (n >= 4) s.caja(0.25, 0, 0, 0.5, 0.25, 0.16, C.piedra2, 0.02);
      for (const y of n >= 3 ? [0.22, 0.4, 0.58] : n === 2 ? [0.25, 0.48] : [0.32]) s.caja(0.25, y, 0, 0.5, 0.07, 0.05, n >= 5 ? C.hierro : C.madera, 0.01);
    }
  },
  empalizada: {
    poste: (s, n) => { const h = 1 + n * 0.09; if (n >= 3) s.cilindro(0, 0, 0, 0.22, 0.28 + (n - 3) * 0.14, 6, C.piedra2); s.cilindro(0, 0, 0, 0.17, h, 6, n >= 5 ? C.puerta : C.madera2); s.cono(0, h, 0, 0.17, 0.28, 6, n >= 4 ? C.hierro : C.madera); },
    tramo: (s, n) => {
      const h = 0.84 + n * 0.09;
      for (const x of [0.17, 0.39]) { s.cilindro(x, 0, 0, 0.115, h + (x > 0.3 ? 0.06 : 0), 6, n >= 5 ? C.madera2 : C.madera); s.cono(x, h + (x > 0.3 ? 0.06 : 0), 0, 0.115, 0.2, 6, n >= 4 ? C.hierro : C.madera); }
      for (const z of [-0.11, 0.11]) if (z > 0 || n >= 2) s.caja(0.25, h * 0.62, z, 0.5, 0.09, 0.06, n >= 4 ? C.hierro : C.madera2, 0.01);
      if (n >= 3) s.caja(0.25, 0, 0, 0.5, 0.22 + (n - 3) * 0.14, 0.34, C.piedra, 0.03);
    }
  },
  muralla: {
    poste: (s, n) => { const h = 0.75 + n * 0.3, c = n >= 5 ? BLANCA : C.piedra; s.caja(0, 0, 0, 0.62, h, 0.62, c, 0.06); if (n >= 2) for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) s.caja(x, h, z, 0.18, 0.22, 0.18, c, 0.03); if (n >= 4) s.caja(0, 0, 0, 0.72, 0.3, 0.72, C.piedra2, 0.04); if (n >= 5) s.caja(0, h - 0.1, 0, 0.68, 0.08, 0.68, C.dorado, 0.01); },
    tramo: (s, n) => { const h = 0.6 + n * 0.3, c = n >= 5 ? BLANCA : C.piedra; s.caja(0.25, 0, 0, 0.52, h, 0.42, c, n >= 2 ? 0.02 : 0.07); if (n >= 2) for (const z of [-0.15, 0.15]) s.caja(0.34, h, z, 0.2, 0.2, 0.13, c, 0.02); if (n >= 4) s.caja(0.25, 0, 0, 0.52, 0.28, 0.52, C.piedra2, 0.03); }
  },
  puerta: {
    hoja: (s, n) => {
      const h = 1.3 + n * 0.17, pilar = n >= 5 ? BLANCA : n >= 3 ? C.piedra : C.madera2;
      for (const x of [-0.45, 0.45]) { s.caja(x, 0, 0, n >= 3 ? 0.28 : 0.16, h, n >= 3 ? 0.46 : 0.3, pilar, 0.04); s.cono(x, h, 0, n >= 3 ? 0.22 : 0.14, 0.25 + n * 0.04, 4, n >= 4 ? techoDe(C.teja2, n) : C.madera, Math.PI / 4); }
      s.caja(0, h - 0.32, 0, 1.06, 0.2, 0.24, n >= 4 ? C.piedra2 : C.madera, 0.03);
      for (const x of [-0.31, 0.31]) s.caja(x, 0, -0.3, 0.09, 1.05, 0.46, n >= 4 ? C.hierro : C.puerta, 0.02);
      if (n >= 5) { bandera(s, -0.45, h + 0.4, 0, 0.6, C.tela); bandera(s, 0.45, h + 0.4, 0, 0.6, C.tela); }
    }
  }
};

const cache = new Map();
/* geometría de un edificio en un nivel; en los muros, parte = 'poste' | 'tramo' ('hoja' en la puerta) */
export function geoEdificio(tipo, nivel, parte) {
  const n = Math.max(1, Math.min(5, nivel || 1)), clave = tipo + '/' + n + '/' + (parte || '');
  if (!cache.has(clave)) {
    const s = sopa(), f = MUROS[tipo] ? MUROS[tipo][parte || (tipo === 'puerta' ? 'hoja' : 'poste')] : EDIF[tipo] || EDIF.casa_p;
    f(s, n); cache.set(clave, s.fin());
  }
  return cache.get(clave);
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
