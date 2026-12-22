/* Interior del barco: cubiertas interiores (1,7 m de suelo a suelo), casillas válidas dentro del casco,
   dibujo de habitaciones y muebles (hechos por código; los .glb del encargo los sustituirán con los mismos nombres). */
import * as THREE from 'three';
import {Sopa, color, prisma, caja, G} from './sopa.js';
import {medidas, normalizar, corteCasco} from './barco.js';
import {porMueble, casillasM, huellaM, giroPared, PLANOS} from './habitaciones.js';
import {dibujar as dibujarCub} from './cubierta.js';

export const PISO = 1.7;
export const MURO = 0.9;           // altura de las paredes en el corte (para ver dentro)

/* cubiertas interiores de arriba abajo; c = 0 es la bodega (la base del casco) */
export function cubiertasInt(e) {
  const d = medidas(e), r = [];
  for (let n = 1; n <= e.cubiertas; n++) r.push({c: n, nombre: 'Cubierta ' + n, y: d.deckY - PISO * n, techo: d.deckY - PISO * (n - 1)});
  const techo = d.deckY - PISO * e.cubiertas;       // la bodega es la base del casco: su suelo queda una cubierta (1,7 m) bajo el techo, donde ya hay anchura
  r.push({c: 0, nombre: 'Bodega', y: Math.max(techo - PISO, d.keelY + 0.4), techo});
  return r;
}
export function contextoInt(est) {
  const e = normalizar(est), d = medidas(e), decks = cubiertasInt(e), memo = new Map();
  const valida = (c, i, j) => {
    const k = c + '|' + i + '|' + j;
    if (memo.has(k)) return memo.get(k);
    const dk = decks.find(x => x.c === c);
    let ok = !!dk;
    if (ok) {
      const y = dk.y + 0.6;
      for (const dx of [-0.5, 0, 0.5]) if (corteCasco(e, i + dx, y) < Math.abs(j) + 0.5 + 0.2) { ok = false; break; }
    }
    memo.set(k, ok); return ok;
  };
  return {e, d, decks, valida};
}
export const celdasDe = s => { const r = []; for (let a = 0; a < s.w; a++) for (let b = 0; b < s.h; b++) r.push([s.i + a, s.j + b]); return r; };
/* todas las casillas válidas de una cubierta */
export function casillasCubierta(ctx, c) {
  const r = [], L = Math.ceil(ctx.d.L / 2) + 1, B = Math.ceil(ctx.d.B / 2) + 1;
  for (let i = -L; i <= L; i++) for (let j = -B; j <= B; j++) if (ctx.valida(c, i, j)) r.push([i, j]);
  return r;
}
/* ¿cabe la sala s (con id) en su cubierta? dentro del casco y sin pisar otra */
export function salaCabe(ctx, s, id) {
  if (!ctx.decks.some(x => x.c === s.c) || s.w < 1 || s.h < 1) return false;
  const cs = celdasDe(s);
  if (!cs.every(([i, j]) => ctx.valida(s.c, i, j))) return false;
  const mias = new Set(cs.map(([i, j]) => i + ',' + j));
  for (const [oid, o] of Object.entries(ctx.e.salas)) {
    if (oid === id || o.c !== s.c) continue;
    if (celdasDe(o).some(([i, j]) => mias.has(i + ',' + j))) return false;
  }
  return true;
}
/* primer sitio libre de la cubierta para una sala de w×h (de popa a proa) */
export function sitioLibre(ctx, c, w, h) {
  const L = Math.ceil(ctx.d.L / 2) + 1, B = Math.ceil(ctx.d.B / 2);
  const cand = [];
  for (let i = -L; i <= L; i++) for (let j = -B; j <= B; j++) cand.push([i, j]);
  cand.sort((a, b) => Math.abs(a[0]) * 0.6 + Math.abs(a[1]) * 1.5 - (Math.abs(b[0]) * 0.6 + Math.abs(b[1]) * 1.5));
  for (const [i, j] of cand) if (salaCabe(ctx, {c, i, j, w, h}, null)) return {i, j};
  return null;
}

