/* Figuras de la gente y los animales, hechas por código (provisionales: ver ENCARGO_REINO.md, «Habitantes»).
   Miran a +z. Cada pieza es una geometría que se dibuja instanciada; el color de cada copia lo pone vida.js. */
import * as THREE from 'three';

const caja = (w, h, d, x = 0, y = 0, z = 0, punta = 1) => {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) if (p.getY(k) > 0) { p.setX(k, p.getX(k) * punta); p.setZ(k, p.getZ(k) * punta); }
  return g.translate(x, y, z);
};
const bola = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sz).translate(x, y, z);
const cono = (r, h, lados) => new THREE.ConeGeometry(r, h, lados).toNonIndexed();

/* une varias piezas en una, cada una de su color */
function unir(trozos) {
  const pos = [], col = [];
  for (const [g0, color] of trozos) {
    const g = g0.index ? g0.toNonIndexed() : g0, c = new THREE.Color(color || '#ffffff'), p = g.attributes.position.array;
    for (let k = 0; k < p.length; k += 3) { pos.push(p[k], p[k + 1], p[k + 2]); col.push(c.r, c.g, c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

/* medidas de un adulto (1 = 1 casilla) */
export const CADERA = 0.26, HOMBRO = 0.5, CUELLO = 0.62;

export function piezasGente() {
  return {
    pierna: unir([[caja(0.09, 0.26, 0.1, 0, -0.13)]]),                      // gira desde la cadera
    torso: unir([[caja(0.27, 0.27, 0.18, 0, 0.135, 0, 0.82)]]),             // desde la cadera hacia arriba
    falda: unir([[cono(0.19, 0.24, 7).translate(0, 0.07, 0)]]),
    brazo: unir([[caja(0.07, 0.23, 0.08, 0, -0.1)]]),                       // gira desde el hombro
    cabeza: unir([[bola(0.105)]]),
    pelo: unir([[bola(0.112, 0, 0.035, -0.015, 1, 0.75, 1)]]),
    cuernos: unir([[cono(0.028, 0.13, 5).rotateZ(0.45).translate(-0.075, 0.12, 0)], [cono(0.028, 0.13, 5).rotateZ(-0.45).translate(0.075, 0.12, 0)]]),
    cola: unir([[caja(0.04, 0.3, 0.04, 0, -0.14, 0, 1.3)]]),
    orejas: unir([[cono(0.03, 0.12, 4).rotateZ(1.15).translate(-0.135, 0.03, 0)], [cono(0.03, 0.12, 4).rotateZ(-1.15).translate(0.135, 0.03, 0)]]),
    barba: unir([[cono(0.085, 0.17, 6).rotateX(Math.PI).translate(0, -0.085, 0.075)]]),
    lanza: unir([[caja(0.025, 0.86, 0.025, 0, 0.43), '#6b4629'], [cono(0.045, 0.14, 4).translate(0, 0.93, 0), '#c9ced4']]),
    sombra: new THREE.CircleGeometry(0.17, 10).rotateX(-Math.PI / 2),
    pata: unir([[caja(1, 1, 1, 0, -0.5)]])                                  // de animal: se escala
  };
}

export function piezasAnimales() {
  return {
    gallina: unir([[bola(0.085, 0, 0.12, 0, 1, 0.95, 1.25), '#f2ead8'], [bola(0.048, 0, 0.22, 0.085), '#f2ead8'], [caja(0.015, 0.04, 0.05, 0, 0.275, 0.085), '#c0392b'],
      [cono(0.018, 0.05, 4).rotateX(Math.PI / 2).translate(0, 0.215, 0.145), '#e8a13a'], [caja(0.05, 0.09, 0.03, 0, 0.19, -0.11), '#d8cdb4'],
      [caja(0.015, 0.06, 0.015, -0.03, 0.03, 0), '#e8a13a'], [caja(0.015, 0.06, 0.015, 0.03, 0.03, 0), '#e8a13a']]),
    cerdo: unir([[caja(0.24, 0.2, 0.36, 0, 0.22, 0, 0.9), '#e6a3a0'], [caja(0.17, 0.16, 0.13, 0, 0.26, 0.23), '#e6a3a0'], [caja(0.09, 0.07, 0.05, 0, 0.24, 0.32), '#d4807e'],
      [caja(0.04, 0.06, 0.02, -0.06, 0.37, 0.22), '#d4807e'], [caja(0.04, 0.06, 0.02, 0.06, 0.37, 0.22), '#d4807e'], [caja(0.025, 0.025, 0.09, 0, 0.28, -0.21), '#d4807e']]),
    caballo: unir([[caja(0.25, 0.25, 0.52, 0, 0.5, 0, 0.92), '#8a5a35'], [caja(0.12, 0.32, 0.15, 0, 0, 0, 0.85).rotateX(0.6).translate(0, 0.68, 0.29), '#8a5a35'],
      [caja(0.13, 0.13, 0.27, 0, 0.82, 0.45, 0.85), '#8a5a35'], [caja(0.045, 0.3, 0.14).rotateX(0.6).translate(0, 0.72, 0.21), '#3b2615'],
      [caja(0.035, 0.07, 0.02, -0.045, 0.91, 0.38), '#3b2615'], [caja(0.035, 0.07, 0.02, 0.045, 0.91, 0.38), '#3b2615'], [caja(0.08, 0.3, 0.08, 0, 0, 0, 1.4).rotateX(0.35).translate(0, 0.42, -0.31), '#3b2615']])
  };
}
