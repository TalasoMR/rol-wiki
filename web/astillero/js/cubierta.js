/* Cubierta superior: catálogo de elementos (hechos por código; los .glb del encargo los sustituirán con los mismos nombres),
   zonas con cuadrícula de 1 m, reglas de colocación y dibujo de los elementos. */
import * as THREE from 'three';
import {Sopa, color, prisma, caja, G} from './sopa.js';
import {medidas, normalizar, semiancho, mastilesDe} from './barco.js';

/* [tipo, nombre, huella X, huella Z, alto, icono] — mismos nombres y huellas que ENCARGO_MODELOS.md */
export const CATALOGO = [
  ['canon_cubierta', 'Cañón', 2, 1, 1.0, 'cannon'], ['timon_rueda', 'Timón', 1, 2, 1.8, 'ship-wheel'],
  ['barril', 'Barril', 1, 1, 0.9, 'barrel'], ['pila_barriles', 'Pila de barriles', 2, 2, 1.5, 'stockpiles'],
  ['caja', 'Caja', 1, 1, 0.8, 'wooden-crate'], ['pila_cajas', 'Pila de cajas', 2, 1, 1.6, 'cargo-crate'],
  ['sacos', 'Sacos', 1, 1, 0.7, 'knapsack'], ['bote_salvavidas', 'Bote salvavidas', 4, 2, 1.3, 'fishing-boat'],
  ['farol_poste', 'Farol', 1, 1, 1.6, 'lantern'], ['red_carga', 'Red de carga', 2, 2, 0.5, 'fishing-net'],
  ['ancla', 'Ancla', 2, 1, 0.4, 'anchor'], ['cofre', 'Cofre', 1, 1, 0.8, 'chest'],
  ['cofre_grande', 'Cofre grande', 2, 1, 1.0, 'locked-chest'], ['mesa_mapas', 'Mesa de mapas', 2, 1, 1.0, 'treasure-map'],
  ['cocina_exterior', 'Cocina exterior', 2, 1, 1.6, 'cooking-pot'], ['cabrestante', 'Cabrestante', 2, 2, 1.3, 'ropeway'],
  ['rollo_cuerda', 'Rollo de cuerda', 1, 1, 0.4, 'rope-coil'], ['campana', 'Campana', 1, 1, 1.8, 'ringing-bell'],
  ['escotilla', 'Escotilla', 2, 2, 0.4, 'floor-hatch'], ['catalejo_tripode', 'Catalejo', 1, 1, 1.5, 'spyglass'],
  ['cubo_agua', 'Cubo de agua', 1, 1, 0.5, 'full-wood-bucket']
].map(([tipo, nombre, fx, fz, alto, icono]) => ({tipo, nombre, fx, fz, alto, icono}));
export const TIPOS_CUBIERTA = CATALOGO.map(c => c.tipo);
export const porTipo = Object.fromEntries(CATALOGO.map(c => [c.tipo, c]));
export const ZONAS = {p: 'Cubierta principal', a: 'Alcázar de popa', c: 'Castillo de proa'};

/* tamaño ocupado en casillas según el giro (0-3, de 90 en 90 grados) */
export const huella = (tipo, g) => { const c = porTipo[tipo]; return g % 2 ? [c.fz, c.fx] : [c.fx, c.fz]; };

