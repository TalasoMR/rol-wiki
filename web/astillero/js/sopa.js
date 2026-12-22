/* Utilidades de modelado low poly: todo se acumula en una «sopa» de triángulos con color por vértice
   (caras planas, sin texturas), para que cada pieza del barco sea una sola malla ligera. */
import * as THREE from 'three';

export class Sopa {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) {
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(col.r, col.g, col.b); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /* mete una geometría de three (con transformación y color) en la sopa */
  forma(geo, pos, esc, rot, col) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(pos || [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))),
      new THREE.Vector3(...(esc || [1, 1, 1])));
    g.applyMatrix4(m);
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { this.p.push(a[i], a[i + 1], a[i + 2]); this.c.push(col.r, col.g, col.b); }
    g.dispose();
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();          // sin índices: cada cara con su normal (aspecto facetado)
    return g;
  }
}

export const color = (h, k = 0) => {
  const c = new THREE.Color(h);
  if (k > 0) c.lerp(new THREE.Color('#ffffff'), k); else if (k < 0) c.lerp(new THREE.Color('#000000'), -k);
  return c;
};

const GEO = {};
const geo = (n, f) => GEO[n] || (GEO[n] = f());
export const G = {
  ico: () => geo('ico', () => new THREE.IcosahedronGeometry(1, 0)),
  ico1: () => geo('ico1', () => new THREE.IcosahedronGeometry(1, 1)),
  caja: () => geo('caja', () => new THREE.BoxGeometry(1, 1, 1)),
  cono: n => geo('cono' + n, () => new THREE.ConeGeometry(1, 1, n)),
  cil: n => geo('cil' + n, () => new THREE.CylinderGeometry(1, 1, 1, n)),
  octa: () => geo('octa', () => new THREE.OctahedronGeometry(1, 0)),
  toro: () => geo('toro', () => new THREE.TorusGeometry(1, 0.22, 4, 8))
};

/* tronco de prisma entre dos puntos */
export function prisma(S, a, b, r0, r1, n, col, tapas = true) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const ax = B.clone().sub(A).normalize();
  const u = new THREE.Vector3(Math.abs(ax.y) < 0.99 ? 0 : 1, Math.abs(ax.y) < 0.99 ? 1 : 0, 0).cross(ax).normalize();
  const v = ax.clone().cross(u);
  const anillo = (P, r) => Array.from({length: n}, (_, i) => {
    const t = i / n * Math.PI * 2 + Math.PI / n;
    return P.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r).toArray();
  });
  const r_a = anillo(A, r0), r_b = anillo(B, r1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    S.quad(r_a[i], r_a[j], r_b[j], r_b[i], col);
    if (tapas) {
      if (r0 > 0) S.tri(A.toArray(), r_a[j], r_a[i], col);
      if (r1 > 0) S.tri(B.toArray(), r_b[i], r_b[j], col);
    }
  }
}

/* caja con centro, tamaño y giro sobre Y */
export function caja(S, c, s, col, giro = 0) {
  S.forma(G.caja(), c, s, [0, giro, 0], col);
}
