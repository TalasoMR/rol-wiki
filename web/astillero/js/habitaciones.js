/* Interior: reglas puras (sin three.js) de habitaciones y muebles, y las habitaciones ya amuebladas.
   Una habitación ocupa casillas de 1 m en una cubierta interior; los muebles van en casillas locales de la habitación (i, j desde su esquina). */
import {MUEBLES} from './muebles.js';

export const porMueble = Object.fromEntries(MUEBLES.map(m => [m.tipo, m]));
export const PLANOS = new Set(['alfombra_2x2', 'alfombra_3x2']);                        // se pisan con todo
export const ENCIMA = new Set(['farol_mesa', 'lampara_techo']);                          // cuelgan o van sobre otro mueble
export const LIMITE_SALA = 12;

/* tamaño en casillas según el giro (0-3) */
export const huellaM = (t, g) => { const m = porMueble[t]; return m.pared ? [1, 1] : (g % 2 ? [m.fz, m.fx] : [m.fx, m.fz]); };
export const casillasM = m => {
  const [wx, wz] = huellaM(m.t, m.g), r = [];
  for (let a = 0; a < wx; a++) for (let b = 0; b < wz; b++) r.push([m.i + a, m.j + b]);
  return r;
};
export const enBorde = (s, i, j) => i === 0 || j === 0 || i === s.w - 1 || j === s.h - 1;
/* orientación de una pieza de pared: mira hacia dentro de la habitación desde el borde más cercano.
   Giro 0 = sale hacia +X (pared de -X), 2 = hacia -X (pared de +X), 1 = hacia +Z (pared de -Z), 3 = hacia -Z (pared de +Z) */
export function giroPared(s, m) {
  const d = [[m.i, 0], [s.w - 1 - m.i, 2], [m.j, 1], [s.h - 1 - m.j, 3]].sort((a, b) => a[0] - b[0]);
  return d[0][1];
}
/* ¿cabe el mueble m (índice idx) en la sala s? */
export function cabeMueble(s, m, idx) {
  const cs = casillasM(m);
  if (!porMueble[m.t]) return false;
  if (cs.some(([i, j]) => i < 0 || j < 0 || i >= s.w || j >= s.h)) return false;
  const p = porMueble[m.t];
  if (p.pared && !enBorde(s, m.i, m.j)) return false;
  if (PLANOS.has(m.t) || ENCIMA.has(m.t)) return true;
  /* las piezas de pared (ventanas, lámparas, puertas...) cuelgan de la pared: comparten casilla con los muebles del suelo, pero no entre sí */
  const ocupadas = new Set();
  (s.m || []).forEach((o, k) => { if (k !== idx && !PLANOS.has(o.t) && !ENCIMA.has(o.t) && !!porMueble[o.t].pared === !!p.pared) for (const [i, j] of casillasM(o)) ocupadas.add(i + ',' + j); });
  return cs.every(([i, j]) => !ocupadas.has(i + ',' + j));
}