/* ---------- zonas ---------- */
/* ancla: x de la que cuentan las columnas (i); y: altura del suelo; en el alcázar las i son negativas (hacia popa) */
export function zonas(e) {
  const d = medidas(e);
  return {
    p: {id: 'p', y: d.deckY, ancla: d.xP, min: d.xP, max: d.xF},
    a: {id: 'a', y: d.deckY + d.hp, ancla: d.xP, min: -d.L / 2 + 0.4, max: d.xP},
    c: {id: 'c', y: d.deckY + d.hf, ancla: d.xF, min: d.xF, max: d.L / 2 - 0.5}
  };
}
/* casillas en las que no se puede colocar nada: escaleras, mástiles y raíz del bauprés */
function bloqueos(e, d, Z) {
  const r = [];                                     // rectángulos {zona, x0, x1, z0, z1}
  r.push({z: 'p', x0: d.xP, x1: d.xP + 2.3, z0: -1.05, z1: 1.05}, {z: 'p', x0: d.xF - 2.3, x1: d.xF, z0: -1.05, z1: 1.05});
  for (const m of mastilesDe(e, d)) {
    const rm = 0.5, zona = m.x < d.xP ? 'a' : m.x > d.xF ? 'c' : 'p';
    r.push({z: zona, x0: m.x - rm, x1: m.x + rm, z0: -rm, z1: rm});
  }
  r.push({z: 'c', x0: d.xF + 2.2, x1: d.L, z0: -0.5, z1: 0.5});    // bauprés
  return r;
}
export function contexto(est) {
  const e = normalizar(est), d = medidas(e), Z = zonas(e), B = bloqueos(e, d, Z);
  const util = x => semiancho(e, x) * 0.93;
  /* ¿cabe la casilla (i, j) de la zona? */
  const casilla = (zona, i, j) => {
    const z = Z[zona], x0 = z.ancla + i, x1 = x0 + 1;
    if (x0 < z.min - 1e-6 || x1 > z.max + 1e-6) return false;
    if (Math.max(Math.abs(j), Math.abs(j + 1)) > Math.min(util(x0), util(x1), util((x0 + x1) / 2)) + 1e-6) return false;
    for (const b of B) if (b.z === zona && x1 > b.x0 && x0 < b.x1 && j + 1 > b.z0 && j < b.z1) return false;
    return true;
  };
  return {e, d, Z, casilla, util};
}
/* casillas que ocupa un elemento */
export function casillasDe(el) {
  const [wx, wz] = huella(el.t, el.g), out = [];
  for (let a = 0; a < wx; a++) for (let b = 0; b < wz; b++) out.push([el.i + a, el.j + b]);
  return out;
}
/* ¿se puede poner el elemento (t, zona, i, j, g) sin salirse ni pisar a otro? */
export function cabe(ctx, el, ignorar) {
  if (!ctx.Z[el.z]) return false;
  const ocupadas = new Set();
  for (const [id, o] of Object.entries(ctx.e.elementos)) if (id !== ignorar && o.z === el.z) for (const [i, j] of casillasDe(o)) ocupadas.add(i + ':' + j);
  return casillasDe(el).every(([i, j]) => ctx.casilla(el.z, i, j) && !ocupadas.has(i + ':' + j));
}
/* centro del elemento en coordenadas del barco */
export function centro(ctx, el) {
  const [wx, wz] = huella(el.t, el.g), z = ctx.Z[el.z];
  return new THREE.Vector3(z.ancla + el.i + wx / 2, z.y, el.j + wz / 2);
}
/* todas las casillas válidas de una zona (para dibujar la cuadrícula) */
export function casillasValidas(ctx, zona) {
  const z = ctx.Z[zona], out = [];
  for (let i = Math.floor(z.min - z.ancla) - 1; i <= Math.ceil(z.max - z.ancla) + 1; i++)
    for (let j = -Math.ceil(ctx.d.B / 2) - 1; j <= Math.ceil(ctx.d.B / 2); j++) if (ctx.casilla(zona, i, j)) out.push([i, j]);
  return out;
}

/* ---------- dibujo de los elementos ---------- */
const HIERRO = color('#3d4046'), CUERDA = color('#c8b07a'), CUERDA2 = color('#a8915a'), LADRILLO = color('#9a5a44'), PERGAMINO = color('#ead9a8'),
  CRISTAL = color('#f6d77c'), AGUA = color('#4aa3c8'), BRASA = color('#e8742a'), LONA = color('#d9c79b');
const A_SUELO = (S, g, p, e, r, col) => S.forma(g, p, e, r, col);

