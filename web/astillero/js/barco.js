/* Constructor del barco con las piezas .glb propias (casco modular, aparejo, obenques, mascarón, elementos de cubierta):
   a partir de los datos (eslora, manga, cubiertas, mástiles, colores, bandera, mascarón) devuelve un grupo de three.js. Unidad = una casilla de la cuadrícula. Proa hacia +X, agua en y = 0. */
import * as THREE from 'three';
import {Sopa, color} from './sopa.js';
import {anadirElementos, TIPOS_CUBIERTA} from './cubierta.js';
import {crearBandera} from './banderas.js';
import {poner, matriz, paleta, anclaDe} from './piezas.js';
import {esGigante, medidasG, semiG, corteG, mastilesG, piezasG, construirG} from './gigante.js';

export const LIMITES = {eslora: [12, 1500], manga: [5, 650], cubiertas: [0, 60], mastiles: [1, 36]};
/* lo máximo crece con la eslora (hasta 30 m, igual que siempre) */
export const maxManga = L => Math.max(13, Math.round(L * 13 / 30));
export const maxCubiertas = L => L <= 30 ? 4 : Math.min(60, 4 + Math.floor((L - 30) / 25));
export const COLORES = [['casco', 'Casco'], ['franjas', 'Franjas y detalles'], ['madera', 'Madera de cubierta'],
  ['velas', 'Velas'], ['barandillas', 'Barandillas'], ['adornos', 'Adornos']];
export const POR_DEFECTO = () => ({
  nombre: '', eslora: 20, manga: 8, cubiertas: 2, mastiles: 3,
  colores: {casco: '#6b3f22', franjas: '#d9a441', madera: '#c69a62', velas: '#efe3c2', barandillas: '#4a2c17', adornos: '#d9a441'},
  bandera: {icono: 'pirate-skull', color: '#f3e6c8', fondo: '#1b1b22', forma: 'rect'},
  mascaron: {tipo: 'sirena', color: ''}, elementos: {}, salas: {}
});
/* por debajo de 15 m no caben cuatro mástiles: las velas y las cofas se pisan */
export const maxMastiles = L => L < 15 ? 3 : L <= 30 ? 4 : Math.min(36, 4 + Math.floor((L - 30) / 45));
export const CLAVES = ['nombre', 'eslora', 'manga', 'cubiertas', 'mastiles', 'colores', 'bandera', 'mascaron', 'elementos', 'salas'];

const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const suave = x => { x = mate(x, 0, 1); return x * x * (3 - 2 * x); };
const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : null;

/* datos sin fiarse: rellena lo que falte y recorta a los límites */
export function normalizar(d) {
  const e = POR_DEFECTO(), n = (v, k, def) => { const [a, b] = LIMITES[k]; return Number.isFinite(+v) ? Math.round(mate(+v, a, b)) : def; };
  d = d || {};
  e.nombre = String(d.nombre || '');
  e.eslora = n(d.eslora, 'eslora', e.eslora); e.manga = Math.min(n(d.manga, 'manga', e.manga), maxManga(e.eslora));
  e.cubiertas = Math.min(n(d.cubiertas, 'cubiertas', e.cubiertas), maxCubiertas(e.eslora)); e.mastiles = Math.min(n(d.mastiles, 'mastiles', e.mastiles), maxMastiles(e.eslora));
  for (const [k] of COLORES) e.colores[k] = hex((d.colores || {})[k]) || e.colores[k];
  const b = d.bandera || {};
  e.bandera = {icono: typeof b.icono === 'string' && b.icono ? b.icono : e.bandera.icono, color: hex(b.color) || e.bandera.color,
    fondo: hex(b.fondo) || e.bandera.fondo, forma: b.forma || e.bandera.forma};
  const m = d.mascaron || {};
  e.mascaron = {tipo: typeof m.tipo === 'string' ? m.tipo : e.mascaron.tipo, color: (hex(m.color) || '').toLowerCase() === '#d9a441' ? '' : (hex(m.color) || '')};   // el dorado era el valor por defecto antiguo: no cuenta como elegido
  e.elementos = elementosValidos(d.elementos);
  e.salas = salasValidas(d.salas);
  return e;
}
const TIPOS_EL = () => TIPOS_CUBIERTA;
function elementosValidos(m) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  for (const [id, v] of Object.entries(m).slice(0, 400)) {
    if (!/^[A-Za-z0-9]{1,16}$/.test(id) || !v || !TIPOS_EL().includes(v.t) || !['p', 'a', 'c'].includes(v.z)) continue;
    const i = Math.round(+v.i), j = Math.round(+v.j), g = ((Math.round(+v.g) % 4) + 4) % 4;
    if (Number.isFinite(i) && Number.isFinite(j)) out[id] = {t: v.t, z: v.z, i, j, g};
  }
  return out;
}

