/* Constructor del barco: a partir de los datos (eslora, manga, cubiertas, mástiles, colores, bandera, mascarón)
   devuelve un grupo de three.js. Unidad = una casilla de la cuadrícula. Proa hacia +X, agua en y = 0. */
import * as THREE from 'three';
import {Sopa, color, prisma, caja, G} from './sopa.js';
import {mascaron, ORIGINAL, AJUSTE} from './mascarones.js';
import {anadirElementos, TIPOS_CUBIERTA} from './cubierta.js';
import {crearBandera} from './banderas.js';
import {hayModelo, instancia, peanaDe, altoDe, propioDe, cargar as cargarModelo} from './modelos.js';

export const LIMITES = {eslora: [12, 30], manga: [5, 13], cubiertas: [0, 4], mastiles: [1, 4]};
export const COLORES = [['casco', 'Casco'], ['franjas', 'Franjas y detalles'], ['madera', 'Madera de cubierta'],
  ['velas', 'Velas'], ['barandillas', 'Barandillas'], ['adornos', 'Adornos']];
export const POR_DEFECTO = () => ({
  nombre: '', eslora: 20, manga: 8, cubiertas: 2, mastiles: 3,
  colores: {casco: '#6b3f22', franjas: '#d9a441', madera: '#c69a62', velas: '#efe3c2', barandillas: '#4a2c17', adornos: '#d9a441'},
  bandera: {icono: 'pirate-skull', color: '#f3e6c8', fondo: '#1b1b22', forma: 'rect'},
  mascaron: {tipo: 'sirena', color: ''}, elementos: {}, salas: {}
});
export const CLAVES = ['nombre', 'eslora', 'manga', 'cubiertas', 'mastiles', 'colores', 'bandera', 'mascaron', 'elementos', 'salas'];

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
  e.mascaron = {tipo: typeof m.tipo === 'string' ? m.tipo : e.mascaron.tipo, color: (hex(m.color) || '').toLowerCase() === '#d9a441' ? '' : (hex(m.color) || '')};   // el dorado era el valor por defecto antiguo: no cuenta como elegido
  e.elementos = elementosValidos(d.elementos);
  e.salas = salasValidas(d.salas);
  return e;
}
const TIPOS_EL = () => TIPOS_CUBIERTA;
function elementosValidos(m) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  for (const [id, v] of Object.entries(m).slice(0, 200)) {
    if (!/^[A-Za-z0-9]{1,16}$/.test(id) || !v || !TIPOS_EL().includes(v.t) || !['p', 'a', 'c'].includes(v.z)) continue;
    const i = Math.round(+v.i), j = Math.round(+v.j), g = ((Math.round(+v.g) % 4) + 4) % 4;
    if (Number.isFinite(i) && Number.isFinite(j)) out[id] = {t: v.t, z: v.z, i, j, g};
  }
  return out;
}

/* habitaciones: solo se comprueba la forma de los datos; que quepan en el casco se comprueba al dibujarlas */
const HEX = v => hex(v);
function salasValidas(m) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  const n = (v, a, b, def) => Number.isFinite(+v) ? Math.round(mate(+v, a, b)) : def;
  for (const [id, s] of Object.entries(m).slice(0, 80)) {
    if (!/^[A-Za-z0-9]{1,16}$/.test(id) || !s || typeof s !== 'object') continue;
    const w = n(s.w, 1, 12, 3), h = n(s.h, 1, 12, 3);
    out[id] = {t: String(s.t || 'vacia').slice(0, 30), n: String(s.n || '').slice(0, 40), c: n(s.c, 0, 4, 1), i: n(s.i, -60, 60, 0), j: n(s.j, -30, 30, 0), w, h,
      cp: HEX(s.cp) || '#8a6a48', cs: HEX(s.cs) || '#b08a5a', cd: HEX(s.cd) || '#a33b3b',
      m: (Array.isArray(s.m) ? s.m : []).slice(0, 120).filter(o => o && typeof o.t === 'string').map(o => ({t: o.t.slice(0, 30), i: n(o.i, 0, 12, 0), j: n(o.j, 0, 12, 0), g: ((n(o.g, -8, 8, 0) % 4) + 4) % 4})),
      p: (Array.isArray(s.p) ? s.p : []).slice(0, 40).filter(x => typeof x === 'string').map(x => x.slice(0, 80))};
  }
  return out;
}