/* cada constructor dibuja en coordenadas locales: centro de la huella en (0, 0, 0), frente hacia +X, suelo en y = 0 */
function barril(S, C, ox = 0, oy = 0, oz = 0, k = 1) {
  const m = C.madera, c = color('#8a5a30');
  prisma(S, [ox, oy, oz], [ox, oy + 0.45 * k, oz], 0.34 * k, 0.42 * k, 8, c);
  prisma(S, [ox, oy + 0.45 * k, oz], [ox, oy + 0.9 * k, oz], 0.42 * k, 0.34 * k, 8, c);
  for (const y of [0.18, 0.72]) prisma(S, [ox, oy + y * k, oz], [ox, oy + (y + 0.07) * k, oz], 0.415 * k, 0.415 * k, 8, HIERRO, false);
}
function caj(S, C, ox, oy, oz, k = 1, giro = 0) {
  caja(S, [ox, oy + 0.4 * k, oz], [0.8 * k, 0.8 * k, 0.8 * k], color('#a8773f'), giro);
  for (const y of [0.12, 0.68]) caja(S, [ox, oy + y * k, oz], [0.84 * k, 0.1 * k, 0.84 * k], C.barandillas, giro);
}
const B = {
  canon_cubierta(S, C) {
    for (const z of [-0.3, 0.3]) caja(S, [-0.05, 0.38, z], [1.4, 0.34, 0.14], C.barandillas);
    for (const x of [-0.5, 0.5]) for (const z of [-0.43, 0.43]) S.forma(G.cil(8), [x, 0.27, z], [0.27, 0.1, 0.27], [Math.PI / 2, 0, 0], HIERRO);
    prisma(S, [-0.75, 0.62, 0], [0.95, 0.66, 0], 0.24, 0.15, 8, HIERRO);
    prisma(S, [0.8, 0.65, 0], [0.97, 0.66, 0], 0.2, 0.2, 8, HIERRO);
    S.forma(G.ico(), [-0.78, 0.62, 0], [0.13, 0.13, 0.13], [0, 0, 0], HIERRO);
  },
  timon_rueda(S, C) {
    caja(S, [0, 0.07, 0], [0.5, 0.14, 0.7], C.barandillas);
    prisma(S, [0, 0.1, 0], [0, 1.15, 0], 0.2, 0.13, 6, C.barandillas);
    S.forma(G.toro(), [0.05, 1.2, 0], [0.62, 0.62, 0.62], [0, Math.PI / 2, 0], C.adornos);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      prisma(S, [0.05, 1.2, 0], [0.05, 1.2 + 0.62 * c, 0.62 * s], 0.035, 0.035, 4, C.barandillas, false);
      prisma(S, [0.05, 1.2 + 0.62 * c, 0.62 * s], [0.05, 1.2 + 0.86 * c, 0.86 * s], 0.045, 0.045, 4, C.adornos);
    }
  },
  barril(S, C) { barril(S, C); },
  pila_barriles(S, C) {
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) barril(S, C, x, 0, z);
    barril(S, C, 0, 0.88, 0);
  },
  caja(S, C) { caj(S, C, 0, 0, 0); },
  pila_cajas(S, C) { caj(S, C, -0.5, 0, 0); caj(S, C, 0.5, 0, 0); caj(S, C, 0, 0.8, 0, 0.95, 0.4); },
  sacos(S, C) {
    for (const [x, z, k] of [[-0.2, -0.2, 1], [0.22, -0.12, 0.9], [0, 0.25, 1]]) {
      S.forma(G.ico1(), [x, 0.28 * k, z], [0.3 * k, 0.28 * k, 0.28 * k], [0, 0.3, 0], LONA);
      S.forma(G.cono(5), [x, 0.58 * k, z], [0.1, 0.14, 0.1], [0, 0, 0], CUERDA2);
    }
  },
  bote_salvavidas(S, C) {
    const N = 8, L = 3.6, an = k => 0.78 * Math.sin(Math.PI * (0.06 + 0.88 * k)) ** 0.7;
    const anillo = k => { const x = -L / 2 + k * L, w = an(k), top = 0.95 + 0.3 * Math.pow(Math.abs(k - 0.5) * 2, 2);
      return [[x, top, -w], [x, 0.62, -w * 0.85], [x, 0.32, 0], [x, 0.62, w * 0.85], [x, top, w]]; };
    const cols = [C.franjas, C.casco, C.casco, C.franjas];
    for (let k = 0; k < N; k++) {
      const a = anillo(k / N), b = anillo((k + 1) / N);
      for (let s = 0; s < 4; s++) S.quad(a[s], a[s + 1], b[s + 1], b[s], cols[s]);
      const ai = a.map(p => [p[0], p[1] - 0.06, p[2] * 0.9]), bi = b.map(p => [p[0], p[1] - 0.06, p[2] * 0.9]);
      S.quad(ai[0], ai[4], bi[4], bi[0], C.madera);
    }
    for (const x of [-0.7, 0.7]) caja(S, [x, 0.7, 0], [0.12, 0.08, 1.2], C.madera);
    for (const x of [-0.9, 0.9]) caja(S, [x, 0.12, 0], [0.16, 0.24, 1.3], C.barandillas);
  },
  farol_poste(S, C) {
    caja(S, [0, 0.06, 0], [0.4, 0.12, 0.4], C.barandillas);
    prisma(S, [0, 0.1, 0], [0, 1.25, 0], 0.07, 0.06, 5, C.barandillas);
    caja(S, [0, 1.42, 0], [0.3, 0.34, 0.3], CRISTAL);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) prisma(S, [x * 0.15, 1.25, z * 0.15], [x * 0.15, 1.6, z * 0.15], 0.02, 0.02, 3, C.adornos, false);
    S.forma(G.cono(4), [0, 1.72, 0], [0.26, 0.2, 0.26], [0, Math.PI / 4, 0], C.adornos);
  },
  red_carga(S, C) {
    for (const [x, z, k] of [[-0.4, -0.3, 1], [0.35, -0.4, 0.9], [-0.1, 0.4, 1], [0.5, 0.35, 0.8]]) S.forma(G.ico1(), [x, 0.18 * k, z], [0.62 * k, 0.2 * k, 0.55 * k], [0, x * 3, 0], CUERDA);
    S.forma(G.ico1(), [0, 0.3, 0], [0.55, 0.2, 0.5], [0, 1, 0], CUERDA2);
    for (const [x, z] of [[-0.6, 0.1], [0.1, -0.6], [0.7, 0.1], [-0.2, 0.7]]) S.forma(G.ico(), [x, 0.4, z], [0.1, 0.1, 0.1], [0, 0, 0], C.adornos);
  },
  ancla(S, C) {
    prisma(S, [-0.9, 0.16, 0], [0.8, 0.16, 0], 0.07, 0.07, 6, HIERRO);
    prisma(S, [-0.62, 0.16, -0.4], [-0.62, 0.16, 0.4], 0.05, 0.05, 5, HIERRO);
    for (const s of [-1, 1]) {
      prisma(S, [0.8, 0.16, 0], [0.5, 0.16, s * 0.42], 0.07, 0.07, 5, HIERRO);
      S.forma(G.cono(3), [0.45, 0.16, s * 0.47], [0.13, 0.18, 0.13], [0, 0, 1.2], HIERRO);
    }
    S.forma(G.toro(), [-0.92, 0.16, 0], [0.12, 0.12, 0.12], [Math.PI / 2, 0, 0], HIERRO);
    for (let k = 0; k < 3; k++) S.forma(G.toro(), [-0.98 - k * 0.16, 0.06, 0.2 * k % 0.4], [0.07, 0.07, 0.07], [k % 2 ? 0 : Math.PI / 2, 0, 0], HIERRO);
  },
  cofre(S, C) {
    caja(S, [0, 0.2, 0], [0.55, 0.4, 0.8], C.madera);
    S.forma(G.cil(8), [0, 0.4, 0], [0.275, 0.8, 0.275], [Math.PI / 2, 0, 0], C.madera);
    for (const z of [-0.28, 0.28]) { caja(S, [0, 0.2, z], [0.58, 0.42, 0.08], C.adornos); S.forma(G.cil(8), [0, 0.4, z], [0.29, 0.1, 0.29], [Math.PI / 2, 0, 0], C.adornos); }
    caja(S, [0.29, 0.36, 0], [0.06, 0.14, 0.12], C.adornos);
  },
  cofre_grande(S, C) {
    caja(S, [0, 0.27, 0], [1.7, 0.54, 0.82], C.madera);
    S.forma(G.cil(8), [0, 0.54, 0], [0.41, 1.7, 0.41], [0, 0, Math.PI / 2], C.madera);
    for (const x of [-0.6, 0.6]) { caja(S, [x, 0.27, 0], [0.1, 0.56, 0.86], C.adornos); S.forma(G.cil(8), [x, 0.54, 0], [0.43, 0.1, 0.43], [0, 0, Math.PI / 2], C.adornos); }
    caja(S, [0.86, 0.45, 0], [0.06, 0.16, 0.14], C.adornos);
  },
  mesa_mapas(S, C) {
    for (const [x, z] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]]) prisma(S, [x, 0, z], [x, 0.85, z], 0.06, 0.06, 4, C.barandillas);
    caja(S, [0, 0.89, 0], [1.9, 0.08, 0.92], C.madera);
    caja(S, [-0.05, 0.94, 0], [1.4, 0.02, 0.7], PERGAMINO);
    caja(S, [-0.35, 0.945, 0.05], [0.5, 0.01, 0.03], color('#9a3b2a'), 0.5);
    S.forma(G.cil(8), [0.62, 0.97, 0.15], [0.1, 0.04, 0.1], [0, 0, 0], C.adornos);
  },
  cocina_exterior(S, C) {
    caja(S, [0, 0.35, 0], [1.9, 0.7, 0.9], LADRILLO);
    caja(S, [0, 0.72, 0], [2, 0.06, 1], HIERRO);
    caja(S, [0.96, 0.3, 0], [0.04, 0.3, 0.4], BRASA);
    S.forma(G.ico1(), [0.1, 1.0, 0], [0.4, 0.32, 0.4], [0, 0, 0], HIERRO);
    prisma(S, [-0.7, 0.75, 0.15], [-0.7, 1.6, 0.15], 0.14, 0.12, 6, LADRILLO);
    prisma(S, [-0.7, 1.6, 0.15], [-0.7, 1.68, 0.15], 0.2, 0.2, 6, HIERRO);
  },
  cabrestante(S, C) {
    prisma(S, [0, 0, 0], [0, 0.14, 0], 0.9, 0.85, 10, C.barandillas);
    prisma(S, [0, 0.14, 0], [0, 0.95, 0], 0.42, 0.36, 8, C.madera);
    prisma(S, [0, 0.95, 0], [0, 1.05, 0], 0.5, 0.5, 8, C.adornos);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; prisma(S, [0, 0.8, 0], [0.95 * Math.cos(a), 0.8, 0.95 * Math.sin(a)], 0.055, 0.055, 4, C.barandillas); }
  },
  rollo_cuerda(S, C) {
    S.forma(G.toro(), [0, 0.13, 0], [0.34, 0.34, 0.34], [Math.PI / 2, 0, 0], CUERDA);
    S.forma(G.toro(), [0, 0.24, 0], [0.26, 0.26, 0.26], [Math.PI / 2, 0, 0], CUERDA2);
    S.forma(G.toro(), [0, 0.34, 0], [0.18, 0.18, 0.18], [Math.PI / 2, 0, 0], CUERDA);
  },
  campana(S, C) {
    for (const z of [-0.35, 0.35]) prisma(S, [0, 0, z], [0, 1.6, z], 0.06, 0.05, 5, C.barandillas);
    caja(S, [0, 1.62, 0], [0.12, 0.1, 0.84], C.barandillas);
    S.forma(G.cono(8), [0, 1.2, 0], [0.32, 0.5, 0.32], [Math.PI, 0, 0], C.adornos);
    S.forma(G.ico(), [0, 0.92, 0], [0.07, 0.07, 0.07], [0, 0, 0], HIERRO);
    caja(S, [0, 0.06, 0], [0.5, 0.12, 0.9], C.barandillas);
  },
  escotilla(S, C) {
    caja(S, [0, 0.1, 0], [1.9, 0.2, 1.9], C.barandillas);
    caja(S, [0, 0.19, 0], [1.5, 0.04, 1.5], color('#1b1410'));
    for (let k = -2; k <= 2; k++) { caja(S, [k * 0.3, 0.22, 0], [0.07, 0.06, 1.5], C.madera); caja(S, [0, 0.24, k * 0.3], [1.5, 0.05, 0.07], C.madera); }
    S.forma(G.toro(), [0.2, 0.28, 0.2], [0.07, 0.07, 0.07], [Math.PI / 2, 0, 0], HIERRO);
  },
  catalejo_tripode(S, C) {
    for (const a of [0.4, 2.5, 4.6]) prisma(S, [0, 1.2, 0], [0.5 * Math.cos(a), 0, 0.5 * Math.sin(a)], 0.035, 0.03, 4, C.barandillas, false);
    prisma(S, [-0.4, 1.22, 0], [0.5, 1.46, 0], 0.07, 0.1, 8, C.adornos);
    prisma(S, [0.5, 1.46, 0], [0.58, 1.48, 0], 0.11, 0.11, 8, HIERRO);
    S.forma(G.ico(), [0, 1.2, 0], [0.09, 0.09, 0.09], [0, 0, 0], HIERRO);
  },
  cubo_agua(S, C) {
    prisma(S, [0, 0, 0], [0, 0.45, 0], 0.24, 0.3, 8, C.madera);
    prisma(S, [0, 0.43, 0], [0, 0.44, 0], 0.27, 0.27, 8, AGUA);
    for (const y of [0.1, 0.35]) prisma(S, [0, y, 0], [0, y + 0.05, 0], 0.27 + (y > 0.2 ? 0.02 : -0.02), 0.27 + (y > 0.2 ? 0.02 : -0.02), 8, HIERRO, false);
    S.forma(G.toro(), [0, 0.5, 0], [0.26, 0.26, 0.26], [0, 0, 0], CUERDA2);
  }
};

