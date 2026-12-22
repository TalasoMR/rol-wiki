/* Constructor del barco: a partir de los datos (eslora, manga, cubiertas, mástiles, colores, bandera, mascarón)
   devuelve un grupo de three.js. Unidad = una casilla de la cuadrícula. Proa hacia +X, agua en y = 0. */
import * as THREE from 'three';
import {Sopa, color, prisma, caja, G} from './sopa.js';
import {mascaron} from './mascarones.js';
import {crearBandera} from './banderas.js';

export const LIMITES = {eslora: [12, 30], manga: [5, 13], cubiertas: [0, 4], mastiles: [1, 4]};
export const COLORES = [['casco', 'Casco'], ['franjas', 'Franjas y detalles'], ['madera', 'Madera de cubierta'],
  ['velas', 'Velas'], ['barandillas', 'Barandillas'], ['adornos', 'Adornos']];
export const POR_DEFECTO = () => ({
  nombre: '', eslora: 20, manga: 8, cubiertas: 2, mastiles: 3,
  colores: {casco: '#6b3f22', franjas: '#d9a441', madera: '#c69a62', velas: '#efe3c2', barandillas: '#4a2c17', adornos: '#d9a441'},
  bandera: {icono: 'pirate-skull', color: '#f3e6c8', fondo: '#1b1b22', forma: 'rect'},
  mascaron: {tipo: 'sirena', color: '#d9a441'}
});
export const CLAVES = ['nombre', 'eslora', 'manga', 'cubiertas', 'mastiles', 'colores', 'bandera', 'mascaron'];

const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const suave = x => { x = mate(x, 0, 1); return x * x * (3 - 2 * x); };
const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : null;

/* datos sin fiarse: rellena lo que falte y recorta a los límites */
export function normalizar(d) {
  const e = POR_DEFECTO(), n = (v, k, def) => { const [a, b] = LIMITES[k]; return Number.isFinite(+v) ? Math.round(mate(+v, a, b)) : def; };
  d = d || {};
  e.nombre = String(d.nombre || '');
  e.eslora = n(d.eslora, 'eslora', e.eslora); e.manga = n(d.manga, 'manga', e.manga);
  e.cubiertas = n(d.cubiertas, 'cubiertas', e.cubiertas); e.mastiles = n(d.mastiles, 'mastiles', e.mastiles);
  for (const [k] of COLORES) e.colores[k] = hex((d.colores || {})[k]) || e.colores[k];
  const b = d.bandera || {};
  e.bandera = {icono: typeof b.icono === 'string' && b.icono ? b.icono : e.bandera.icono, color: hex(b.color) || e.bandera.color,
    fondo: hex(b.fondo) || e.bandera.fondo, forma: b.forma || e.bandera.forma};
  const m = d.mascaron || {};
  e.mascaron = {tipo: typeof m.tipo === 'string' ? m.tipo : e.mascaron.tipo, color: hex(m.color) || e.mascaron.color};
  return e;
}

/* medidas derivadas, también las usan la cámara y las fases siguientes */
export function medidas(e) {
  const L = e.eslora, B = e.manga, H = 2.2 + 1.8 * e.cubiertas;
  return {L, B, H, keelY: -0.6 * H, deckY: 0.4 * H, mastil: 4 + 0.36 * L + 0.2 * B};
}

function perfil(t) {
  if (t < 0.14) return 0.72 + 0.28 * suave(t / 0.14);
  if (t < 0.52) return 1;
  return Math.max(0.03, 1 - Math.pow((t - 0.52) / 0.48, 1.7) * 0.97);
}
/* posición de la sección t (0 = popa, 1 = proa) */
function anillo(t, d) {
  const w = d.B / 2 * perfil(t), x = (t - 0.5) * d.L, dk = d.deckY;
  const rise = 0.55 * suave((t - 0.8) / 0.2) + 0.4 * suave((0.16 - t) / 0.16), bw = 0.8 + rise;
  const keel = d.keelY + d.H * 0.5 * Math.pow(Math.max(0, (t - 0.55) / 0.45), 1.6) + 0.12 * d.H * suave((0.2 - t) / 0.2);
  const vuelo = y => d.L * 0.07 * suave((t - 0.6) / 0.4) * mate((y - d.keelY) / d.H, 0, 1.3);
  const yy = [keel, keel + (dk - keel) * 0.2, keel + (dk - keel) * 0.55, dk - 0.55, dk, dk + bw];
  const zz = [0, 0.5, 0.92, 1, 1.04, 1.04];
  return {t, w, bw, x, yy, zz, vuelo, pts: yy.map((y, i) => ({x: x + vuelo(y), y, z: w * zz[i]}))};
}