/* ================== muebles ================== */
const HIERRO = color('#4a4d55'), BLANCO = color('#efe8d6'), ORO = color('#e0b43c'), FUEGO = color('#e8782a'), PIEDRA = color('#8b8a86'), AGUA = color('#4f95b5'),
  HENO = color('#d6b95a'), ROJO = color('#a33b3b'), CRISTAL = color('#8fc3d8'), NEGRO = color('#26272b');
const bx = (S, x, y, z, sx, sy, sz, col) => caja(S, [x, y + sy / 2, z], [sx, sy, sz], col);
const cil = (S, x, y, z, r, h, col, n = 8) => prisma(S, [x, y, z], [x, y + h, z], r, r, n, col);
function mesa(S, W, D, h, col, tapa) {
  bx(S, 0, h - 0.1, 0, W - 0.1, 0.1, D - 0.1, tapa || col);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(S, sx * (W / 2 - 0.15), 0, sz * (D / 2 - 0.15), 0.1, h - 0.1, 0.1, col);
}
function armarioG(S, W, D, h, K) {                         // frente hacia +X
  bx(S, -0.04, 0, 0, W - 0.1, h, D - 0.1, K.mad);
  const n = Math.max(2, Math.round(h / 0.4));
  for (let k = 0; k < n; k++) bx(S, W / 2 - 0.04, 0.1 + k * (h - 0.2) / n, 0, 0.05, (h - 0.2) / n - 0.06, D - 0.24, k % 2 ? K.det : K.mad2);
}
const BI = {
  cama_simple(S, K, W, D) {
    bx(S, 0, 0, 0, W, 0.3, D, K.mad); bx(S, 0.05, 0.3, 0, W - 0.1, 0.2, D - 0.12, K.det); bx(S, -W / 2 + 0.35, 0.5, 0, 0.45, 0.12, D - 0.3, BLANCO); bx(S, -W / 2 + 0.04, 0, 0, 0.08, 0.75, D, K.mad2);
  },
  litera(S, K, W, D) {
    for (const y of [0, 0.75]) { bx(S, 0, y + 0.2, 0, W, 0.12, D, K.mad); bx(S, 0.05, y + 0.32, 0, W - 0.1, 0.14, D - 0.14, K.det); bx(S, -W / 2 + 0.35, y + 0.46, 0, 0.4, 0.1, D - 0.3, BLANCO); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(S, sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05), 0.1, 1.5, 0.1, K.mad2);
  },
  hamaca(S, K, W, D) {
    for (const sx of [-1, 1]) prisma(S, [sx * (W / 2 - 0.1), 0, 0], [sx * (W / 2 - 0.1), 1.4, 0], 0.07, 0.07, 6, K.mad2);
    bx(S, 0, 0.55, 0, W - 0.5, 0.12, D - 0.35, K.det); bx(S, 0, 0.67, 0, W - 0.9, 0.12, D - 0.45, K.det);
  },
  cama_capitan(S, K, W, D) {
    bx(S, 0, 0, 0, W, 0.35, D, K.mad2); bx(S, 0.05, 0.35, 0, W - 0.1, 0.25, D - 0.12, K.det); bx(S, -W / 2 + 0.45, 0.6, 0, 0.5, 0.14, D - 0.5, BLANCO); bx(S, -W / 2 + 0.05, 0, 0, 0.1, 1.0, D, K.mad2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(S, sx * (W / 2 - 0.06), 0, sz * (D / 2 - 0.06), 0.12, 1.5, 0.12, K.mad2);
    bx(S, 0, 1.44, 0, W, 0.06, D, K.det);
  },
  mesa_comedor: (S, K, W, D) => mesa(S, W, D, 0.8, K.mad2, K.mad),
  mesa: (S, K, W, D) => mesa(S, W, D, 0.8, K.mad2, K.mad),
  mesa_redonda(S, K, W) { cil(S, 0, 0, 0, 0.12, 0.7, K.mad2); prisma(S, [0, 0.7, 0], [0, 0.8, 0], W / 2 - 0.1, W / 2 - 0.1, 10, K.mad); },
  silla(S, K) { bx(S, 0, 0, 0, 0.55, 0.5, 0.55, K.mad2); bx(S, -0.25, 0.5, 0, 0.08, 0.5, 0.55, K.mad); },
  banco: (S, K, W, D) => mesa(S, W, D * 0.6, 0.55, K.mad2, K.mad),
  taburete(S, K) { cil(S, 0, 0, 0, 0.26, 0.45, K.mad2, 6); prisma(S, [0, 0.45, 0], [0, 0.5, 0], 0.3, 0.3, 6, K.mad); },
  estanteria: (S, K, W, D) => armarioG(S, W, D, 1.5, K),
  libreria(S, K, W, D) { armarioG(S, W, D, 1.5, K); for (let k = 0; k < 4; k++) bx(S, W / 2 - 0.02, 0.2 + k * 0.33, 0, 0.04, 0.22, D - 0.3, K.det); },
  escritorio(S, K, W, D) { mesa(S, W, D, 0.8, K.mad2, K.mad); bx(S, -0.3, 0.8, 0, 0.4, 0.05, 0.3, BLANCO); bx(S, 0.4, 0.8, -0.2, 0.15, 0.2, 0.15, NEGRO); },
  armario: (S, K, W, D) => armarioG(S, W, D, 1.5, K),
  fogon_cocina(S, K, W, D) { bx(S, 0, 0, 0, W - 0.1, 0.8, D - 0.1, PIEDRA); bx(S, 0.3, 0.8, 0, 0.5, 0.1, D - 0.3, NEGRO); bx(S, W / 2 - 0.3, 0.2, 0, 0.3, 0.3, 0.3, FUEGO); bx(S, -W / 2 + 0.3, 0.8, 0, 0.5, 0.7, D - 0.2, PIEDRA); },
  caldero(S) { prisma(S, [0, 0.1, 0], [0, 0.6, 0], 0.3, 0.42, 8, NEGRO); prisma(S, [0, 0.6, 0], [0, 0.62, 0], 0.4, 0.4, 8, AGUA); },
  alacena: (S, K, W, D) => armarioG(S, W, D, 1.5, K),
  celda(S, K, W, D) {
    for (const [x, z, sx, sz] of [[0, -D / 2 + 0.03, W, 0.06], [0, D / 2 - 0.03, W, 0.06], [-W / 2 + 0.03, 0, 0.06, D]]) {
      bx(S, x, 1.42, z, sx, 0.08, sz, HIERRO); bx(S, x, 0, z, sx, 0.08, sz, HIERRO);
      const n = sx > sz ? Math.round(W / 0.28) : Math.round(D / 0.28);
      for (let k = 0; k < n; k++) { const t = -0.5 + (k + 0.5) / n; bx(S, sx > sz ? t * W : x, 0, sx > sz ? z : t * D, 0.05, 1.45, 0.05, HIERRO); }
    }
    bx(S, W / 2 - 0.03, 1.42, 0, 0.06, 0.08, D, HIERRO);
    for (let k = 0; k < 3; k++) bx(S, W / 2 - 0.03, 0, -D / 2 + 0.3 + k * 0.7, 0.05, 1.45, 0.05, HIERRO);
  },
  armero(S, K, W, D) { armarioG(S, W, D, 1.5, K); for (let k = 0; k < 3; k++) prisma(S, [W / 2 + 0.01, 0.5 + k * 0.3, -0.5 + k * 0.5], [W / 2 + 0.01, 1.3, -0.5 + k * 0.5], 0.04, 0.04, 4, HIERRO); },
  armario_armas: (S, K, W, D) => armarioG(S, W, D, 1.5, K),
  canon_interior(S, K) {
    bx(S, -0.1, 0.15, 0, 1.2, 0.2, 0.6, K.mad2);
    prisma(S, [-0.6, 0.5, 0], [0.9, 0.55, 0], 0.22, 0.17, 8, NEGRO);
    for (const sz of [-1, 1]) prisma(S, [0, 0.22, sz * 0.36], [0, 0.22, sz * 0.4], 0.22, 0.22, 8, K.mad);
  },
  pila_balas(S) { for (const [x, z, y] of [[-0.18, -0.18, 0], [0.18, -0.18, 0], [-0.18, 0.18, 0], [0.18, 0.18, 0], [0, 0, 0.3]]) S.forma(G.ico(), [x, y + 0.17, z], [0.17, 0.17, 0.17], [0, 0, 0], NEGRO); },
  barril_polvora(S, K) { prisma(S, [0, 0, 0], [0, 0.9, 0], 0.36, 0.36, 8, K.mad2); for (const y of [0.15, 0.7]) prisma(S, [0, y, 0], [0, y + 0.1, 0], 0.39, 0.39, 8, ROJO, false); },
  alfombra_2x2(S, K, W, D) { bx(S, 0, 0, 0, W - 0.1, 0.04, D - 0.1, K.det); bx(S, 0, 0.04, 0, W - 0.5, 0.02, D - 0.5, K.suelo); },
  alfombra_3x2(S, K, W, D) { bx(S, 0, 0, 0, W - 0.1, 0.04, D - 0.1, K.det); bx(S, 0, 0.04, 0, W - 0.5, 0.02, D - 0.5, K.suelo); },
  lampara_techo(S) { prisma(S, [0, 1.35, 0], [0, 1.6, 0], 0.02, 0.02, 4, HIERRO, false); bx(S, 0, 1.15, 0, 0.3, 0.2, 0.3, HIERRO); S.forma(G.ico(), [0, 1.25, 0], [0.12, 0.12, 0.12], [0, 0, 0], ORO); },
  farol_mesa(S) { bx(S, 0, 0, 0, 0.25, 0.08, 0.25, HIERRO); S.forma(G.ico(), [0, 0.22, 0], [0.11, 0.13, 0.11], [0, 0, 0], ORO); bx(S, 0, 0.36, 0, 0.2, 0.04, 0.2, HIERRO); },
  mesa_cartas(S, K, W, D) { mesa(S, W, D, 1.0, K.mad2, K.mad); bx(S, 0, 1.0, 0, W - 0.4, 0.02, D - 0.4, color('#ead9a8')); },
  yunque(S, K) { cil(S, 0, 0, 0, 0.3, 0.45, K.mad2, 6); bx(S, 0, 0.45, 0, 0.6, 0.2, 0.3, HIERRO); bx(S, 0.4, 0.5, 0, 0.3, 0.1, 0.16, HIERRO); },
  fragua(S, K, W, D) { bx(S, -0.2, 0, 0, W - 0.5, 0.8, D - 0.2, PIEDRA); bx(S, -0.2, 0.8, 0, W - 0.7, 0.1, D - 0.4, FUEGO); bx(S, -0.7, 0.9, 0, 0.5, 0.6, D - 0.5, PIEDRA); bx(S, 0.8, 0.2, 0, 0.3, 0.7, 0.6, K.mad2); },
  banco_trabajo(S, K, W, D) { mesa(S, W, D, 1.0, K.mad2, K.mad); for (let k = 0; k < 3; k++) bx(S, -0.5 + k * 0.5, 1.0, 0, 0.08, 0.05, 0.35, HIERRO); },
  camilla(S, K, W, D) { mesa(S, W, D, 0.7, K.mad2, K.mad); bx(S, 0, 0.7, 0, W - 0.2, 0.15, D - 0.2, K.det); },
  botiquin(S, K, W, D) { armarioG(S, W, D, 1.5, K); bx(S, W / 2 + 0.01, 0.8, 0, 0.03, 0.3, 0.1, ROJO); bx(S, W / 2 + 0.01, 0.8, 0, 0.03, 0.1, 0.3, ROJO); },
  pila_monedas(S) { for (const [x, z, r, h] of [[0, 0, 0.55, 0.5], [0.4, 0.3, 0.35, 0.4], [-0.4, -0.3, 0.38, 0.45], [0.2, -0.5, 0.3, 0.3]]) S.forma(G.cono(7), [x, h / 2, z], [r, h, r], [0, 0, 0], ORO); S.forma(G.ico(), [0.3, 0.4, 0.4], [0.1, 0.1, 0.1], [0, 0, 0], ROJO); },
  cofre_tesoro_abierto(S, K) { bx(S, 0, 0, 0, 0.8, 0.45, 0.6, K.mad2); bx(S, 0, 0.45, 0, 0.7, 0.1, 0.5, ORO); bx(S, -0.4, 0.5, 0, 0.06, 0.5, 0.6, K.mad); },
  cuadra_establo(S, K, W, D) {
    for (const [x, z, sx, sz] of [[0, -D / 2 + 0.04, W, 0.08], [0, D / 2 - 0.04, W, 0.08], [-W / 2 + 0.04, 0, 0.08, D]]) { bx(S, x, 0.35, z, sx, 0.1, sz, K.mad2); bx(S, x, 0.85, z, sx, 0.1, sz, K.mad2); }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) bx(S, sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05), 0.1, 1.2, 0.1, K.mad);
    bx(S, 0, 0, 0, W - 0.3, 0.12, D - 0.3, HENO);
  },
  pesebre(S, K, W, D) { bx(S, 0, 0, 0, W - 0.1, 0.4, D - 0.3, K.mad2); bx(S, 0, 0.4, 0, W - 0.3, 0.08, D - 0.5, HENO); },
  heno(S) { bx(S, 0, 0, 0, 0.8, 0.6, 0.8, HENO); bx(S, 0, 0.6, 0, 0.7, 0.1, 0.7, color('#c9a846')); },
  tina_bano(S, K, W, D) { bx(S, 0, 0, 0, W - 0.1, 0.6, D - 0.1, K.suelo); bx(S, 0, 0.58, 0, W - 0.3, 0.04, D - 0.3, AGUA); },
  letrina(S, K) { bx(S, 0, 0, 0, 0.7, 0.5, 0.7, K.mad2); bx(S, 0, 0.5, 0, 0.5, 0.08, 0.5, K.mad); bx(S, -0.3, 0.5, 0, 0.08, 0.5, 0.7, K.mad2); },
  lavabo(S, K) { bx(S, 0, 0, 0, 0.7, 0.7, 0.6, K.mad2); S.forma(G.ico(), [0, 0.8, 0], [0.25, 0.1, 0.25], [0, 0, 0], BLANCO); prisma(S, [0.25, 0.7, 0.15], [0.25, 0.95, 0.15], 0.07, 0.07, 6, BLANCO); },
  columna(S, K) { prisma(S, [0, 0, 0], [0, 1.6, 0], 0.17, 0.14, 6, K.mad2); },
  escalera_cubiertas(S, K, W, D) {
    for (let k = 0; k < 6; k++) bx(S, -W / 2 + 0.2 + k * (W - 0.3) / 6, 0, 0, (W - 0.3) / 6 + 0.04, 0.3 + k * 0.3, D - 0.3, K.mad);
    for (const sz of [-1, 1]) bx(S, 0, 0, sz * (D / 2 - 0.05), W - 0.1, 0.15, 0.08, K.mad2);
  },
  /* piezas de pared: la espalda está en x = -0,5 (el muro) y salen hacia +X */
  lampara_pared(S) { bx(S, -0.4, 0.55, 0, 0.12, 0.2, 0.12, HIERRO); S.forma(G.ico(), [-0.3, 0.7, 0], [0.1, 0.1, 0.1], [0, 0, 0], ORO); },
  ojo_buey(S) { S.forma(G.toro(), [-0.44, 0.6, 0], [0.34, 0.34, 0.34], [0, Math.PI / 2, 0], ORO); prisma(S, [-0.47, 0.6, 0], [-0.43, 0.6, 0], 0.26, 0.26, 8, CRISTAL); },
  ventana_camarote(S, K) { bx(S, -0.44, 0.25, 0, 0.08, 0.6, 0.8, K.mad2); bx(S, -0.4, 0.3, 0, 0.04, 0.5, 0.7, CRISTAL); },
  puerta_madera(S, K) { bx(S, -0.42, 0, 0, 0.1, 1.5, 0.8, K.mad2); bx(S, -0.35, 0.7, 0.25, 0.06, 0.08, 0.08, ORO); },
  herramientas_pared(S) { bx(S, -0.44, 0.2, 0, 0.06, 0.5, 0.7, color('#5a4332')); for (const z of [-0.25, 0, 0.25]) prisma(S, [-0.38, 0.25, z], [-0.38, 0.7, z], 0.03, 0.03, 4, HIERRO); }
};

