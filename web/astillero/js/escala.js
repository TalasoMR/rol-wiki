/* Una escala de cuerda de los obenques entre dos puntos de abajo (A, B) y dos de arriba (Q0, Q1), con los nodos de aparejo/obenques.glb:
   n cabos verticales (con sus vigotas al pie si `conVigota`) y peldaños cada `paso` metros. `g` engorda cabos y peldaños en los barcos grandes.
   poner1(nodo, matriz) coloca cada trozo. La usan el casco de piezas (barco.js) y el generado (gigante.js). */
import * as THREE from 'three';

export const baseMatriz = (ex, arriba, fuera, o, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().makeBasis(ex.clone().multiplyScalar(sx), arriba.clone().multiplyScalar(sy), fuera.clone().multiplyScalar(-sz)).setPosition(o);
const mezcla = (a, b, t) => a.clone().lerp(b, t);

export function escala(poner1, A, B, Q0, Q1, n, fuera, conVigota, paso = 0.42, g = 1) {
  const R = [];
  for (let i = 0; i < n; i++) {
    const P = mezcla(A, B, i / (n - 1)), Q = mezcla(Q0, Q1, i / (n - 1)), ar = Q.clone().sub(P).normalize();
    const fu = fuera.clone().addScaledVector(ar, -fuera.dot(ar)).normalize(), ex = ar.clone().cross(fu).negate();
    if (conVigota) poner1('obenques_vigota', baseMatriz(ex, ar, fu, P, g, g, g));
    const c = P.clone().addScaledVector(ar, conVigota ? 0.50 * g : 0);
    R.push([c, Q]); poner1('obenques_cabo', baseMatriz(ex, ar, fu, c, g, Q.distanceTo(c), g));
  }
  const [a0, a1] = R[0], [b0, b1] = R[n - 1], lar = mezcla(a0, b0, 0.5).distanceTo(mezcla(a1, b1, 0.5));
  for (let k = 0; (k + 0.9) * paso < lar; k++) {
    const t = (k + 0.9) * paso / lar, a = mezcla(a0, a1, t), b = mezcla(b0, b1, t), an = a.distanceTo(b);
    if (an < 0.30) break;
    const ex = a.clone().sub(b).normalize(), ar = a1.clone().sub(a0).normalize(); ar.addScaledVector(ex, -ex.dot(ar)).normalize();
    poner1('obenques_peldano', baseMatriz(ex, ar, ar.clone().cross(ex), mezcla(a, b, 0.5), an + 0.16, g, g));
  }
}