/* medidas derivadas, también las usan la cámara y las fases siguientes */
export function medidas(e) {
  /* cada cubierta interior mide 1,7 m de suelo a suelo (0,6 sobre el agua y 1,1 bajo ella); bajo la más baja queda la bodega, de 1,8 + 0,07·eslora. Alturas en proporción a la eslora: los barcos cortos no son cajas altas. k = cuán ancho es el barco para su largo (0 esbelto, 1 muy ancho) */
  const L = e.eslora, B = e.manga, deckY = 1.0 + 0.04 * L + 0.6 * e.cubiertas, keelY = -(0.8 + 0.03 * L + 1.1 * e.cubiertas);
  return {L, B, k: mate((B / L - 0.3) / 0.4, 0, 1), borda: 0.7 + 0.02 * L, H: deckY - keelY, keelY, deckY, mastil: 4 + 0.36 * L + 0.2 * B,
    hp: 1.7 + 0.02 * L, hf: 1.3 + 0.015 * L,           // alturas del alcázar de popa y del castillo de proa sobre la cubierta principal
    ...zonasDe(L)};
}
/* alcázar (4 m) y castillo (6 m) de largo fijo; el tramo central de la cubierta principal es el que crece con la eslora */
function zonasDe(L) {
  const lP = 4, lF = 6, nW = Math.max(2, Math.round((L - 10) / 1.5));
  return {lP, lF, nW, iP: 6, iF: 6 + nW, N: 6 + nW + 8, xP: -L / 2 + lP, xF: L / 2 - lF};
}
/* semianchura interior del casco en ship-local (x a lo largo, y altura): 0 si ahí no hay casco */
export function corteCasco(e, x, y) {
  const d = medidas(e);
  let t = x / d.L + 0.5, r = null;
  for (let k = 0; k < 3; k++) {
    if (t <= 0.01 || t >= 0.99) return 0;
    r = anillo(t, d); t = (x - r.vuelo(y)) / d.L + 0.5;
  }
  if (t <= 0.01 || t >= 0.99) return 0;
  r = anillo(t, d);
  if (y < r.yy[0] + 0.1 || y > r.R) return 0;
  return r.w * r.zAt(y);
}
export function semiancho(e, x) { const d = medidas(normalizar(e)); return d.B / 2 * perfil((x + d.L / 2) / d.L, d.k); }

/* planta del casco: cuanto más ancho es el barco para su largo (k), antes empieza a cerrarse la proa y más afilada sale */
function perfil(t, k = 0) {
  const t0 = 0.5 - 0.12 * k;
  if (t < 0.14) return 0.74 + 0.26 * suave(t / 0.14);
  if (t < t0) return 1;
  return Math.max(0.03, 1 - Math.pow((t - t0) / (1 - t0), 1.7 - 0.4 * k) * 0.97);
}
/* sección t (0 = popa, 1 = proa) */
export function anillo(t, d) {
  const w = d.B / 2 * perfil(t, d.k), x = (t - 0.5) * d.L, dk = d.deckY, tP = d.lP / d.L, tF = 1 - d.lF / d.L;
  const alza = d.hp * (1 - suave((t - tP) / 0.07)) + d.hf * suave((t - tF + 0.07) / 0.07) + 1.0 * suave((t - 0.86) / 0.14) + 0.3 * suave((0.1 - t) / 0.1);
  const R = dk + d.borda + alza;
  const keel = d.keelY + d.H * 0.55 * Math.pow(Math.max(0, (t - 0.5) / 0.5), 1.7) + 0.1 * d.H * suave((0.2 - t) / 0.2);
  const vuelo = y => {
    const f = Math.pow(mate((y - d.keelY) / d.H, 0, 1.7), 1.5);
    return d.L * (0.085 + 0.035 * d.k) * suave((t - 0.55) / 0.45) * f - d.L * 0.035 * suave((0.15 - t) / 0.15) * f;
  };
  const yy = [keel, keel + (dk - keel) * 0.2, keel + (dk - keel) * 0.55, R - 1.65, R - 1.1, R];
  const zz = [0, 0.5, 0.92, 1, 1.04, 1.04];
  const zAt = y => {                      // ancho del casco (como fracción de w) a una altura
    for (let i = 1; i < yy.length; i++) if (y <= yy[i]) return zz[i - 1] + (zz[i] - zz[i - 1]) * (y - yy[i - 1]) / (yy[i] - yy[i - 1]);
    return zz[5];
  };
  return {t, w, R, x, yy, zz, vuelo, zAt, pts: yy.map((y, i) => ({x: x + vuelo(y), y, z: w * zz[i]}))};
}

