/* Terreno por trozos (dos niveles de detalle), árboles y rocas instanciados, y montañas de fondo. */
import * as THREE from 'three';
import {N, V, ESCALON, TROZO, NT, SUELOS, AGUA, CAMINO, alturaEn} from './mundo.js';
import {geoAdorno} from './modelos.js';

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
      if (!listas.has(t)) listas.set(t, []);
      listas.get(t).push([i, j]);
    }
    for (const [t, celdas] of listas) {
      const malla = new THREE.InstancedMesh(geoAdorno(t, a.nivel), mat, celdas.length);
      celdas.forEach(([i, j], k) => {
        const x = i + 0.5 + (hash(i, j) - 0.5) * 0.5, z = j + 0.5 + (hash(j, i) - 0.5) * 0.5, s = 0.8 + hash(i + 7, j) * 0.5;
        P.set(x, alturaEn(m, x, z) - 0.08, z); Q.setFromAxisAngle(EJE, hash(i, j + 3) * 6.283); S.setScalar(s);
        malla.setMatrixAt(k, M.compose(P, Q, S));
      });
      malla.castShadow = a.nivel === 0; malla.userData.tipo = t;
      malla.computeBoundingSphere(); grupo.add(malla); a.mallas.push(malla);
    }
  }

  /* suelo de fuera del mapa, para que no flote en el cielo */
  const fuera = new THREE.Mesh(new THREE.CircleGeometry(900, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({color: '#6d7468'}));
  fuera.position.set(N / 2, -0.6, N / 2); escena.add(fuera);

  /* ---- montañas nevadas alrededor del mapa ---- */
  {
    const pos = [], col = [], roca = new THREE.Color('#7d8390'), nieve = new THREE.Color('#f1f5f9');
    for (let k = 0; k < 56; k++) {
      const a = k / 56 * Math.PI * 2 + hash(k, 1) * 0.1, d = 185 + hash(k, 2) * 90, r = 28 + hash(k, 3) * 34, alto = 40 + hash(k, 4) * 55;
      const cx = N / 2 + Math.cos(a) * d, cz = N / 2 + Math.sin(a) * d, lados = 7, corte = 0.62;
      const punto = (i, f) => { const q = i / lados * Math.PI * 2, rr = r * (1 - f) * (0.8 + hash(k, i % lados + 9) * 0.4); return [cx + Math.cos(q) * rr, f * alto, cz + Math.sin(q) * rr]; };
      const tri = (p, q, s, c, t) => { pos.push(...p, ...q, ...s); for (let n = 0; n < 3; n++) col.push(c.r * t, c.g * t, c.b * t); };
      for (let i = 0; i < lados; i++) {
        const t = 0.9 + hash(k, i) * 0.18;
        tri(punto(i, 0), punto(i, corte), punto(i + 1, corte), roca, t); tri(punto(i, 0), punto(i + 1, corte), punto(i + 1, 0), roca, t);
        tri(punto(i, corte), [cx, alto, cz], punto(i + 1, corte), nieve, t);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    escena.add(new THREE.Mesh(g, mat));
  }

  return {
    material: mat,
    /* marca como cambiada la casilla (o vértice) i, j */
    tocar(i, j, adorno) {
      for (const di of [-1, 0]) for (const dj of [-1, 0]) {
        const x = Math.min(N - 1, Math.max(0, i + di)), z = Math.min(N - 1, Math.max(0, j + dj));
        sucios.add(Math.floor(z / R) * NR + Math.floor(x / R));
        adornosSucios.add(Math.floor(z / TROZO) * NT + Math.floor(x / TROZO));
      }
    },
    todo() { trozos.forEach((t, k) => sucios.add(k)); adornos.forEach((a, k) => adornosSucios.add(k)); },
    /* detalle según la distancia a lo que se está mirando; devuelve true si ha cambiado algo */
    actualizar(foco, dist) {
      let cambio = false;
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
