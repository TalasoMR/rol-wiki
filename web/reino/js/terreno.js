/* Terreno por trozos (dos niveles de detalle), árboles y rocas instanciados, y montañas de fondo. */
import * as THREE from 'three';
import {N, V, ESCALON, TROZO, NT, SUELOS, AGUA, CAMINO, alturaEn} from './mundo.js';
import {geoAdorno, variantes} from './modelos.js';

const R = 20, NR = N / R;              // trozos de dibujo (para descartar lo que no se ve)
const COL = SUELOS.map(s => new THREE.Color(s[1]));
const ROCA_PARED = new THREE.Color('#77736e'), ROCA_HONDA = new THREE.Color('#615d5a'), ESPUMA = new THREE.Color('#a9d8e6');
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

export function crearTerreno(escena, m) {
  const mat = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
  const grupo = new THREE.Group(); escena.add(grupo);
  const trozos = [], sucios = new Set(), adornosSucios = new Set();

  /* geometría de un trozo con paso 1 (cerca) o 2 (lejos); lleva un faldón para tapar las juntas entre niveles */
  function geometria(rx, rz, paso) {
    const pos = [], col = [], c = new THREE.Color();
    const x0 = rx * R, z0 = rz * R;
    const y = (x, z) => m.h[z * V + x] * ESCALON;
    const tri = (a, b, d, color, tono) => {
      pos.push(...a, ...b, ...d);
      for (let k = 0; k < 3; k++) col.push(color.r * tono, color.g * tono, color.b * tono);
    };
    for (let j = z0; j < z0 + R; j += paso) for (let i = x0; i < x0 + R; i += paso) {
      let suelo = m.t[j * N + i];
      if (paso > 1) for (let b = 0; b < paso; b++) for (let a = 0; a < paso; a++) { const s = m.t[(j + b) * N + i + a]; if (s === AGUA || (s === CAMINO && suelo !== AGUA)) suelo = s; }
      const p00 = [i, y(i, j), j], p10 = [i + paso, y(i + paso, j), j], p01 = [i, y(i, j + paso), j + paso], p11 = [i + paso, y(i + paso, j + paso), j + paso];
      /* la diagonal que menos dobla, para que los acantilados salgan limpios */
      const tris = Math.abs(p00[1] - p11[1]) <= Math.abs(p10[1] - p01[1]) ? [[p00, p11, p10], [p00, p01, p11]] : [[p00, p01, p10], [p10, p01, p11]];
      tris.forEach((t, k) => {
        const salto = Math.max(t[0][1], t[1][1], t[2][1]) - Math.min(t[0][1], t[1][1], t[2][1]);
        let base = COL[suelo];
        if (suelo === AGUA) base = salto > 0.9 * paso ? ESPUMA : COL[AGUA];
        else if (salto > 1.25 * paso) base = salto > 3 * paso ? ROCA_HONDA : ROCA_PARED;
        c.copy(base);
        tri(t[0], t[1], t[2], c, 0.93 + hash(i * 2 + k, j) * 0.13);
      });
    }
    /* faldón */
    const lado = (ax, az, bx, bz) => {
      const a = [ax, y(ax, az), az], b = [bx, y(bx, bz), bz];
      /* en el borde del mapa baja hasta el suelo de fuera */
      const orilla = (ax === bx && (ax === 0 || ax === N)) || (az === bz && (az === 0 || az === N));
      const a2 = [ax, orilla ? -0.6 : a[1] - 2.5, az], b2 = [bx, orilla ? -0.6 : b[1] - 2.5, bz];
      tri(a, b, b2, ROCA_PARED, 0.8); tri(a, b2, a2, ROCA_PARED, 0.8);
    };
    for (let k = 0; k < R; k += paso) {
      lado(x0 + k, z0, x0 + k + paso, z0); lado(x0 + R, z0 + k, x0 + R, z0 + k + paso);
      lado(x0 + k + paso, z0 + R, x0 + k, z0 + R); lado(x0, z0 + k + paso, x0, z0 + k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }

  for (let rz = 0; rz < NR; rz++) for (let rx = 0; rx < NR; rx++) {
    const malla = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    malla.receiveShadow = true; grupo.add(malla);
    trozos.push({rx, rz, malla, geo: [null, null], nivel: -1, cx: rx * R + R / 2, cz: rz * R + R / 2});
    sucios.add(rz * NR + rx);
  }

  /* ---- árboles y rocas: una malla instanciada por modelo y por trozo de 40×40 ---- */
  const adornos = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), EJE = new THREE.Vector3(0, 1, 0);
  for (let cz = 0; cz < NT; cz++) for (let cx = 0; cx < NT; cx++) { adornos.push({cx, cz, mallas: [], nivel: 0}); adornosSucios.add(cz * NT + cx); }
  function montaAdornos(a) {
    for (const x of a.mallas) { grupo.remove(x); x.dispose(); }
    a.mallas = [];
    const listas = new Map();
    for (let j = a.cz * TROZO; j < (a.cz + 1) * TROZO; j++) for (let i = a.cx * TROZO; i < (a.cx + 1) * TROZO; i++) {
      const t = m.d[j * N + i];
      if (!t) continue;
      const clave = t * 10 + Math.floor(hash(i + 5, j + 11) * variantes(t));      // el tipo y su variante
      if (!listas.has(clave)) listas.set(clave, []);
      listas.get(clave).push([i, j]);
    }
    a.faltan = false;
    for (const [clave, celdas] of listas) {
      const t = Math.floor(clave / 10), geo = geoAdorno(t, a.nivel, clave % 10);
      if (!geo) { a.faltan = true; continue; }
      const malla = new THREE.InstancedMesh(geo, mat, celdas.length);
      celdas.forEach(([i, j], k) => {
        const x = i + 0.5 + (hash(i, j) - 0.5) * 0.5, z = j + 0.5 + (hash(j, i) - 0.5) * 0.5, s = 0.8 + hash(i + 7, j) * 0.5;
        P.set(x, alturaEn(m, x, z) - 0.08, z); Q.setFromAxisAngle(EJE, hash(i, j + 3) * 6.283); S.setScalar(s);
        malla.setMatrixAt(k, M.compose(P, Q, S));
      });
      malla.castShadow = a.nivel === 0; malla.userData.tipo = t;
      malla.computeBoundingSphere(); grupo.add(malla); a.mallas.push(malla);
    }
  }

  /* ---- el paisaje sigue fuera del mapa (no editable) y se pierde en la niebla ---- */
  const liso = t => t * t * (3 - 2 * t);
  const ruido = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = liso(x - i), v = liso(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  const fbm = (x, z) => ruido(x, z) * 0.6 + ruido(x * 2.3 + 9, z * 2.3 + 4) * 0.28 + ruido(x * 5.1 + 3, z * 5.1 + 7) * 0.12;
  const ANILLOS = [0, 3, 7, 12, 18, 26, 35, 46, 59, 74, 92, 113, 138, 168, 204, 248, 300, 360], PUNTOS = 4 * N;
  const exterior = new THREE.Mesh(new THREE.BufferGeometry(), mat); escena.add(exterior);
  const lejanos = new THREE.InstancedMesh(geoAdorno(1, 1) || new THREE.BufferGeometry(), mat, 3200); lejanos.count = 0; lejanos.frustumCulled = false; escena.add(lejanos);
  let fueraSucio = true;
  function montaFuera() {
    /* punto k del contorno cuadrado situado a distancia d del borde del mapa */
    const punto = (k, d) => {
      const lado = Math.floor(k / N), f = (k % N) / N, a = -d + f * (N + 2 * d), b = N + d - f * (N + 2 * d);
      return lado === 0 ? [a, -d] : lado === 1 ? [N + d, a] : lado === 2 ? [b, N + d] : [-d, b];
    };
    const borde = new Float32Array(PUNTOS);
    for (let k = 0; k < PUNTOS; k++) { const [x, z] = punto(k, 0); borde[k] = m.h[Math.round(z) * V + Math.round(x)] * ESCALON; }
    const suave = r => { if (!r) return borde; const o = new Float32Array(PUNTOS); let t = 0; for (let k = -r; k <= r; k++) t += borde[(k + PUNTOS) % PUNTOS]; for (let k = 0; k < PUNTOS; k++) { o[k] = t / (2 * r + 1); t += borde[(k + r + 1) % PUNTOS] - borde[(k - r + PUNTOS) % PUNTOS]; } return o; };
    const anillos = ANILLOS.map(d => {
      const base = suave(Math.min(60, Math.round(d / 2))), paso = d < 30 ? 1 : d < 90 ? 2 : d < 200 ? 5 : 8, pts = [];
      for (let k = 0; k < PUNTOS; k++) {
        let [x, z] = punto(k, d), y = base[k];
        if (d) {
          const cresta = 1 - Math.abs(fbm(x / 46, z / 46) * 2 - 1), monte = 3 + Math.pow(cresta, 2.4) * (24 + Math.min(34, d * 0.22)) + fbm(x / 13, z / 13) * 9;
          const t = liso(Math.min(1, d / 48));
          y = y * (1 - t) + monte * t + (ruido(x / 5, z / 5) - 0.5) * 3 * Math.min(1, d / 6);
          x += (ruido(x / 7 + 31, z / 7) - 0.5) * Math.min(d * 0.12, 6); z += (ruido(x / 7, z / 7 + 31) - 0.5) * Math.min(d * 0.12, 6);
        }
        pts.push([x, y, z]);
      }
      return {pts, paso, d};
    });
    const pos = [], col = [], arboles = [], c = new THREE.Color();
    const verde = COL[0], roca = new THREE.Color('#87837d'), nieve = new THREE.Color('#eef3f6');
    const tri = (p, q, r, k) => {
      const alto = (p[1] + q[1] + r[1]) / 3, salto = Math.max(p[1], q[1], r[1]) - Math.min(p[1], q[1], r[1]);
      const ancho = Math.max(Math.hypot(p[0] - q[0], p[2] - q[2]), Math.hypot(p[0] - r[0], p[2] - r[2]), 1);
      c.copy(alto > 25 + ruido(p[0] / 9, p[2] / 9) * 7 ? nieve : alto > 17 || salto / ancho > 0.75 ? roca : verde);
      const t = 0.92 + hash(k, pos.length) * 0.14;
      pos.push(...p, ...r, ...q);                       // el contorno gira de forma que así miran hacia arriba
      for (let n = 0; n < 3; n++) col.push(c.r * t, c.g * t, c.b * t);
    };
    for (let r = 0; r + 1 < anillos.length; r++) {
      const A = anillos[r], B = anillos[r + 1], paso = B.paso;
      for (let k = 0; k < PUNTOS; k += paso) {
        const b0 = B.pts[k], b1 = B.pts[(k + paso) % PUNTOS];
        /* el anillo de dentro puede ser más fino: se cose en abanico para no dejar rendijas */
        const medio = Math.floor(paso / 2 / A.paso) * A.paso;
        for (let q = 0; q < paso; q += A.paso) tri(A.pts[k + q], q < medio ? b0 : b1, A.pts[(k + q + A.paso) % PUNTOS], k);
        tri(A.pts[k + medio], b0, b1, k);
        if (B.d < 120) for (let q = 0; q < 3; q++) {
          if (arboles.length >= 3200 || hash(k * 3 + q, r) > 0.42) continue;
          const u = hash(k + q, r * 7), v = hash(k * 5, r + q), a = A.pts[(k + Math.floor(u * paso)) % PUNTOS];
          const p = [a[0] + (b0[0] - a[0]) * v, a[1] + (b0[1] - a[1]) * v, a[2] + (b0[2] - a[2]) * v];
          if (p[1] < 16 && p[1] > 1) arboles.push(p);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    exterior.geometry.dispose(); exterior.geometry = g;
    arboles.forEach((p, k) => lejanos.setMatrixAt(k, M.compose(P.set(p[0], p[1] - 0.2, p[2]), Q.identity(), S.setScalar(0.9 + hash(k, 3) * 0.8))));
    lejanos.count = arboles.length; lejanos.instanceMatrix.needsUpdate = true;
  }

  return {
    material: mat,
    /* marca como cambiada la casilla (o vértice) i, j */
    tocar(i, j) {
      if (i < 3 || j < 3 || i > N - 3 || j > N - 3) fueraSucio = true;
      for (const di of [-1, 0]) for (const dj of [-1, 0]) {
        const x = Math.min(N - 1, Math.max(0, i + di)), z = Math.min(N - 1, Math.max(0, j + dj));
        sucios.add(Math.floor(z / R) * NR + Math.floor(x / R));
        adornosSucios.add(Math.floor(z / TROZO) * NT + Math.floor(x / TROZO));
      }
    },
    /* han llegado modelos: se montan los trozos que los esperaban */
    modelos() { lejanos.geometry = geoAdorno(1, 1) || lejanos.geometry; adornos.forEach((a, k) => { if (a.faltan) adornosSucios.add(k); }); },
    todo() { fueraSucio = true; trozos.forEach((t, k) => sucios.add(k)); adornos.forEach((a, k) => adornosSucios.add(k)); },
    /* detalle según la distancia a lo que se está mirando; devuelve true si ha cambiado algo */
    actualizar(foco, dist) {
      let cambio = false;
      if (fueraSucio) { montaFuera(); fueraSucio = false; cambio = true; }
      for (const k of sucios) { const t = trozos[k]; t.geo.forEach(g => g && g.dispose()); t.geo = [null, null]; t.nivel = -1; }
      const cerca = 55 + dist * 0.35;
      for (const t of trozos) {
        const nivel = Math.hypot(t.cx - foco.x, t.cz - foco.z) < cerca && dist < 230 ? 0 : 1;
        if (nivel === t.nivel) continue;
        t.geo[nivel] = t.geo[nivel] || geometria(t.rx, t.rz, nivel + 1);
        t.malla.geometry = t.geo[nivel]; t.nivel = nivel; cambio = true;
      }
      sucios.clear();
      adornos.forEach((a, k) => {
        const nivel = Math.hypot((a.cx + 0.5) * TROZO - foco.x, (a.cz + 0.5) * TROZO - foco.z) < cerca + 15 && dist < 200 ? 0 : 1;
        if (nivel === a.nivel && !adornosSucios.has(k)) return;
        a.nivel = nivel; montaAdornos(a); cambio = true;
      });
      adornosSucios.clear();
      return cambio;
    },
    /* punto del terreno bajo un rayo (sin probar triángulos: se avanza por el mapa de alturas) */
    cortar(rayo) {
      const o = rayo.origin, d = rayo.direction, p = new THREE.Vector3();
      let antes = 0;
      for (let s = 0; s < 1200; s += 0.7) {
        p.copy(o).addScaledVector(d, s);
        if (p.x >= 0 && p.z >= 0 && p.x <= N && p.z <= N && p.y <= alturaEn(m, p.x, p.z)) {
          let a = antes, b = s;
          for (let n = 0; n < 12; n++) { const c = (a + b) / 2; p.copy(o).addScaledVector(d, c); if (p.y <= alturaEn(m, p.x, p.z)) b = c; else a = c; }
          return p.copy(o).addScaledVector(d, b);
        }
        antes = s;
      }
      return null;
    }
  };
}