/* posición y altura de los mástiles (de proa a popa); los usa también la cubierta para saber qué casillas ocupan */
export function mastilesDe(e, d) {
  const TM = [[0.52], [0.66, 0.38], [0.7, 0.52, 0.34], [0.72, 0.58, 0.45, 0.32]][e.mastiles - 1];
  const ESC = e.mastiles === 1 ? [1] : e.mastiles === 2 ? [0.92, 1] : e.mastiles === 3 ? [0.9, 1, 0.78] : [0.86, 1, 0.94, 0.76];
  return TM.map((t, i) => ({x: (t - 0.5) * d.L, h: d.mastil * ESC[i], i, esc: ESC[i]}));
}

export function construir(est, opc = {}) {
  const e = normalizar(est), d = medidas(e), C = Object.fromEntries(Object.entries(e.colores).map(([k, v]) => [k, color(v)]));
  const S = new Sopa(), V = new Sopa(), grupo = new THREE.Group(), banderas = [];
  const N = d.N, dk = d.deckY;
  const tOf = i => {
    const x = i <= d.iP ? -d.L / 2 + i * d.lP / d.iP : i <= d.iF ? d.xP + (i - d.iP) * (d.xF - d.xP) / (d.iF - d.iP) : d.xF + (i - d.iF) * d.lF / (N - d.iF);
    return x / d.L + 0.5;
  };
  const anillos = Array.from({length: N + 1}, (_, i) => anillo(tOf(i), d));
  const madera = color(e.colores.madera), claro = color(e.colores.madera, 0.06), oscuro = color(e.colores.madera, -0.12), escalon = color(e.colores.madera, -0.22);
  const CRISTAL = color('#1b2a38'), PUERTA = color('#2a1a10');

  /* ---- casco ---- */
  const COL_SEG = [C.casco, C.casco, C.casco, C.franjas, C.casco];
  const lado = (r, s) => r.pts.map(p => [p.x, p.y, p.z * s]);
  const perimetro = r => {
    const iz = lado(r, -1), de = lado(r, 1);
    return {pts: iz.slice(1).reverse().concat([iz[0]], de.slice(1)), seg: COL_SEG.slice().reverse().concat(COL_SEG)};
  };
  for (let i = 0; i < N; i++) {
    const A = perimetro(anillos[i]), B = perimetro(anillos[i + 1]);
    for (let k = 0; k < A.pts.length - 1; k++) S.quad(A.pts[k], A.pts[k + 1], B.pts[k + 1], B.pts[k], A.seg[k]);
  }
  /* quilla */
  for (let i = 0; i < N; i++) {
    const a = anillos[i], b = anillos[i + 1];
    prisma(S, [a.x + a.vuelo(a.yy[0]), a.yy[0] - 0.05, 0], [b.x + b.vuelo(b.yy[0]), b.yy[0] - 0.05, 0], 0.17, 0.17, 4, C.barandillas, false);
  }
  /* espejo de popa */
  const a0 = anillos[0], popa = perimetro(a0), medio = [a0.x, (a0.yy[0] + a0.yy[5]) / 2, 0];
  for (let k = 0; k < popa.pts.length - 1; k++) S.tri(medio, popa.pts[k + 1], popa.pts[k], popa.seg[k]);
  const xt = y => a0.x + a0.vuelo(y) - 0.04;                 // x del espejo a una altura
  /* ventanas del camarote del capitán: una hilera bajo el alcázar */
  {
    const y0 = dk + 0.45, y1 = dk + d.hp - 0.2, paso = a0.w * 0.4, ancho = Math.min(0.55, paso * 0.34);
    for (let j = -2; j <= 2; j++) {
      const zc = j * paso;
      S.quad([xt(y0) - 0.02, y0 - 0.1, zc - ancho - 0.1], [xt(y0) - 0.02, y0 - 0.1, zc + ancho + 0.1], [xt(y1) - 0.02, y1 + 0.1, zc + ancho + 0.1], [xt(y1) - 0.02, y1 + 0.1, zc - ancho - 0.1], C.adornos);
      S.quad([xt(y0) - 0.05, y0, zc - ancho], [xt(y0) - 0.05, y0, zc + ancho], [xt(y1) - 0.05, y1, zc + ancho], [xt(y1) - 0.05, y1, zc - ancho], CRISTAL);
    }
    caja(S, [xt(dk) - 0.35, dk - 0.1, 0], [0.7, 0.16, a0.w * 1.7], C.barandillas);                 // balcón de popa
    caja(S, [xt(dk) - 0.68, dk + 0.3, 0], [0.06, 0.6, a0.w * 1.7], C.barandillas);
  }
  /* timón */
  caja(S, [xt(dk) - 0.25, a0.yy[0] + (dk - a0.yy[0]) * 0.28, 0], [0.22, (dk - a0.yy[0]) * 0.62, 0.2], C.barandillas);

  /* ---- cañoneras ---- */
  {
    const filas = [dk - 1.25].concat(e.cubiertas >= 2 ? [dk - 2.9] : []).filter(y => y > 0.9);
    const x0 = (anillos[d.iP].x) + 1.2, x1 = anillos[d.iF].x - 1.2, n = Math.max(2, Math.floor((x1 - x0) / 2.3));
    for (const y of filas) for (let k = 0; k < n; k++) {
      const x = x0 + (x1 - x0) * (k + 0.5) / n, t = x / d.L + 0.5, r = anillo(t, d);
      for (const s of [-1, 1]) {
        const ya = y - 0.3, yb = y + 0.3, za = r.w * r.zAt(ya) + 0.03, zb = r.w * r.zAt(yb) + 0.03;
        S.quad([x - 0.38, ya, s * za], [x + 0.38, ya, s * za], [x + 0.38, yb, s * zb], [x - 0.38, yb, s * zb], PUERTA);
      }
    }
  }

  /* ---- borda: cara interior y remate ---- */
  for (let i = 0; i < N; i++) {
    const r0 = anillos[i], r1 = anillos[i + 1];
    for (const s of [-1, 1]) {
      const f = (r, y, kz) => [r.x + r.vuelo(y), y, r.w * kz * s];
      S.quad(f(r0, dk, 0.95), f(r1, dk, 0.95), f(r1, r1.R, 0.95), f(r0, r0.R, 0.95), C.barandillas);
      S.quad(f(r0, r0.R, 0.95), f(r1, r1.R, 0.95), f(r1, r1.R, 1.04), f(r0, r0.R, 1.04), C.barandillas);
    }
  }
  /* ---- cubierta principal y cubiertas elevadas: tablones a lo largo, dos tonos ---- */
  const T = 10;
  const entablar = (i0, i1, y, c1, c2) => {
    for (let i = i0; i < i1; i++) {
      const r0 = anillos[i], r1 = anillos[i + 1];
      for (let j = 0; j < T; j++) {
        const a = -0.95 + 1.9 * j / T, b = -0.95 + 1.9 * (j + 1) / T, x0 = r0.x + r0.vuelo(y), x1 = r1.x + r1.vuelo(y);
        S.quad([x0, y, r0.w * a], [x1, y, r1.w * a], [x1, y, r1.w * b], [x0, y, r0.w * b], j % 2 ? c1 : c2);
      }
    }
  };
  entablar(0, N, dk, claro, oscuro);
  entablar(0, d.iP, dk + d.hp, claro, oscuro);                  // alcázar de popa
  entablar(d.iF, N, dk + d.hf, claro, oscuro);                  // castillo de proa
  /* frentes de las cubiertas elevadas, con puerta, barandilla y escalera central */
  const elevada = (i, alto, sentido) => {
    const r = anillos[i], x = r.x, w = r.w * 0.95;
    S.quad([x, dk, -w], [x, dk, w], [x, dk + alto, w], [x, dk + alto, -w], C.barandillas);
    S.quad([x - 0.02 * sentido, dk, -0.5], [x - 0.02 * sentido, dk, 0.5], [x - 0.02 * sentido, dk + Math.min(1.5, alto - 0.2), 0.5], [x - 0.02 * sentido, dk + Math.min(1.5, alto - 0.2), -0.5], PUERTA);
    const n = 4, sd = 0.55, ancho = 1.7;
    for (let k = 0; k < n; k++) {                                // escalera hacia la cubierta principal
      const h = alto * (n - k) / n;
      caja(S, [x + sentido * sd * (k + 0.5), dk + h / 2, 0], [sd, h, ancho], k % 2 ? escalon : madera);
    }
    const xr = x - sentido * 0.05, ya = dk + alto;                // barandilla del borde, con hueco para la escalera
    for (const s of [-1, 1]) {
      const z0 = s * 1.05, z1 = s * w, pasos = Math.max(2, Math.round(Math.abs(z1 - z0) / 0.9));
      for (let p = 0; p <= pasos; p++) { const z = z0 + (z1 - z0) * p / pasos; prisma(S, [xr, ya, z], [xr, ya + 0.75, z], 0.05, 0.05, 4, C.barandillas, false); }
      prisma(S, [xr, ya + 0.75, z0], [xr, ya + 0.75, z1], 0.06, 0.06, 4, C.barandillas);
    }
  };
  elevada(d.iP, d.hp, 1);
  elevada(d.iF, d.hf, -1);

  /* ---- farolas de popa sobre el alcázar ---- */
  for (const s of [-1, 1]) {
    const x = a0.x + 0.6, z = a0.w * 0.85 * s, y0 = a0.R + 0.0;
    prisma(S, [x, y0, z], [x, y0 + 1.1, z], 0.07, 0.07, 4, C.barandillas);
    caja(S, [x, y0 + 1.35, z], [0.34, 0.36, 0.34], C.adornos);
    S.forma(G.cono(4), [x, y0 + 1.68, z], [0.26, 0.24, 0.26], [0, Math.PI / 4, 0], C.barandillas);
  }
  /* friso dorado en la proa */
  const proa = anillos[N], tp = proa.pts[5], dkF = dk + d.hf;
  prisma(S, [tp.x - d.L * 0.1, dkF + 0.5, 0], [tp.x + 0.05, proa.R - 0.5, 0], 0.15, 0.1, 5, C.adornos);

  /* ---- bauprés ---- */
  const raiz = [tp.x - d.L * 0.2, dkF + 0.6, 0], punta = [tp.x + d.B * 0.3 + d.L * 0.06, proa.R + 0.6 + d.L * 0.015, 0];
  prisma(S, raiz, punta, 0.22, 0.09, 6, C.barandillas);

  /* ---- mástiles repartidos por toda la eslora útil (entre alcázar y castillo) ---- */
  const mastiles = mastilesDe(e, d), ESC = mastiles.map(m => m.esc);
  const velas = color(e.colores.velas);
  const rm = 0.14 + 0.012 * d.L;
  const principal = mastiles.reduce((a, b) => b.h > a.h ? b : a);
  for (const m of mastiles) {
    const top = dk + m.h;
    prisma(S, [m.x, dk - 0.3, 0], [m.x, top, 0], rm, rm * 0.55, 6, C.barandillas);
    const tiers = m.h > 9 ? [[0.3, 0.34, 1.0], [0.66, 0.26, 0.78]] : [[0.38, 0.4, 0.95]];
    tiers.forEach(([fy, fh, fw], ti) => {
      const y = dk + m.h * (fy + fh), semi = d.B * 0.5 * fw * (0.88 + 0.12 * ESC[m.i]);
      prisma(S, [m.x + 0.02, y, -semi - 0.3], [m.x + 0.02, y, semi + 0.3], rm * 0.5, rm * 0.5, 5, C.barandillas);
      vela(V, m.x + 0.12, y - 0.1, y - m.h * fh, semi, 0.07 * semi * 2, velas, ti);
    });
    if (m === principal) {                                        // cofa (puesto de vigía) del palo mayor
      const y = dk + m.h * 0.655;
      prisma(S, [m.x, y, 0], [m.x, y + 0.7, 0], 0.55, 0.95, 8, C.barandillas);
      prisma(S, [m.x, y + 0.7, 0], [m.x, y + 0.78, 0], 0.98, 0.98, 8, C.adornos);
      prisma(S, [m.x, y - 0.05, 0], [m.x, y, 0], 0.7, 0.7, 8, C.barandillas);
    }
    const hF = m === principal ? 1.5 + 0.06 * d.L : 0.9 + 0.04 * d.L, b = crearBandera(e.bandera, hF);
    prisma(S, [m.x, top, 0], [m.x, top + hF * 1.1, 0], 0.05, 0.03, 4, C.barandillas);
    b.malla.position.set(m.x, top + 0.2 + hF / 2, 0);
    grupo.add(b.malla); banderas.push(b);
  }
  /* foque pequeño, atado entre el bauprés y el estay del palo de proa */
  {
    const pr = mastiles.reduce((a, b) => b.x > a.x ? b : a), cabeza = [pr.x + 0.1, dk + pr.h * 0.82, 0];
    const A = punta, lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    prisma(S, A, cabeza, 0.04, 0.04, 4, C.barandillas, false);   // estay
    const Bp = lerp(A, cabeza, 0.42), Cp = lerp(A, raiz, 0.45);
    const pm = [(A[0] + Bp[0] + Cp[0]) / 3 - 0.15, (A[1] + Bp[1] + Cp[1]) / 3, 0.22];
    V.tri(A, Bp, pm, color(e.colores.velas, 0.05)); V.tri(Bp, Cp, pm, color(e.colores.velas, 0)); V.tri(Cp, A, pm, color(e.colores.velas, -0.06));
    prisma(S, Cp, Bp, 0.03, 0.03, 4, C.barandillas, false);
  }

  /* ---- elementos de la cubierta superior ---- */
  const infoEl = anadirElementos(S, C, e, d, opc);

  /* ---- mascarón: apoyado en el tajamar, bajo el bauprés, inclinado hacia delante y siempre sobre el agua ---- */
  const esc = 0.7 + 0.04 * d.L;
  if (e.mascaron.tipo !== 'ninguno') {
    const y = Math.max(proa.R - 0.7 - altoDe(e.mascaron.tipo) * esc, 1.0 + 0.2 * esc);
    /* x del tajamar a esa altura (la proa es la última sección) */
    const xAt = yy => {
      for (let i = 1; i < proa.pts.length; i++) {
        const a = proa.pts[i - 1], b = proa.pts[i];
        if (yy <= b.y) return a.x + (b.x - a.x) * (yy - a.y) / (b.y - a.y);
      }
      return tp.x;
    };
    /* los modelos propios tienen la espalda recta: se apoyan en el tajamar a media altura de la pieza */
    const propio = propioDe(e.mascaron.tipo), h = altoDe(e.mascaron.tipo) * esc;
    const xs = propio ? xAt(y) : xAt(y + h * 0.5);
    /* modelos propios: se inclinan hasta seguir la pendiente del tajamar, para que queden siempre apoyados */
    const incl = propio ? mate(Math.atan2(xAt(y + h * 0.8) - xs, h * 0.8), 0, 0.6) : null;
    const modelo = hayModelo(e.mascaron.tipo) ? instancia(e.mascaron.tipo, e.mascaron.color, esc, [xs - 0.1 * esc, y, 0], incl, e.colores) : null;
    if (modelo) {
      grupo.add(modelo);
      const pe = peanaDe(e.mascaron.tipo);
      if (pe) {                                                  // peana sobre el tajamar, con su ménsula
        caja(S, [xs + pe * esc / 2 - 0.1 * esc, y - 0.1, 0], [pe * esc + 0.3 * esc, 0.2, 0.9 * esc], C.barandillas);
        prisma(S, [xs + pe * esc * 0.45, y - 0.2, 0], [xAt(y - 1.3 * esc) - 0.1, y - 1.3 * esc, 0], 0.13, 0.13, 4, C.barandillas);
      }
    } else {
      if (hayModelo(e.mascaron.tipo)) cargarModelo(e.mascaron.tipo);
      const aj = AJUSTE[e.mascaron.tipo] || {esc: 1, alto: 2, dx: 0, giro: -0.3}, ep = esc * aj.esc;
      const yp = Math.max(proa.R - 0.7 - aj.alto * ep, 1.0 + 0.2 * esc), xp = xAt(yp + aj.alto * ep * 0.4);
      mascaron(S, e.mascaron.tipo, e.mascaron.color || ORIGINAL[e.mascaron.tipo] || '#d9a441', [xp - 0.1 * esc + aj.dx * ep, yp, 0], ep, aj.giro);
    }
  }

  const mat = {vertexColors: true, flatShading: true, side: THREE.DoubleSide};
  const casco = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial(mat));
  casco.castShadow = true; casco.receiveShadow = true;
  const vmesh = new THREE.Mesh(V.geometria(), new THREE.MeshLambertMaterial(mat));
  vmesh.castShadow = true; vmesh.receiveShadow = true; vmesh.name = 'velas';
  grupo.add(casco, vmesh);
  grupo.userData = {banderas, medidas: d, elementos: infoEl, velas: vmesh, altura: Math.max(...mastiles.map(m => m.h)) + dk + 2.5 + 0.06 * d.L};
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