export const MAX_SALAS = 500;
/* habitaciones: solo se comprueba la forma de los datos; que quepan en el casco se comprueba al dibujarlas */
const HEX = v => hex(v);
function salasValidas(m) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  const n = (v, a, b, def) => Number.isFinite(+v) ? Math.round(mate(+v, a, b)) : def;
  for (const [id, s] of Object.entries(m).slice(0, MAX_SALAS)) {
    if (!/^[A-Za-z0-9]{1,16}$/.test(id) || !s || typeof s !== 'object') continue;
    const w = n(s.w, 1, 40, 3), h = n(s.h, 1, 40, 3);
    out[id] = {t: String(s.t || 'vacia').slice(0, 30), n: String(s.n || '').slice(0, 40), c: n(s.c, 0, 60, 1), i: n(s.i, -800, 800, 0), j: n(s.j, -340, 340, 0), w, h,
      cp: HEX(s.cp) || '#8a6a48', cs: HEX(s.cs) || '#b08a5a', cd: HEX(s.cd) || '#a33b3b',
      m: (Array.isArray(s.m) ? s.m : []).slice(0, 200).filter(o => o && typeof o.t === 'string').map(o => ({t: o.t.slice(0, 30), i: n(o.i, 0, 39, 0), j: n(o.j, 0, 39, 0), g: ((n(o.g, -8, 8, 0) % 4) + 4) % 4})),
      p: (Array.isArray(s.p) ? s.p : []).slice(0, 40).filter(x => typeof x === 'string').map(x => x.slice(0, 80))};
  }
  return out;
}

/* ============ medidas ============ */
/* Alturas en proporción a la eslora, como las piezas del casco: cada cubierta interior mide 1,7 m de suelo a suelo (0,6 sobre el agua y 1,1 bajo ella);
   bajo la más baja queda la bodega (la base del casco), de 1,8 + 0,07·eslora. Alcázar (1,80 m) y castillo (1,40 m) tienen altura fija. */
export function medidas(e) {
  if (esGigante(e)) return medidasG(e);
  const L = e.eslora, B = e.manga, deckY = 1.0 + 0.04 * L + 0.6 * e.cubiertas, keelY = -(0.8 + 0.03 * L + 1.1 * e.cubiertas), hb = 1.8 + 0.07 * L, borda = 0.7 + 0.02 * Math.min(L, 30);
  const n = Math.max(1, Math.round((L - 10) / 2));
  return {L, B, borda, H: deckY - keelY, keelY, deckY, hb, fb: hb / 3.2, fo: borda / 1.1, sy: B / 8, n, fx: (L - 10) / (2 * n),
    mastil: 4 + 0.36 * L + 0.2 * B, hp: 1.8, hf: 1.4,
    lP: 4, lF: 6, xP: -L / 2 + 4, xF: L / 2 - 6};
}

