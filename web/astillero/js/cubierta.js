/* Cubierta superior: catálogo de elementos (piezas .glb de modelos/cubierta/), zonas con cuadrícula de 1 m, reglas de colocación y dibujo de los elementos. */
import * as THREE from 'three';
import {Sopa, color} from './sopa.js';
import {poner, matriz, paleta} from './piezas.js';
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
  /* el alcázar y el castillo tienen el frente retranqueado 0,55 m, y la cubierta principal gana ese espacio (NOTAS_CASCO.md) */
  return {
    p: {id: 'p', y: d.deckY, ancla: d.xP, min: d.xP - 0.55, max: d.xF + 0.55},
    a: {id: 'a', y: d.deckY + d.hp, ancla: d.xP, min: d.xP - (d.g ? 3.1 * d.kp : 3.39), max: d.xP - 0.55},
    c: {id: 'c', y: d.deckY + d.hf, ancla: d.xF, min: d.xF + 0.55, max: d.xF + (d.g ? 4.0 * d.kf : 4.0)}
  };
}
/* casillas en las que no se puede colocar nada: escaleras (metidas en las cubiertas altas), mástiles y bitas del bauprés */
function bloqueos(e, d, Z) {
  const r = [];                                     // rectángulos {zona, x0, x1, z0, z1}
  if (!d.g || d.nP) r.push({z: 'a', x0: d.xP - 1.56, x1: d.xP, z0: -0.8, z1: 0.8});      // escaleras
  if (!d.g || d.nF) r.push({z: 'c', x0: d.xF, x1: d.xF + 1.30, z0: -0.8, z1: 0.8});
  for (const m of mastilesDe(e, d)) {
    const rm = d.g ? m.rm + 0.2 : 0.5, zona = m.x < d.xP ? 'a' : m.x > d.xF ? 'c' : 'p', mz = m.z || 0;
    r.push({z: zona, x0: m.x - rm, x1: m.x + rm, z0: mz - rm, z1: mz + rm});
  }
  r.push({z: 'c', x0: d.g ? d.xF + 3.05 * d.kf - 1 : d.xF + 2.4, x1: d.L, z0: -0.5, z1: 0.5});    // bitas y raíz del bauprés
  return r;
}
export function contexto(est) {
  const e = normalizar(est), d = medidas(e), Z = zonas(e), B = bloqueos(e, d, Z);
  const util = d.g ? x => semiancho(e, x) : x => semiancho(e, x) * 0.93;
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
/* todas las casillas válidas de una zona (para dibujar la cuadrícula); en los barcos gigantes, solo las de alrededor de `cerca` {x, z, r} */
export function casillasValidas(ctx, zona, cerca) {
  const z = ctx.Z[zona], out = [];
  let i0 = Math.floor(z.min - z.ancla) - 1, i1 = Math.ceil(z.max - z.ancla) + 1, j0 = -Math.ceil(ctx.d.B / 2) - 1, j1 = Math.ceil(ctx.d.B / 2);
  if (cerca) {
    i0 = Math.max(i0, Math.floor(cerca.x - cerca.r - z.ancla)); i1 = Math.min(i1, Math.ceil(cerca.x + cerca.r - z.ancla));
    j0 = Math.max(j0, Math.floor(cerca.z - cerca.r)); j1 = Math.min(j1, Math.ceil(cerca.z + cerca.r));
  }
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) if (ctx.casilla(zona, i, j)) out.push([i, j]);
  return out;
}

/* ---------- dibujo de los elementos ---------- */
/* cada pieza .glb tiene su origen en el centro de la huella, a ras de suelo, con el frente hacia +X */
export function dibujar(S, pal, tipo, pos, g) {
  return poner(S, null, 'cubierta/' + tipo, matriz(pos.x, pos.y, pos.z, -g * Math.PI / 2), pal);
}

/* dibuja todos los elementos del barco; devuelve [{id, caja, valido}] en coordenadas del barco */
export function anadirElementos(S, pal, e, d, opc) {
  const ctx = contexto(e), info = [];
  for (const [id, el] of Object.entries(e.elementos)) {
    const c = porTipo[el.t], pos = centro(ctx, el), [wx, wz] = huella(el.t, el.g);
    info.push({id, tipo: el.t, el, valido: cabe(ctx, el, id),
      caja: new THREE.Box3(new THREE.Vector3(pos.x - wx / 2, pos.y, pos.z - wz / 2), new THREE.Vector3(pos.x + wx / 2, pos.y + c.alto, pos.z + wz / 2))});
    if (id === opc.ocultar) continue;
    dibujar(S, pal, el.t, pos, el.g);
  }
  return info;
}
export function construirFantasma(e, tipo, g) {
  const S = new Sopa();
  dibujar(S, paleta(e.colores), tipo, new THREE.Vector3(0, 0, 0), g);
  return S.geometria();
}