/* añade el elemento a la sopa, girado y colocado */
export function dibujar(S, C, tipo, pos, g, escalaColor) {
  const tmp = new Sopa();
  B[tipo](tmp, C);
  const ang = -g * Math.PI / 2, cs = Math.cos(ang), sn = Math.sin(ang), p = tmp.p, c = tmp.c;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], z = p[i + 2];
    S.p.push(pos.x + x * cs + z * sn, pos.y + p[i + 1], pos.z - x * sn + z * cs);
    S.c.push(c[i], c[i + 1], c[i + 2]);
  }
}

/* dibuja todos los elementos del barco; devuelve [{id, caja, valido}] en coordenadas del barco */
export function anadirElementos(S, C, e, d, opc) {
  const ctx = contexto(e), info = [];
  for (const [id, el] of Object.entries(e.elementos)) {
    const c = porTipo[el.t], pos = centro(ctx, el), [wx, wz] = huella(el.t, el.g);
    info.push({id, tipo: el.t, el, valido: cabe(ctx, el, id),
      caja: new THREE.Box3(new THREE.Vector3(pos.x - wx / 2, pos.y, pos.z - wz / 2), new THREE.Vector3(pos.x + wx / 2, pos.y + c.alto, pos.z + wz / 2))});
    if (id === opc.ocultar) continue;
    dibujar(S, C, el.t, pos, el.g);
  }
  return info;
}
export function construirFantasma(e, tipo, g) {
  const C = Object.fromEntries(Object.entries(e.colores).map(([k, v]) => [k, color(v)])), S = new Sopa();
  dibujar(S, C, tipo, new THREE.Vector3(0, 0, 0), g);
  return S.geometria();
}