export function construir(est, banderaCache) {
  const e = normalizar(est), d = medidas(e), C = Object.fromEntries(Object.entries(e.colores).map(([k, v]) => [k, color(v)]));
  const S = new Sopa(), grupo = new THREE.Group(), banderas = [];
  const N = 16, anillos = Array.from({length: N + 1}, (_, i) => anillo(i / N, d));
  const dk = d.deckY;

  /* ---- casco ---- */
  const COL_SEG = [C.casco, C.casco, C.casco, C.franjas, C.casco];     // keel→borda, por tramo
  const lado = (r, s) => r.pts.map(p => [p.x, p.y, p.z * s]);
  const perimetro = r => {                // babor (arriba→quilla) + estribor (quilla→arriba)
    const iz = lado(r, -1), de = lado(r, 1);
    return {pts: iz.slice(1).reverse().concat([iz[0]], de.slice(1)), seg: COL_SEG.slice().reverse().concat(COL_SEG)};
  };
  for (let i = 0; i < N; i++) {
    const A = perimetro(anillos[i]), B = perimetro(anillos[i + 1]);
    for (let k = 0; k < A.pts.length - 1; k++) S.quad(A.pts[k], A.pts[k + 1], B.pts[k + 1], B.pts[k], A.seg[k]);
  }
  /* espejo de popa y ventanas */
  const popa = perimetro(anillos[0]), medio = [anillos[0].x, (anillos[0].yy[0] + anillos[0].yy[5]) / 2, 0];
  for (let k = 0; k < popa.pts.length - 1; k++) S.tri(medio, popa.pts[k + 1], popa.pts[k], popa.seg[k]);
  const a0 = anillos[0];
  for (const z of [-0.28, 0, 0.28]) {
    const zz = z * a0.w * 2, y0 = a0.yy[3] - 0.9, x = a0.x - 0.03;
    S.quad([x, y0, zz - 0.28], [x, y0, zz + 0.28], [x, y0 + 0.55, zz + 0.28], [x, y0 + 0.55, zz - 0.28], C.adornos);
    S.quad([x - 0.01, y0 + 0.08, zz - 0.2], [x - 0.01, y0 + 0.08, zz + 0.2], [x - 0.01, y0 + 0.47, zz + 0.2], [x - 0.01, y0 + 0.47, zz - 0.2], color('#1b2a38'));
  }

  /* ---- borda: cara interior y remate ---- */
  for (let i = 0; i < N; i++) {
    const r0 = anillos[i], r1 = anillos[i + 1];
    for (const s of [-1, 1]) {
      const f = (r, y, kz) => [r.x + r.vuelo(y), y, r.w * kz * s];
      S.quad(f(r0, dk, 0.95), f(r1, dk, 0.95), f(r1, dk + r1.bw, 0.95), f(r0, dk + r0.bw, 0.95), C.barandillas);
      S.quad(f(r0, dk + r0.bw, 0.95), f(r1, dk + r1.bw, 0.95), f(r1, dk + r1.bw, 1.04), f(r0, dk + r0.bw, 1.04), C.barandillas);
    }
  }
  /* ---- cubierta: tablones a lo largo, dos tonos ---- */
  const TABLONES = 10, claro = color(e.colores.madera, 0.06), oscuro = color(e.colores.madera, -0.12);
  for (let i = 0; i < N; i++) {
    const r0 = anillos[i], r1 = anillos[i + 1];
    for (let j = 0; j < TABLONES; j++) {
      const a = -0.95 + 1.9 * j / TABLONES, b = -0.95 + 1.9 * (j + 1) / TABLONES;
      S.quad([r0.x + r0.vuelo(dk), dk, r0.w * a], [r1.x + r1.vuelo(dk), dk, r1.w * a], [r1.x + r1.vuelo(dk), dk, r1.w * b], [r0.x + r0.vuelo(dk), dk, r0.w * b], j % 2 ? claro : oscuro);
    }
  }

  /* ---- adornos: friso dorado en la proa y farolas en la popa ---- */
  const proa = anillos[N], tp = proa.pts[5];
  prisma(S, [tp.x - d.L * 0.12, dk + 0.4, 0], [tp.x + 0.05, dk + 0.5, 0], 0.16, 0.12, 5, C.adornos);
  for (const s of [-1, 1]) {
    const x = a0.x + 0.5, z = a0.w * 0.88 * s;
    prisma(S, [x, dk + a0.bw, z], [x, dk + a0.bw + 1.3, z], 0.07, 0.07, 4, C.barandillas);
    caja(S, [x, dk + a0.bw + 1.55, z], [0.34, 0.36, 0.34], C.adornos);
    S.forma(G.cono(4), [x, dk + a0.bw + 1.88, z], [0.26, 0.24, 0.26], [0, Math.PI / 4, 0], C.barandillas);
  }

  /* ---- bauprés y foque ---- */
  const punta = [tp.x + d.B * 0.6, dk + 0.7 + d.B * 0.14, 0];
  prisma(S, [tp.x - d.L * 0.1, dk + 0.45, 0], punta, 0.22, 0.09, 6, C.barandillas);
  S.forma(G.ico(), punta, [0.14, 0.14, 0.14], [0, 0, 0], C.adornos);

  /* ---- mástiles ---- */
  const T = [[0.5], [0.66, 0.32], [0.7, 0.46, 0.2], [0.74, 0.56, 0.38, 0.19]][e.mastiles - 1];
  const ESC = e.mastiles === 1 ? [1] : e.mastiles === 2 ? [0.9, 1] : e.mastiles === 3 ? [0.88, 1, 0.74] : [0.85, 1, 0.9, 0.72];
  const velas = color(e.colores.velas);
  const mastiles = T.map((t, i) => ({x: (t - 0.5) * d.L, h: d.mastil * ESC[i], i}));
  const rm = 0.14 + 0.012 * d.L;
  const principal = mastiles.reduce((a, b) => b.h > a.h ? b : a);
  for (const m of mastiles) {
    const top = dk + m.h;
    prisma(S, [m.x, dk - 0.3, 0], [m.x, top, 0], rm, rm * 0.55, 6, C.barandillas);
    S.forma(G.ico(), [m.x, top + 0.05, 0], [rm * 1.3, rm * 1.3, rm * 1.3], [0, 0, 0], C.adornos);
    const tiers = m.h > 9 ? [[0.34, 0.33, 1.05], [0.7, 0.24, 0.8]] : [[0.4, 0.4, 1.0]];
    tiers.forEach(([fy, fh, fw], ti) => {
      const y = dk + m.h * (fy + fh), ancho = d.B * 0.58 * fw * (0.85 + 0.15 * ESC[m.i]);
      prisma(S, [m.x + 0.02, y, -ancho - 0.25], [m.x + 0.02, y, ancho + 0.25], rm * 0.55, rm * 0.55, 5, C.barandillas);   // verga
      S.forma(G.ico(), [m.x + 0.02, y, ancho + 0.3], [0.1, 0.1, 0.1], [0, 0, 0], C.adornos);
      S.forma(G.ico(), [m.x + 0.02, y, -ancho - 0.3], [0.1, 0.1, 0.1], [0, 0, 0], C.adornos);
      vela(S, m.x + 0.12, y - 0.1, y - m.h * fh, ancho, 0.55 + 0.04 * d.L * 0.1, velas, ti);
    });
    if (m === principal) {                                                                                       // cofa
      const y = dk + m.h * 0.8;
      prisma(S, [m.x, y, 0], [m.x, y + 0.55, 0], 0.62, 0.78, 8, C.barandillas);
      prisma(S, [m.x, y + 0.55, 0], [m.x, y + 0.62, 0], 0.8, 0.8, 8, C.adornos);
    }
    /* bandera en lo alto del mástil: la del palo mayor, grande; las demás, más pequeñas */
    const hF = m === principal ? 1.5 + 0.06 * d.L : 0.9 + 0.04 * d.L, b = crearBandera(e.bandera, hF);
    prisma(S, [m.x, top, 0], [m.x, top + hF * 1.1, 0], 0.05, 0.03, 4, C.barandillas);
    b.malla.position.set(m.x, top + 0.2 + hF / 2, 0);
    grupo.add(b.malla); banderas.push(b);
  }
  /* foque: triángulo del bauprés al palo de proa */
  const pr = mastiles.reduce((a, b) => b.x > a.x ? b : a);
  const p0 = [punta[0] - 0.1, punta[1] - 0.1, 0], p1 = [pr.x + 0.2, dk + pr.h * 0.7, 0], p2 = [pr.x + 0.2, dk + pr.h * 0.3, 0];
  const pm = [(p0[0] + p1[0] + p2[0]) / 3 + 0.2, (p0[1] + p1[1] + p2[1]) / 3, 0.28];
  S.tri(p0, p1, pm, color(e.colores.velas, 0.05)); S.tri(p1, p2, pm, color(e.colores.velas, 0.0)); S.tri(p2, p0, pm, color(e.colores.velas, -0.06));

  /* ---- mascarón ---- */
  if (e.mascaron.tipo !== 'ninguno') mascaron(S, e.mascaron.tipo, e.mascaron.color, [tp.x - 0.05, dk - 0.6, 0], 0.8 + d.B * 0.09);

  const casco = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide}));
  casco.castShadow = true; casco.receiveShadow = true;
  grupo.add(casco);
  grupo.userData = {banderas, medidas: d, altura: Math.max(...mastiles.map(m => m.h)) + dk};
  return grupo;
}

/* vela cuadra con barriga hacia la proa (+X) */
function vela(S, x, yAlto, yBajo, semiancho, barriga, col, fila) {
  const NU = 6, NV = 4, P = [];
  for (let v = 0; v <= NV; v++) {
    P.push([]);
    for (let u = 0; u <= NU; u++) {
      const uu = u / NU * 2 - 1, vv = v / NV;
      P[v].push([x + barriga * (1 - uu * uu) * Math.sin(Math.PI * (0.05 + 0.9 * vv)), yAlto - vv * (yAlto - yBajo) + 0.08 * uu * uu * vv * 0 + 0.25 * uu * uu * vv, uu * semiancho * (1 - 0.06 * vv)]);
    }
  }
  for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) {
    const tono = ((u + v) % 2 ? 0.035 : -0.02) - fila * 0.015;
    S.quad(P[v][u], P[v][u + 1], P[v + 1][u + 1], P[v + 1][u], color(col, 0).lerp(new THREE.Color(tono > 0 ? '#fff' : '#000'), Math.abs(tono) * 2));
  }
}

export function liberar(grupo) {
  grupo.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