/* [tipo, i, j, giro] — pared de cañones: g=3 mira a -Z, g=1 a +Z */
const L = (...a) => a;
export const HABITACIONES = {
  camarote: {nombre: 'Camarote', w: 3, h: 3, cp: '#8a6a48', cs: '#b08a5a', cd: '#a33b3b',
    m: [L('cama_simple', 0, 0, 0), L('armario', 2, 0, 0), L('mesa', 2, 2, 0), L('taburete', 1, 2, 0), L('lampara_techo', 1, 1, 0), L('ojo_buey', 0, 1, 0)]},
  camarote_capitan: {nombre: 'Camarote del capitán', w: 4, h: 4, cp: '#6b4a2e', cs: '#9a6f44', cd: '#7a1f2a',
    m: [L('cama_capitan', 0, 0, 0), L('libreria', 2, 0, 0), L('escritorio', 2, 3, 2), L('silla', 2, 2, 1), L('armario', 0, 3, 0), L('alfombra_2x2', 1, 1, 0),
      L('lampara_techo', 1, 2, 0), L('ventana_camarote', 1, 0, 0), L('farol_mesa', 3, 3, 0)]},
  cocina: {nombre: 'Cocina', w: 4, h: 3, cp: '#7d6850', cs: '#a58a62', cd: '#c9b79a',
    m: [L('fogon_cocina', 0, 0, 0), L('alacena', 2, 0, 0), L('mesa', 1, 2, 0), L('taburete', 0, 2, 0), L('taburete', 2, 2, 0), L('caldero', 3, 1, 0), L('barril', 3, 2, 0), L('lampara_techo', 1, 1, 0)]},
  comedor: {nombre: 'Comedor', w: 5, h: 3, cp: '#7a5a3a', cs: '#b08a5a', cd: '#8a2f2f',
    m: [L('mesa_comedor', 1, 1, 0), L('silla', 1, 0, 1), L('silla', 3, 0, 1), L('silla', 1, 2, 3), L('silla', 3, 2, 3), L('alfombra_3x2', 1, 1, 0), L('lampara_techo', 2, 1, 0),
      L('farol_mesa', 2, 1, 0), L('ojo_buey', 0, 1, 0), L('armario', 0, 0, 1)]},
  almacen: {nombre: 'Almacén', w: 4, h: 3, cp: '#6e5a42', cs: '#8f7550', cd: '#b79a6a',
    m: [L('pila_barriles', 0, 0, 0), L('pila_cajas', 2, 0, 0), L('sacos', 2, 1, 0), L('sacos', 3, 1, 0), L('caja', 0, 2, 0), L('caja', 1, 2, 0), L('cofre', 3, 2, 0), L('barril', 2, 2, 0)]},
  bodega_carga: {nombre: 'Bodega de carga', w: 5, h: 3, cp: '#5e4a36', cs: '#7d6544', cd: '#a38a5a',
    m: [L('pila_barriles', 0, 0, 0), L('pila_barriles', 2, 0, 0), L('caja', 4, 0, 0), L('barril', 4, 1, 0), L('barril', 4, 2, 0), L('pila_cajas', 0, 2, 0), L('sacos', 2, 2, 0), L('sacos', 3, 2, 0)]},
  calabozo: {nombre: 'Calabozo', w: 4, h: 3, cp: '#4d4a47', cs: '#6c6862', cd: '#8a8a8a',
    m: [L('celda', 0, 0, 1), L('celda', 2, 0, 1), L('banco', 0, 2, 0), L('cubo_agua', 3, 2, 0), L('lampara_pared', 0, 2, 0)]},
  armeria: {nombre: 'Armería', w: 3, h: 3, cp: '#5a4a3e', cs: '#7d6850', cd: '#8a8a94',
    m: [L('armero', 0, 0, 0), L('armario_armas', 2, 0, 1), L('armario_armas', 2, 1, 2), L('banco_trabajo', 0, 2, 2), L('taburete', 2, 2, 0), L('lampara_techo', 1, 1, 0)]},
  enfermeria: {nombre: 'Enfermería', w: 4, h: 3, cp: '#8f8a7c', cs: '#b9b29a', cd: '#e9e4d4',
    m: [L('camilla', 0, 0, 0), L('camilla', 0, 2, 0), L('botiquin', 3, 0, 1), L('armario', 3, 2, 2), L('mesa', 2, 1, 0), L('silla', 1, 1, 0), L('lampara_techo', 1, 1, 0)]},
  cubierta_canones: {nombre: 'Cubierta de cañones', w: 8, h: 4, cp: '#5a4332', cs: '#7d6544', cd: '#a33b3b',
    m: [L('canon_interior', 0, 0, 3), L('canon_interior', 2, 0, 3), L('canon_interior', 4, 0, 3), L('canon_interior', 6, 0, 3),
      L('canon_interior', 0, 2, 1), L('canon_interior', 2, 2, 1), L('canon_interior', 4, 2, 1), L('canon_interior', 6, 2, 1),
      L('pila_balas', 1, 1, 0), L('pila_balas', 5, 2, 0), L('barril_polvora', 3, 1, 0), L('barril_polvora', 7, 2, 0), L('lampara_techo', 3, 2, 0)]},
  taller: {nombre: 'Taller', w: 4, h: 3, cp: '#5f5043', cs: '#7a6a58', cd: '#8a8a94',
    m: [L('fragua', 0, 0, 0), L('yunque', 2, 0, 0), L('herramientas_pared', 2, 0, 0), L('banco_trabajo', 2, 1, 0), L('cubo_agua', 0, 2, 0), L('taburete', 2, 2, 0), L('caja', 3, 2, 0)]},
  biblioteca: {nombre: 'Biblioteca', w: 4, h: 3, cp: '#6b4a3a', cs: '#9a7450', cd: '#3f5f8a',
    m: [L('libreria', 0, 0, 0), L('libreria', 2, 0, 0), L('estanteria', 0, 2, 2), L('mesa', 2, 1, 0), L('silla', 3, 1, 2), L('taburete', 3, 2, 0), L('alfombra_2x2', 1, 1, 0), L('farol_mesa', 2, 1, 0), L('lampara_techo', 1, 1, 0)]},
  sala_tesoro: {nombre: 'Sala del tesoro', w: 3, h: 3, cp: '#5a4a2e', cs: '#8a6f3a', cd: '#d9a441',
    m: [L('pila_monedas', 0, 0, 0), L('cofre_tesoro_abierto', 2, 0, 1), L('cofre_tesoro_abierto', 2, 1, 2), L('cofre', 0, 2, 3), L('cofre_grande', 1, 2, 2), L('lampara_techo', 1, 1, 0)]},
  santabarbara: {nombre: 'Santabárbara', w: 3, h: 3, cp: '#4e3d30', cs: '#6e5a42', cd: '#a33b3b',
    m: [L('barril_polvora', 0, 0, 0), L('barril_polvora', 1, 0, 0), L('barril_polvora', 2, 0, 0), L('barril_polvora', 0, 1, 0), L('barril_polvora', 1, 1, 0),
      L('pila_balas', 2, 1, 0), L('pila_balas', 0, 2, 0), L('pila_balas', 1, 2, 0), L('caja', 2, 2, 0)]},
  sala_mapas: {nombre: 'Sala de mapas', w: 4, h: 3, cp: '#5f4a38', cs: '#8f6f48', cd: '#3f6a8a',
    m: [L('mesa_cartas', 1, 0, 0), L('silla', 0, 1, 0), L('silla', 3, 1, 2), L('estanteria', 2, 2, 2), L('farol_mesa', 1, 0, 0), L('lampara_techo', 1, 1, 0), L('ventana_camarote', 1, 0, 0)]},
  establo: {nombre: 'Establo', w: 4, h: 3, cp: '#7a6342', cs: '#a58a52', cd: '#c9b25a',
    m: [L('cuadra_establo', 0, 0, 1), L('cuadra_establo', 2, 0, 1), L('pesebre', 0, 2, 0), L('heno', 2, 2, 0), L('heno', 3, 2, 0)]},
  bano: {nombre: 'Baño', w: 3, h: 2, cp: '#7a8a8f', cs: '#a9b5b2', cd: '#e9e4d4',
    m: [L('tina_bano', 0, 0, 0), L('letrina', 2, 0, 0), L('lavabo', 2, 1, 0), L('cubo_agua', 0, 1, 0), L('taburete', 1, 1, 0)]},
  vacia: {nombre: 'Habitación vacía', w: 4, h: 3, cp: '#8a6a48', cs: '#b08a5a', cd: '#a33b3b', m: []}
};