/* ============ contorno interior del casco (tablas medidas en las piezas, ver NOTAS_CASCO.md) ============ */
const interp = (X, W, x) => {
  if (x <= X[0]) return W[0];
  for (let i = 1; i < X.length; i++) if (x <= X[i]) return W[i - 1] + (W[i] - W[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]);
  return W[W.length - 1];
};
const POPA = [[0, 1.38, 1.96, 2.40, 2.66], [3.86, 3.66, 3.51, 3.36, 3.22]], PROA = [[0, 1.35, 2.26, 2.99, 3.62, 4.02], [3.86, 3.61, 3.09, 2.28, 1.18, 0]];
/* semianchura interior de un piso (constante de suelo a techo) con 8 m de manga; 0 donde no hay casco */
function semiPiso(d, x) {
  if (x >= d.xP && x <= d.xF) return 3.86;
  if (x < d.xP) return d.xP - x > 2.66 ? 0 : interp(POPA[0], POPA[1], d.xP - x);
  return x - d.xF > 4.02 ? 0 : interp(PROA[0], PROA[1], x - d.xF);
}
/* semianchura interior de la bodega según la altura (Z de la pieza sin estirar) */
const BOD_Z = [0.2, 0.8, 1.6, 2.4, 3.1];
const BOD = [[-2.9, [0, 0, 0, 0, 0]], [-2.25, [0, 0, 0, 2.44, 3.33]], [-1.75, [0, 0, 1.69, 2.95, 3.49]], [-1.25, [0, 0.27, 2.40, 3.29, 3.63]], [-0.75, [0, 0.94, 2.79, 3.39, 3.70]],
  [-0.25, [0, 1.50, 3.04, 3.57, 3.78]], [0, [0, 1.81, 3.17, 3.67, 3.84]], [0.75, [0, 1.42, 2.92, 3.47, 3.69]], [1.75, [0, 0.28, 2.07, 2.93, 3.33]], [2.75, [0, 0, 0, 1.66, 2.47]],
  [3.75, [0, 0, 0, 0, 0.58]], [4.4, [0, 0, 0, 0, 0]]];
const BOD_C = [0, 1.81, 3.17, 3.67, 3.84];
function semiBodega(d, x, z) {
  z = mate(z, 0.2, 3.1);
  let fila;
  if (x >= d.xP && x <= d.xF) fila = BOD_C;
  else {
    const r = x < d.xP ? x - d.xP : x - d.xF;                                  // distancia a la unión (negativa a popa)
    const filas = BOD.filter(f => (r < 0 ? f[0] <= 0 : f[0] >= 0));
    if (r < 0 ? r < filas[0][0] : r > filas[filas.length - 1][0]) return 0;
    fila = BOD_Z.map((_, k) => interp(filas.map(f => f[0]), filas.map(f => f[1][k]), r));
  }
  return interp(BOD_Z, fila, z);
}
/* semianchura interior del casco en ship-local (x a lo largo, y altura): 0 si ahí no hay casco */
export function corteCasco(e, x, y) {
  const d = medidas(e);
  if (d.g) return corteG(d, x, y);
  if (y < d.keelY || y > d.deckY + 0.05) return 0;
  const yb = d.keelY + d.hb;
  return d.sy * (y >= yb ? semiPiso(d, x) : semiBodega(d, x, (y - d.keelY) / d.fb));
}
/* semianchura útil de la cubierta (principal, alcázar y castillo) a lo largo del barco, para colocar elementos */
export function semiancho(e, x) {
  const d = medidas(e);
  if (d.g) return Math.max(0, semiG(d, x) - 0.4);
  if (x >= d.xP - 0.55 && x <= d.xF + 0.55) return d.sy * 3.80;
  if (x < d.xP) return d.sy * (d.xP - x > 3.39 ? 0 : interp([0, 2.66, 3.39], [3.86, 3.22, 3.0], d.xP - x));
  return d.sy * semiPiso(d, x);
}

/* ============ mástiles ============ */
const POS = [[0.52], [0.66, 0.38], [0.70, 0.52, 0.34], [0.72, 0.58, 0.45, 0.32]], ESC = [[1], [0.92, 1], [0.90, 1, 0.78], [0.86, 1, 0.94, 0.76]];
const RM0 = 0.25, RM1 = 0.15, RV0 = 0.13, INC = 18 * Math.PI / 180;
/* posición y altura de los mástiles (de proa a popa). El de proa sube al castillo y el de popa al alcázar si caerían en una escalera o en las bitas;
   los de en medio se quedan en la cubierta principal sin pisar las escaleras. Los usa también la cubierta para saber qué casillas ocupan. */