function amueblar(S, e, s, C, K) {
  const g0 = new THREE.Vector3();
  for (const m of s.m || []) {
    const p = porMueble[m.t]; if (!p) continue;
    const g = p.pared ? giroPared(s, m) : m.g, [wx, wz] = huellaM(m.t, m.g);
    const cx = s.i + m.i - 0.5 + (p.pared ? 0.5 : wx / 2), cz = s.j + m.j - 0.5 + (p.pared ? 0.5 : wz / 2), y = s.y0 + 0.04;
    const tmp = new Sopa();
    if (BI[m.t]) BI[m.t](tmp, K, p.pared ? 1 : p.fx, p.pared ? 1 : p.fz);
    else { try { dibujarCub(tmp, C, m.t, g0, 0); } catch (er) { /* pieza sin dibujo */ } }
    const ang = -g * Math.PI / 2, cs = Math.cos(ang), sn = Math.sin(ang), a = tmp.p, c = tmp.c;
    for (let k = 0; k < a.length; k += 3) {
      const x = a[k], z = a[k + 2];
      S.p.push(cx + x * cs + z * sn, y + a[k + 1], cz - x * sn + z * cs);
      S.c.push(c[k], c[k + 1], c[k + 2]);
    }
  }
}

/* ================== etiquetas y retratos ================== */
const texturas = new Map();
function textoTextura(txt) {
  if (texturas.has(txt)) return texturas.get(txt);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = 'bold 44px Georgia, serif';
  const w = Math.ceil(x.measureText(txt).width) + 40; c.width = w; c.height = 72;
  x.font = 'bold 44px Georgia, serif'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(11,30,45,.78)'; x.beginPath(); x.roundRect(0, 6, w, 60, 18); x.fill();
  x.fillStyle = '#f6e3b0'; x.fillText(txt, 20, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const r = {t, ratio: w / 72}; texturas.set(txt, r); return r;
}
const retratos = new Map();
export function retratoTextura(url, alCargar) {
  if (retratos.has(url)) return retratos.get(url);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const dibujar = img => {
    const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128);
    x.save(); x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.clip();
    if (img) { const k = Math.max(128 / img.width, 128 / img.height); x.drawImage(img, 64 - img.width * k / 2, 64 - img.height * k / 2, img.width * k, img.height * k); }
    else { x.fillStyle = '#5b6b78'; x.fillRect(0, 0, 128, 128); x.font = '70px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🧑', 64, 70); }
    x.restore(); x.lineWidth = 7; x.strokeStyle = '#e0b43c'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.stroke();
    t.needsUpdate = true;
  };
  dibujar(null);
  if (url) { const im = new Image(); im.onload = () => { dibujar(im); if (alCargar) alCargar(); }; im.src = url; }
  retratos.set(url, t); return t;
}
const sprite = (tex, w, h, y, x, z) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, depthTest: false, transparent: true}));
  s.scale.set(w, h, 1); s.position.set(x, y, z); s.renderOrder = 10; return s;
};