/* ================== mover una pared ================== */
/* lados: x0 (popa), x1 (proa), z0 (babor), z1 (estribor). Con k > 0 la habitación crece por ese lado; el opuesto no se mueve */
const PARED_DE = ['x0', 'z0', 'x1', 'z1'];                  // según giroPared (0 a 3)
export function moverPared(s, lado, k) {
  const n = {...s, w: s.w + (lado[0] === 'x' ? k : 0), h: s.h + (lado[0] === 'z' ? k : 0), i: s.i - (lado === 'x0' ? k : 0), j: s.j - (lado === 'z0' ? k : 0)};
  const di = n.i - s.i, dj = n.j - s.j, dentro = [], fuera = [];
  for (const m of s.m || []) {
    const p = porMueble[m.t]; if (!p) { dentro.push(m); continue; }
    const q = {...m, i: m.i - di, j: m.j - dj};             // los muebles no cambian de sitio en el barco
    if (p.pared && PARED_DE[giroPared(s, m)] === lado) {    // las piezas de pared se van con su pared
      if (lado[0] === 'x') q.i = lado === 'x0' ? 0 : n.w - 1; else q.j = lado === 'z0' ? 0 : n.h - 1;
    }
    (cabeMueble({...n, m: dentro}, q, -1) ? dentro : fuera).push(q);
  }
  return {sala: {...n, m: dentro}, fuera};
}
/* busca sitio dentro de la sala a los que se quedaron fuera (el más cercano a donde estaban) */
export function recolocar(sala, fuera) {
  const m = sala.m.slice(), sin = [];
  const area = q => huellaM(q.t, q.g)[0] * huellaM(q.t, q.g)[1];
  for (const q of fuera.slice().sort((a, b) => area(b) - area(a))) {
    let mejor = null, coste = Infinity;
    for (let giro = 0; giro < (porMueble[q.t].pared ? 1 : 4); giro++) {
      const g = (q.g + giro) % 4;
      for (let i = 0; i < sala.w; i++) for (let j = 0; j < sala.h; j++) {
        const c = Math.abs(i - q.i) + Math.abs(j - q.j) + giro * 0.1, n = {...q, i, j, g};
        if (c < coste && cabeMueble({...sala, m}, n, -1)) { mejor = n; coste = c; }
      }
    }
    if (mejor) m.push(mejor); else sin.push(q);
  }
  return {sala: {...sala, m}, sin};
}

/* sala nueva a partir de una habitación ya amueblada */
export function salaDe(clave, cubierta, i, j) {
  const h = HABITACIONES[clave];
  return {t: clave, n: h.nombre, c: cubierta, i, j, w: h.w, h: h.h, cp: h.cp, cs: h.cs, cd: h.cd, m: h.m.map(([t, a, b, g]) => ({t, i: a, j: b, g})), p: []};
}