export function mastilesDe(e, d) {
  if (d.g) return mastilesG(e, d);
  const n = e.mastiles, rm = 0.14 + 0.012 * d.L, a = d.xP + 0.9 + rm, b = d.xF - 0.9 - rm, r = [];
  POS[n - 1].forEach((t, i) => {
    let x = (t - 0.5) * d.L;
    if (i === 0 && n > 1 && ((b < x && x < d.xF + 1.35 + rm) || x > d.xF + 2.85 - rm)) x = d.xF + 2.10;
    else if (i === n - 1 && n > 1 && d.xP - 1.60 - rm < x && x < a) x = d.xP - 2.25;
    else if (!(i === 0 && n > 1 && x > b) && !(i === n - 1 && n > 1 && x < a)) x = a <= b ? mate(x, a, b) : (a + b) / 2;
    if (n === 4 && i === 2 && r[1].x - x < 2.2) x = Math.max(a, r[1].x - 2.2);
    r.push({x, h: d.mastil * ESC[n - 1][i], i, esc: ESC[n - 1][i], rm});
  });
  return r;
}

/* ============ obenques (escala de cuerda de la borda al mástil; montaje de NOTAS_APAREJO.md) ============ */
const REG_POPA = [[-3.9952, 2.8128, 3.32], [-2.8662, 3.3278, 2.82], [-2.1151, 3.6894, 2.42], [-1.4288, 3.9330, 2.16], [-0.6212, 4.0626, 1.98], [0, 4.15, 1.10]];
const REG_PROA = [[0, 4.15, 1.10], [0.6361, 3.9781, 1.52], [1.5066, 3.7968, 1.66], [2.6058, 3.2646, 1.84], [3.5317, 2.4221, 2.03], [4.3799, 1.3007, 2.22], [5.0220, 0.14, 2.40]];
const interpR = (t, x, k) => { let i = 1; while (i < t.length - 1 && x > t[i][0]) i++; const a = t[i - 1], b = t[i], u = mate((x - a[0]) / (b[0] - a[0]), 0, 1); return a[k] + (b[k] - a[k]) * u; };
const V3 = THREE.Vector3;
function obenques(d, m, poner1) {
  const semi = z => (0.25 - 0.10 * z / m.h) * m.rm / 0.25;
  const regala = (x, lado) => {
    let y = 4.15, z = d.borda;
    if (x < d.xP) { y = interpR(REG_POPA, x - d.xP, 1); z = interpR(REG_POPA, x - d.xP, 2); }
    else if (x > d.xF) { y = interpR(REG_PROA, x - d.xF, 1); z = interpR(REG_PROA, x - d.xF, 2); }
    return new V3(x, d.deckY + z, lado * y * d.B / 8);
  };
  const base = (ex, arriba, fuera, o, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().makeBasis(ex.clone().multiplyScalar(sx), arriba.clone().multiplyScalar(sy), fuera.clone().multiplyScalar(-sz)).setPosition(o);
  const mezcla = (a, b, t) => a.clone().lerp(b, t);
  function escala(A, B, Q0, Q1, n, fuera, conVigota) {
    const R = [], paso = 0.42;
    for (let i = 0; i < n; i++) {
      const P = mezcla(A, B, i / (n - 1)), Q = mezcla(Q0, Q1, i / (n - 1)), ar = Q.clone().sub(P).normalize();
      const fu = fuera.clone().addScaledVector(ar, -fuera.dot(ar)).normalize(), ex = ar.clone().cross(fu).negate();
      if (conVigota) poner1('obenques_vigota', base(ex, ar, fu, P));
      const c = P.clone().addScaledVector(ar, conVigota ? 0.50 : 0);
      R.push([c, Q]); poner1('obenques_cabo', base(ex, ar, fu, c, 1, Q.distanceTo(c), 1));
    }
    const [a0, a1] = R[0], [b0, b1] = R[n - 1], lar = mezcla(a0, b0, 0.5).distanceTo(mezcla(a1, b1, 0.5));
    for (let k = 0; (k + 0.9) * paso < lar; k++) {
      const t = (k + 0.9) * paso / lar, a = mezcla(a0, a1, t), b = mezcla(b0, b1, t), an = a.distanceTo(b);
      if (an < 0.30) break;
      const ex = a.clone().sub(b).normalize(), ar = a1.clone().sub(a0).normalize(); ar.addScaledVector(ex, -ex.dot(ar)).normalize();
      poner1('obenques_peldano', base(ex, ar, ar.clone().cross(ex), mezcla(a, b, 0.5), an + 0.16));
    }
  }
  const {x, zt} = m, ancho = mate(0.17 * zt, 0.95, 2.0), x0 = x + (x < d.xP - 1.8 ? 0.30 : 0.04);
  let x1 = Math.max(x0 - ancho, d.xP - 3.02);
  if (x > d.xF + 1.2) x1 = Math.max(x1, d.xF + 0.66); else if (x > d.xP + 0.8) x1 = Math.max(x1, d.xP + 0.30);
  const vuelo = Math.max(1, d.B / 8) * (x < d.xP - 0.8 ? 1.9 : x > d.xF + 1.2 ? 1.25 : 1), s = semi(zt) - 0.02;
  for (const lado of [-1, 1]) {
    const A = regala(x0, lado), B = regala(x1, lado), t = A.clone().sub(B).normalize();
    const f = new V3(-t.z, 0, t.x).normalize(); if (f.z * lado < 0) f.negate();
    const ar = t.clone().cross(f).normalize(); if (ar.y < 0) ar.negate();
    const ex = lado < 0 ? t : t.clone().negate();
    const baja = new V3(0, -0.05, 0);
    poner1('obenques_mesa', base(ex, ar, f, mezcla(A, B, 0.5).add(baja), A.distanceTo(B) + 0.30, 1, vuelo));
    const pie = P => P.clone().add(baja).addScaledVector(f, 0.22 * vuelo), top = dx => new V3(x + dx, d.deckY + zt, lado * s);
    escala(pie(A), pie(B), top(0.04), top(-0.12), 4, f, true);
    const z2 = 0.885 * m.h;
    if (m.zc && z2 - m.zc - 1 >= 1.1)
      escala(new V3(x + 0.24, d.deckY + m.zc + 0.99, lado * 0.90), new V3(x - 0.40, d.deckY + m.zc + 0.99, lado * 0.90),
        new V3(x + 0.05, d.deckY + z2, lado * (semi(z2) - 0.02)), new V3(x - 0.05, d.deckY + z2, lado * (semi(z2) - 0.02)), 3, new V3(0, 0, lado), false);
  }
}

/* piezas que necesita el barco (para pedirlas todas de una vez) */
export function piezasDe(e) {
  if (esGigante(e)) return piezasG(e);
  const l = ['casco/alcazar_popa', 'casco/castillo_proa', 'casco/casco_popa_base', 'casco/casco_proa_base', 'casco/casco_medio_base', 'casco/casco_medio_borda',
    'aparejo/mastil', 'aparejo/verga', 'aparejo/vela_cuadra', 'aparejo/cofa', 'aparejo/asta_bandera', 'aparejo/bauspres', 'aparejo/vela_foque', 'aparejo/timon_pala', 'aparejo/obenques'];
  if (e.cubiertas > 0) l.push('casco/casco_popa_piso', 'casco/casco_proa_piso', 'casco/casco_medio_piso');
  if (e.mascaron && e.mascaron.tipo !== 'ninguno') l.push('mascarones/mascaron_' + e.mascaron.tipo);
  for (const el of Object.values(e.elementos || {})) l.push('cubierta/' + el.t);
  return l;
}

export function construir(est, opc = {}) {
  const e = normalizar(est);
  if (esGigante(e)) return construirG(e, opc, anadirElementos);
  const d = medidas(e), pal = paleta(e.colores), S = new Sopa(), V = new Sopa(), grupo = new THREE.Group(), banderas = [];
  const dk = d.deckY, sy = d.sy;

  /* ---- casco modular: base (quilla), pisos apilados y borda; popa y proa fijas, el tramo central se estira ---- */
  for (let k = -1; k <= e.cubiertas; k++) {
    const capa = k < 0 ? 'base' : k < e.cubiertas ? 'piso' : 'borda';
    const y = k < 0 ? d.keelY : d.keelY + d.hb + 1.7 * k, sz = capa === 'base' ? d.fb : capa === 'borda' ? d.fo : 1;
    for (let i = 0; i < d.n; i++) poner(S, V, 'casco/casco_medio_' + capa, matriz(d.xP + d.fx * (2 * i + 1), y, 0, 0, d.fx, sz, sy), pal);
    poner(S, V, capa === 'borda' ? 'casco/alcazar_popa' : 'casco/casco_popa_' + capa, matriz(d.xP, y, 0, 0, 1, capa === 'borda' ? 1 : sz, sy), pal);
    poner(S, V, capa === 'borda' ? 'casco/castillo_proa' : 'casco/casco_proa_' + capa, matriz(d.xF, y, 0, 0, 1, capa === 'borda' ? 1 : sz, sy), pal);
  }
  /* ---- cubierta principal: las piezas del casco no traen suelo, así que se entabla aquí (tablones a lo largo, dos tonos); alcázar y castillo traen el suyo ---- */
  {
    const x0 = d.xP - 0.55, x1 = d.xF + 0.55, w = 3.80 * sy, T = 10, claro = color(e.colores.madera, 0.06), oscuro = color(e.colores.madera, -0.12);
    for (let j = 0; j < T; j++) {
      const za = -w + 2 * w * j / T, zb = -w + 2 * w * (j + 1) / T;
      S.quad([x0, dk - 0.02, za], [x1, dk - 0.02, za], [x1, dk - 0.02, zb], [x0, dk - 0.02, zb], j % 2 ? claro : oscuro);
    }
  }
  /* ---- timón: cuelga del canto alto de la base y se inclina como el codaste ---- */
  {
    const th = Math.atan(1.36 / (3.2 * d.fb));
    poner(S, V, 'aparejo/timon_pala', new THREE.Matrix4().makeTranslation(d.xP - 3.40, d.keelY + d.hb, 0).multiply(new THREE.Matrix4().makeRotationZ(th)).multiply(new THREE.Matrix4().makeScale(1, d.fb, 1)), pal);
  }

  /* ---- mástiles, vergas, velas, cofa, obenques y bandera ---- */
  const mastiles = mastilesDe(e, d), principal = mastiles.reduce((a, b) => b.h > a.h ? b : a);
  for (const m of mastiles) {
    const h = m.h, k = m.rm / RM0, top = dk + h, semi = z => (RM0 + (RM1 - RM0) * z / h) * k;
    poner(S, V, 'aparejo/mastil', matriz(m.x, dk, 0, 0, k, h / 10, k), pal);
    const doble = h > 9, zc = (doble ? 0.655 : 0.80) * h, alto = m.x < d.xP ? 3.15 : m.x > d.xF ? 3.05 : 0, esPrin = m === principal;
    const filas = doble ? [[Math.max(0.30, alto / h), 0.635, 1.0], [esPrin ? Math.max(0.715, (zc + 0.92) / h) : 0.715, 0.925, 0.78]] : [[Math.max(0.38, alto / h), 0.78, 0.95]];
    const delante = m.i ? mastiles[m.i - 1] : null, sep = delante ? delante.x - m.x : 99;
    for (const [a, b, w] of filas) {
      const y = b * h, an = d.B * w * (0.88 + 0.12 * m.esc), xv = m.x + semi(y) + RV0 - 0.03;
      poner(S, V, 'aparejo/verga', matriz(xv, dk + y, 0, 0, 1, 1, (an + 0.7) / 6), pal);
      poner(S, V, 'aparejo/vela_cuadra', matriz(xv, dk + y, 0, 0, Math.min(1, Math.max(0.55, (sep - 1.45) / 1.27)), (b - a) * h / 4, an / 6), pal);
    }
    if (esPrin) poner(S, V, 'aparejo/cofa', matriz(m.x, dk + zc, 0), pal);
    obenques(d, {x: m.x, h, rm: m.rm, zt: esPrin ? zc - 0.06 : 0.885 * h, zc: esPrin ? zc : 0}, (nodo, mat) => poner(S, V, 'aparejo/obenques', mat, pal, nodo));
    const hF = esPrin ? 1.5 + 0.06 * d.L : 0.9 + 0.04 * d.L, hf = hF * 1.1;
    poner(S, V, 'aparejo/asta_bandera', matriz(m.x, top - 0.02, 0, 0, 1.3, hf / 1.6, 1.3), pal);
    const b = crearBandera(e.bandera, hF);
    b.malla.position.set(m.x, top + 0.2 + hF / 2, 0);
    grupo.add(b.malla); banderas.push(b);
  }
  /* ---- bauprés y foque (sus tres esquinas se llevan a tres puntos con una matriz) ---- */
  const bau = new V3(d.xF + 3.05, dk + 2.06, 0);
  poner(S, V, 'aparejo/bauspres', matriz(bau.x, bau.y, 0), pal);
  {
    const pu = [bau.x + Math.cos(INC) * 6.40, bau.y + Math.sin(INC) * 6.40], pr = mastiles.reduce((a, b) => b.x > a.x ? b : a);
    const to = [pr.x + RM1 * pr.rm / RM0, dk + 0.99 * pr.h], vx = to[0] - pu[0], vy = to[1] - pu[1], ls = Math.hypot(vx, vy);
    const am = [pu[0] + vx * 0.09, pu[1] + vy * 0.09], dr = [pu[0] + vx * 0.65, pu[1] + vy * 0.65];
    const pie = 0.40 * ls, c10 = Math.cos(10 * Math.PI / 180), s10 = Math.sin(10 * Math.PI / 180), es = [am[0] - c10 * pie, am[1] - s10 * pie];
    const [qa, qb, qc, qd] = [-1.5, -3.0, 3.5, 0.3], det = qa * qd - qb * qc;           // driza y escota del modelo (x, altura)
    const Da = dr[0] - am[0], Db = es[0] - am[0], Dc = dr[1] - am[1], Dd = es[1] - am[1];
    const a00 = (Da * qd - Db * qc) / det, a01 = (-Da * qb + Db * qa) / det, a10 = (Dc * qd - Dd * qc) / det, a11 = (-Dc * qb + Dd * qa) / det;
    const sz = 0.56 * ls / Math.hypot(1.5, 3.5);
    poner(S, V, 'aparejo/vela_foque', new THREE.Matrix4().makeBasis(new V3(a00, a10, 0), new V3(a01, a11, 0), new V3(0, 0, sz)).setPosition(am[0], am[1], 0), pal);
  }

  /* ---- elementos de la cubierta superior ---- */
  const infoEl = anadirElementos(S, pal, e, d, opc);

  /* ---- mascarón: en su ancla del castillo (los modelos ya traen su pose; solo se escalan con la eslora) ---- */
  if (e.mascaron.tipo !== 'ninguno') {
    const nombre = 'mascarones/mascaron_' + e.mascaron.tipo, ancla = anclaDe('casco/castillo_proa', 'ANCLA_MASCARON') || new V3(5.14, -0.42, 0);
    const esc = Math.min(1.1, (0.7 + 0.04 * d.L) / 1.5), pm = paleta(e.colores, e.mascaron.color ? {mascaron: e.mascaron.color} : {});
    poner(S, V, nombre, matriz(d.xF + ancla.x, dk + ancla.y, 0, 0, esc, esc, esc), pm);
  }

  const mat = {vertexColors: true, flatShading: true, side: THREE.DoubleSide};
  const casco = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial(mat));
  casco.castShadow = true; casco.receiveShadow = true;
  const vmesh = new THREE.Mesh(V.geometria(), new THREE.MeshLambertMaterial(mat));
  vmesh.castShadow = true; vmesh.receiveShadow = true; vmesh.name = 'velas';
  grupo.add(casco, vmesh);
  grupo.userData = {banderas, medidas: d, elementos: infoEl, velas: vmesh, triangulos: (S.p.length + V.p.length) / 9, altura: Math.max(...mastiles.map(m => m.h)) + dk + 2.5 + 0.06 * d.L};
  return grupo;
}

export function liberar(grupo) {
  grupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