/* ================== el interior de una cubierta ================== */
/* o = {c: cubierta que se ve, sala: id seleccionada, mueble: índice, personas: Map id → {nombre, retrato}, alCargar} */
export function construirInterior(est, o) {
  const ctx = contextoInt(est), e = ctx.e, dk = ctx.decks.find(x => x.c === o.c) || ctx.decks[0];
  const grupo = new THREE.Group(), S = new Sopa(), info = {salas: [], muebles: [], y0: dk.y, c: dk.c};
  const C = Object.fromEntries(Object.entries(e.colores).map(([k, v]) => [k, color(v)]));
  const sueloLibre = color(e.colores.madera, -0.12);
  const ocupadas = new Set();
  const salas = Object.entries(e.salas).filter(([, s]) => s.c === dk.c);
  for (const [, s] of salas) for (const [i, j] of celdasDe(s)) ocupadas.add(i + ',' + j);
  for (const [i, j] of casillasCubierta(ctx, dk.c)) if (!ocupadas.has(i + ',' + j)) caja(S, [i, dk.y - 0.03, j], [0.95, 0.06, 0.95], sueloLibre);
  for (const [id, s0] of salas) {
    const s = {...s0, y0: dk.y}, ok = salaCabe(ctx, s0, id);
    const cp = color(s.cp), K = {mad: color(e.colores.madera, -0.3), mad2: color(e.colores.madera, -0.55), det: color(s.cd), suelo: color(s.cs), pared: cp};
    const x0 = s.i - 0.5, z0 = s.j - 0.5, x1 = x0 + s.w, z1 = z0 + s.h;
    caja(S, [(x0 + x1) / 2, dk.y - 0.02, (z0 + z1) / 2], [s.w, 0.08, s.h], ok ? K.suelo : color('#a04040'));
    for (const [cx, cz, sx, sz] of [[(x0 + x1) / 2, z0, s.w + 0.14, 0.14], [(x0 + x1) / 2, z1, s.w + 0.14, 0.14], [x0, (z0 + z1) / 2, 0.14, s.h], [x1, (z0 + z1) / 2, 0.14, s.h]])
      caja(S, [cx, dk.y + MURO / 2, cz], [sx, MURO, sz], K.pared);
    amueblar(S, e, s, C, K);
    info.salas.push({id, caja: new THREE.Box3(new THREE.Vector3(x0, dk.y, z0), new THREE.Vector3(x1, dk.y + 1.5, z1)), valida: ok});
    (s.m || []).forEach((m, idx) => {
      const p = porMueble[m.t]; if (!p) return;
      const [wx, wz] = huellaM(m.t, m.g);
      info.muebles.push({sala: id, idx, caja: new THREE.Box3(new THREE.Vector3(s.i + m.i - 0.5, dk.y, s.j + m.j - 0.5), new THREE.Vector3(s.i + m.i - 0.5 + wx, dk.y + Math.max(0.4, p.alto), s.j + m.j - 0.5 + wz))});
    });
  }
  const malla = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide}));
  grupo.add(malla);
  /* nombres y retratos */
  for (const [id, s] of salas) {
    const cx = s.i - 0.5 + s.w / 2, cz = s.j - 0.5 + s.h / 2, tx = textoTextura(s.n || 'Sin nombre');
    grupo.add(sprite(tx.t, 0.42 * tx.ratio, 0.42, dk.y + 1.3, cx, cz));
    const gente = (s.p || []).filter(pid => o.personas && o.personas.has(pid));
    gente.slice(0, 6).forEach((pid, k, a) => {
      const pe = o.personas.get(pid);
      grupo.add(sprite(retratoTextura(pe.retrato, o.alCargar), 0.8, 0.8, dk.y + 0.85, cx + (k - (a.length - 1) / 2) * 0.86, cz));
    });
  }
  /* selección */
  const marco = (b, col) => { const h = new THREE.Box3Helper(b, col); h.renderOrder = 11; h.material.depthTest = false; grupo.add(h); };
  const ss = o.sala && info.salas.find(x => x.id === o.sala);
  if (ss) marco(new THREE.Box3(new THREE.Vector3(ss.caja.min.x, dk.y + 0.02, ss.caja.min.z), new THREE.Vector3(ss.caja.max.x, dk.y + MURO, ss.caja.max.z)), new THREE.Color('#ffd54a'));
  const sm = o.sala && o.mueble != null && info.muebles.find(x => x.sala === o.sala && x.idx === o.mueble);
  if (sm) marco(sm.caja, new THREE.Color('#7dff8a'));
  grupo.userData = {info, ctx};
  return grupo;
}
export function liberarInterior(g) {
  g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.isSprite) o.material.dispose(); });
}
