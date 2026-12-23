/* Barcos gigantes (por encima de 60 m de eslora, 13 m de manga, 4 cubiertas o 4 mástiles).
   El casco no se estira: sobre el contorno del galeón se repiten a tamaño real sus paneles (cañonera, franjas, borda),
   las ventanas de popa y las tablas. Tres niveles de detalle: piel con franjas (siempre), panel sencillo (media distancia)
   y panel del modelo (cerca), repartidos en trozos que solo se dibujan si se ven. */
import * as THREE from 'three';
import {Sopa, color, prisma, caja} from './sopa.js';
import {poner, matriz, paleta, pieza} from './piezas.js';
import {crearBandera} from './banderas.js';
import {escala} from './escala.js';
import {formaDe} from './diseno.js';
import {velamen, adornar} from './aparejos.js';
import {vestir} from './costados.js';
import {animal} from './animales.js';

export const esGigante = e => e.eslora > 60 || e.manga > 13 || e.cubiertas > 4 || e.mastiles > 4;
/* los gigantes y los barcos con diseño llevan el casco generado aquí; el resto, las piezas del galeón (barco.js) */
export const generado = e => esGigante(e) || !!e.diseno;

const PISO = 1.7;
const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const interp = (X, Y, x) => {
  if (x <= X[0]) return Y[0];
  for (let i = 1; i < X.length; i++) if (x <= X[i]) return Y[i - 1] + (Y[i] - Y[i - 1]) * (x - X[i - 1]) / (X[i] - X[i - 1]);
  return Y[Y.length - 1];
};

/* ============ medidas y forma ============ */
export function medidasG(e) {
  const L = e.eslora, B = e.manga, c = e.cubiertas, sy = B / 8;
  const kx = Math.max(1, Math.min(L / 30, B / 8));          // lo que se alargan proa y popa
  const hb = 1.8 + 0.07 * Math.min(L, 100) + 0.01 * Math.max(0, L - 100);
  const deckY = 1.0 + 0.04 * Math.min(L, 100) + 0.6 * c + 0.004 * Math.max(0, L - 100);
  const keelY = deckY - hb - PISO * c;
  const nP = mate(1 + Math.floor((kx - 1) / 7), 1, 8), nF = mate(1 + Math.floor((kx - 1) / 10), 1, 6);
  const forma = formaDe(e.diseno), [np, nf] = forma.niveles, pisosP = np ? nP + np - 1 : 0, pisosF = nf ? nF + nf - 1 : 0;
  const curvas = {popa: suavizar(forma.popa.ancho), proa: suavizar(forma.proa.ancho)};
  /* cada proa y popa tiene su largo; entre las dos nunca pasan de tres cuartos de la eslora */
  const a = forma.popa.largo || 1, b = forma.proa.largo || 1, cabe = Math.max(1, (4 * a + 6 * b) * kx / (0.75 * L));
  const kp = kx * a / (e.diseno ? cabe : 1), kf = kx * b / (e.diseno ? cabe : 1), lP = 4 * kp, lF = 6 * kf;
  const mastil = Math.min(250, 4 + 0.36 * Math.min(L, 100) + 0.15 * Math.max(0, L - 100) + 0.2 * Math.min(B, 100));
  return {g: true, grande: esGigante(e), forma, curvas, L, B, kx, kp, kf, sy, borda: forma.borda, H: deckY - keelY, keelY, deckY, hb, fb: hb / 3.2, fo: 1.3 / 1.1,
    n: 1, fx: 1, mastil, nP: pisosP, nF: pisosF, hp: 1.8 * pisosP, hf: 1.4 * pisosF, lP, lF, xP: -L / 2 + lP, xF: L / 2 - lF};
}
/* el contorno del galeón (NOTAS_CASCO.md): [distancia a la unión con el tramo central, fracción de la semianchura] */
/* se suavizan (curva que pasa por los puntos) para que en grande la proa no se vea a facetas */
function suavizar([X, Y]) {
  const rx = [], ry = [], m = X.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(X.length - 1, i + 1); return (Y[b] - Y[a]) / (X[b] - X[a]); });
  for (let i = 0; i < X.length - 1; i++) for (let k = 0; k < 4; k++) {
    const t = k / 4, h = X[i + 1] - X[i], t2 = t * t, t3 = t2 * t;
    rx.push(X[i] + h * t);
    ry.push(Math.min(1, (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1]));
  }
  rx.push(X[X.length - 1]); ry.push(Y[Y.length - 1]);
  return [rx, ry];
}
/* semianchura de la cara del casco (sin las molduras) a lo largo del barco; 0 donde no hay casco */
export function semiG(d, x) {
  const w = 4 * d.sy;
  if (x >= d.xP && x <= d.xF) return w;
  const {popa, proa} = d.curvas;
  if (x < d.xP) { const r = (d.xP - x) / d.kp; return r > 3.201 ? 0 : w * interp(popa[0], popa[1], r); }
  const r = (x - d.xF) / d.kf; return r > 4.501 ? 0 : w * interp(proa[0], proa[1], r);
}
/* cierre del casco hacia la quilla: fracción del ancho según la altura dentro de la bodega (0 quilla, 1 arriba) */
const FU = [0, 0.08, 0.24, 0.41, 0.58, 0.72, 1];
const cierre = (d, y) => interp(FU, d.forma.ff, (y - d.keelY) / d.hb);
export function corteG(d, x, y) {
  if (y < d.keelY || y > d.deckY + 0.05) return 0;
  if (x < d.xP) x = d.xP - (d.xP - x) / estira(d, y);         // abajo la popa es más corta
  else if (x > d.xF) x = d.xF + (x - d.xF) / estiraProa(d, y);
  return Math.max(0, semiG(d, x) * cierre(d, y) - 0.14);
}
/* ---- la forma de la popa, como la del galeón: abajo se recoge en curva hacia la quilla y arriba el espejo se echa hacia atrás ----
   `estira` = cuánto de su largo tiene la popa a cada altura (1 = entera) */
function estira(d, y) {
  const t = (y - d.keelY) / (d.deckY - d.keelY), [X, Y] = d.forma.popa.estira;
  return t >= 1 ? 1 : interp(X, Y, t);
}
function estiraProa(d, y) {
  const t = (y - d.keelY) / (d.deckY - d.keelY), p = d.forma.proa.estira;
  return !p || t >= 1 ? 1 : interp(p[0], p[1], t);
}
/* la proa: se recoge abajo y, si es lanzada, se adelanta al subir */
const curvaProa = d => !!(d.forma.proa.estira || d.forma.proa.lanza);
export function proaX(d, x, y) {
  if (x <= d.xF || !curvaProa(d)) return x;
  const r = x - d.xF, peso = Math.min(1, r / (4.5 * d.kf));
  const lanza = (d.forma.proa.lanza || 0) * mate(y - (d.deckY - PISO), 0, PISO + d.hf + 2);
  return d.xF + r * estiraProa(d, y) + lanza * peso;
}
/* la sección del tramo central: panza bajo la cubierta y borda abierta o cerrada. Es lineal entre filas, así los paneles y la piel coinciden */
export function perfil(d, y) {
  const F = d.forma;
  if (y <= d.deckY) return interp([0, 1, 2, 3, 4], [0, 1, 2, 3, 4].map(k => F.panza[Math.min(k, F.panza.length - 1)]), (d.deckY - y) / PISO);
  return 1 + F.incl * mate((y - d.deckY) / d.borda, 0, 1);
}
export const deforma = (d, x, y) => x < d.xP ? popaX(d, x, y) : proaX(d, x, y);
/* x de un punto de popa ya con su forma (y la inclinación del espejo, que crece con la altura) */
export function popaX(d, x, y) {
  if (x >= d.xP) return x;
  const r = d.xP - x, peso = Math.min(1, r / (3.2 * d.kp));
  /* la galería vuela sobre lo de abajo (como en el galeón) y el espejo sigue echándose atrás hacia arriba */
  const inclina = mate((y - (d.deckY - PISO)) / PISO, 0, 1) * d.forma.popa.vuelo +          // justo en una fila de paneles, para que no haga escalones
     Math.max(0, Math.min(y, d.deckY + d.hp + 2) - d.deckY) * d.forma.popa.inclina;
  return d.xP - r * estira(d, y) - inclina * peso;          // lineal en x: los paneles vecinos encajan sin rendijas
}
/* puntos de babor, de popa a proa */
export function babor(d) {
  const pts = [], w = 4 * d.sy, {popa, proa} = d.curvas;
  for (let i = popa[0].length - 1; i >= 0; i--) pts.push([d.xP - popa[0][i] * d.kp, w * popa[1][i]]);
  for (let i = 0; i < proa[0].length; i++) pts.push([d.xF + proa[0][i] * d.kf, w * proa[1][i]]);
  return pts;
}
/* trozo del contorno entre dos x */
const tramo = (d, a, b) => [[a, semiG(d, a)], ...babor(d).filter(p => p[0] > a + 0.01 && p[0] < b - 0.01), [b, semiG(d, b)]];
/* recorrido cerrado (o parcial): babor de popa a proa, estribor de proa a popa y el espejo de popa; el exterior queda a la izquierda de la normal t × arriba */
function recorrido(pts, popa = true, proa = false) {
  const r = [], par = (a, b, tipo) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) r.push({a, b, tipo}); };
  for (let i = 1; i < pts.length; i++) par(pts[i - 1], pts[i], 'lado');
  const u = pts[pts.length - 1];
  if (proa) par(u, [u[0], -u[1]], 'proa');
  for (let i = pts.length - 1; i > 0; i--) par([pts[i][0], -pts[i][1]], [pts[i - 1][0], -pts[i - 1][1]], 'lado');
  if (popa) par([pts[0][0], -pts[0][1]], pts[0], 'popa');
  return r;
}

/* une los tramos cortos y seguidos de una curva hasta que midan al menos un panel */
function juntar(rec) {
  const r = [];
  let ac = null;
  for (const g of rec) {
    if (ac && ac.tipo === g.tipo && ac.b[0] === g.a[0] && ac.b[1] === g.a[1] && Math.hypot(ac.b[0] - ac.a[0], ac.b[1] - ac.a[1]) < 1.8) ac = {a: ac.a, b: g.b, tipo: g.tipo};
    else { if (ac) r.push(ac); ac = {a: g.a, b: g.b, tipo: g.tipo}; }
  }
  if (ac) r.push(ac);
  return r;
}

/* ============ mástiles ============ */
/* con hasta 4 palos en una fila, los sitios y alturas del galeón (barco.js): así no saltan al cambiar de casco */
const SITIOS = [[0.52], [0.66, 0.38], [0.70, 0.52, 0.34], [0.72, 0.58, 0.45, 0.32]], ALTOS = [[1], [0.92, 1], [0.90, 1, 0.78], [0.86, 1, 0.94, 0.76]];
export function mastilesG(e, d) {
  const n = e.mastiles, filas = n <= 4 ? 1 : d.B >= 30 ? 3 : d.B >= 16 ? 2 : 1;
  const col = Math.ceil(n / filas), r = [];
  if (n <= 4) {
    SITIOS[n - 1].forEach((t, i) => {
      const x = (t - 0.5) * d.L, h = d.mastil * ALTOS[n - 1][i];
      const vecino = n === 1 ? 99 : (SITIOS[n - 1][0] - SITIOS[n - 1][1]) * d.L;
      r.push({x, z: 0, h, i, esc: ALTOS[n - 1][i], rm: mate(h * 0.028, 0.3, 5), sep: vecino, col: n, filas: 1});
    });
    return r;
  }
  const a = d.xP + d.lP * 0.1, b = d.xF + d.lF * 0.1;
  const Z = filas === 1 ? [0] : filas === 2 ? [-0.2, 0.2] : [0, -0.28, 0.28];
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / filas), f = i % filas, enCol = Math.min(filas, n - c * filas);
    const x = col === 1 ? (a + b) / 2 : b - (b - a) * c / (col - 1);        // de proa a popa
    const z = enCol === 1 && filas > 1 ? 0 : Z[f] * d.B;
    const alto = (col === 1 ? 1 : 0.82 + 0.18 * Math.sin(Math.PI * (c + 0.5) / col)) * (z ? 0.86 : 1);
    const h = d.mastil * alto;
    r.push({x, z, h, i, esc: alto, rm: mate(h * 0.028, 0.3, 5), sep: col === 1 ? 99 : (b - a) / (col - 1), col, filas});
  }
  return r;
}

export const piezasG = e => {
  const l = ['casco/casco_medio_piso', 'casco/casco_medio_borda', 'aparejo/mastil', 'aparejo/verga', 'aparejo/vela_cuadra', 'aparejo/cofa', 'aparejo/asta_bandera', 'aparejo/bauspres', 'aparejo/vela_foque', 'aparejo/obenques'];
  if (e.mascaron && e.mascaron.tipo !== 'ninguno') l.push('mascarones/mascaron_' + e.mascaron.tipo);
  for (const el of Object.values(e.elementos || {})) l.push('cubierta/' + el.t);
  return l;
};

/* ============ paneles que se repiten (ancho 2 m, hacia fuera +Z, pie en y = 0) ============ */
function paneles(colores) {
  const pal = paleta(colores), C = {
    casco: color(colores.casco), oscuro: color(colores.casco, -0.25), franjas: color(colores.franjas), baranda: color(colores.barandillas),
    adorno: color(colores.adornos), brea: new THREE.Color('#1e1812'), cristal: new THREE.Color('#7fb4c4')
  };
  /* la mitad de babor de una pieza central del galeón, llevada a z = 0 */
  const mitad = (nombre, vale) => {
    const S = new Sopa(), p = pieza(nombre), T = new Sopa();
    if (!p) return S;
    poner(T, null, nombre, new THREE.Matrix4(), pal);
    let k = 0;
    for (const q of p.partes) {
      for (let i = 0; i < q.pos.length; i += 9, k += 9) {
        const a = q.pos.subarray(i, i + 9);
        if (q.mat === 'Interior' || a[2] < 3 || a[5] < 3 || a[8] < 3 || (vale && !vale(q.mat, a))) continue;
        for (let v = 0; v < 9; v += 3) { S.p.push(T.p[k + v], T.p[k + v + 1], T.p[k + v + 2] - 4); S.c.push(T.c[k + v], T.c[k + v + 1], T.c[k + v + 2]); }
      }
    }
    return S;
  };
  const esCanonera = (m, a) => m === 'Casco_oscuro' || m === 'Fijo_Hierro' || ((m === 'Franjas' || m === 'Fijo_Brea') && Math.max(Math.abs(a[0]), Math.abs(a[3]), Math.abs(a[6])) < 0.4);
  const quad = (S, x0, x1, y0, y1, z, c) => S.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c);
  const bandas = S => { quad(S, -1, 1, 0, 1.2, 0.19, C.casco); quad(S, -1, 1, 0.84, 0.89, 0.2, C.brea); quad(S, -1, 1, 1.2, 1.36, 0.2, C.franjas); quad(S, -1, 1, 1.36, 1.7, 0.05, C.casco); return S; };
  const ventanas = (S, lejos) => {
    for (const x of [-0.5, 0.5]) {
      if (!lejos) quad(S, x - 0.32, x + 0.32, 0.45, 1.48, 0.23, C.adorno);
      quad(S, x - 0.22, x + 0.22, 0.55, 1.38, 0.25, C.cristal);
      if (!lejos) { quad(S, x - 0.02, x + 0.02, 0.55, 1.38, 0.26, C.oscuro); quad(S, x - 0.22, x + 0.22, 1.0, 1.04, 0.26, C.oscuro); }
    }
    if (!lejos) { caja(S, [0, 0.24, 0.24], [2, 0.12, 0.12], C.adorno); caja(S, [0, 1.63, 0.22], [2, 0.1, 0.1], C.adorno); }
    return S;
  };
  const lisa = () => mitad('casco/casco_medio_piso', (m, a) => !esCanonera(m, a));
  const geo = S => { const g = S.geometria(); g.computeBoundingSphere(); return g; };
  const lejosCan = bandas(new Sopa()); quad(lejosCan, -0.38, 0.38, 0.34, 1.02, 0.26, C.oscuro); quad(lejosCan, -0.31, 0.31, 1.0, 1.18, 0.34, C.franjas);
  const lejosBorda = new Sopa(); quad(lejosBorda, -1, 1, 0, 0.74, 0.04, C.casco); quad(lejosBorda, -1, 1, 0.74, 0.9, 0.1, C.franjas); quad(lejosBorda, -1, 1, 0.9, 1.3, 0.12, C.baranda);
  const borda = mitad('casco/casco_medio_borda');
  for (let i = 1; i < borda.p.length; i += 3) borda.p[i] *= 1.3 / 1.1;
  return {
    canonera: [geo(mitad('casco/casco_medio_piso')), geo(lejosCan)],
    lisa: [geo(lisa()), geo(bandas(new Sopa()))],
    ventana: [geo(ventanas(lisa())), geo(ventanas(bandas(new Sopa()), true))],
    borda: [geo(borda), geo(lejosBorda)]
  };
}

/* ============ construcción ============ */
export function construirG(e, opc, anadirElementos) {
  const d = medidasG(e), pal = paleta(e.colores), S = new Sopa(), V = new Sopa(), grupo = new THREE.Group(), banderas = [];
  const dk = d.deckY, w = 4 * d.sy;
  const C = {casco: color(e.colores.casco), oscuro: color(e.colores.casco, -0.25), franjas: color(e.colores.franjas), baranda: color(e.colores.barandillas),
    adorno: color(e.colores.adornos), cristal: new THREE.Color('#7fb4c4'), tejado: color(e.colores.barandillas, 0.06), madera: color(e.colores.madera), claro: color(e.colores.madera, 0.06), tostado: color(e.colores.madera, -0.12), luz: new THREE.Color('#ffd98a')};
  const trozos = new Map(), F = d.forma;
  const conProa = curvaProa(d), conPerfil = F.incl !== 0 || F.panza.some(v => v !== 1), bocas = [];
  /* reparte paneles de ~2 m por un recorrido, a la altura y */
  function fila(rec, y, tipoDe, altoEsc = 1, sonda = PISO, conBocas = false) {
    if (F.sinPaneles) return;
    let s0 = 0;
    for (const g of juntar(rec)) {
      const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], largo = Math.hypot(dx, dz), n = Math.max(1, Math.round(largo / 2));
      const t = new THREE.Vector3(dx / largo, 0, dz / largo), nor = new THREE.Vector3(-t.z, 0, t.x);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, x = g.a[0] + dx * u, z = g.a[1] + dz * u, tipo = tipoDe(g, i, x);
        if (!tipo) continue;
        const ex = t.clone().multiplyScalar(largo / n / 2), ey = new THREE.Vector3(0, altoEsc, 0), o = new THREE.Vector3(x, y, z), ez = nor.clone();
        if (conPerfil || x < d.xP || (conProa && x > d.xF)) {            // el panel sigue la forma del casco
          const curva = v => { v.x = deforma(d, v.x, v.y); if (conPerfil) v.z *= perfil(d, v.y); return v; };
          const p0 = curva(o.clone());
          for (const e3 of [ex, ez]) e3.copy(curva(o.clone().add(e3)).sub(p0));
          ey.copy(curva(o.clone().addScaledVector(ey, sonda)).sub(p0).divideScalar(sonda));          // ajustado al pie y a lo alto de la fila
          o.copy(p0);
        }
        const M = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(o);
        const clave = tipo + '|' + g.tipo[0] + Math.floor((s0 + largo * u) / 48) + '|' + (z > 0) + '|' + Math.floor((y + 500) / 13.6);
        let tr = trozos.get(clave);
        if (!tr) trozos.set(clave, tr = {tipo, mats: [], caja: new THREE.Box3()});
        if (conBocas && tipo === 'canonera' && bocas.length < 500) bocas.push(M);
        tr.mats.push(M); tr.caja.expandByPoint(o).expandByPoint(new THREE.Vector3(o.x, y + 1.8, z));
      }
      s0 += largo;
    }
  }

  /* ---- piel: franjas por cubierta a la vista, y bajo el agua el cierre hasta la quilla ---- */
  const contorno = recorrido(babor(d), true, true);
  const banda = (rec, y0, y1, col, f0 = 1, f1 = 1) => {
    for (const g of rec) {
      const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], l = Math.hypot(dx, dz), ox = dz / l * 0.03, oz = -dx / l * 0.03;       // un poco por dentro de los paneles
      S.quad([g.a[0] + ox, y0, g.a[1] * f0 + oz], [g.b[0] + ox, y0, g.b[1] * f0 + oz], [g.b[0] + ox, y1, g.b[1] * f1 + oz], [g.a[0] + ox, y1, g.a[1] * f1 + oz], col);
    }
  };
  const filas = e.diseno ? Math.max(1, Math.min(Math.ceil((dk + 1.5) / PISO), Math.floor((dk - d.keelY) / PISO))) : Math.ceil((dk + 1.5) / PISO);
  /* cañoneras según la familia */
  const panel = (tramoG, k, i) => tramoG.tipo === 'lado' && (F.portas === 'todas' || (F.portas === 'una' && k === 1) || (F.portas === 'pocas' && k === 1 && i % 3 === 1)) ? 'canonera' : 'lisa';
  for (let k = 1; k <= filas; k++) {
    const y = dk - PISO * k;
    banda(contorno, y, y + 1.2, C.casco); banda(contorno, y + 1.2, y + 1.36, C.franjas); banda(contorno, y + 1.36, y + PISO, C.casco);
    fila(contorno, y, (tg, i) => panel(tg, k, i), 1, PISO, k <= F.tapas);
  }
  {
    const base = dk - PISO * filas, ys = [d.keelY];
    for (let u = 1; u < FU.length; u++) { const y = d.keelY + d.hb * FU[u]; if (y < base) ys.push(y); }
    ys.push(base);
    for (let i = 1; i < ys.length; i++) banda(contorno, ys[i - 1], ys[i], C.oscuro, cierre(d, ys[i - 1]), cierre(d, ys[i]));
  }

  /* ---- suelos entablados: tiras a lo largo que siguen el contorno ---- */
  function suelo(y, x0, x1, hueco) {
    const pts = tramo(d, x0, x1), maxW = Math.max(...pts.map(p => p[1])), ancho = Math.max(0.76, d.B / 80);
    const cortes = [...new Set([...pts.map(p => p[0]), ...(hueco ? [hueco.x0, hueco.x1].filter(x => x > x0 && x < x1) : [])])].sort((a, b) => a - b);
    const n = Math.ceil(2 * maxW / ancho), paso = 2 * maxW / n;
    for (let j = 0; j < n; j++) {
      const za = -maxW + j * paso, zb = za + paso, col = j % 2 ? C.claro : C.tostado;
      for (let k = 1; k < cortes.length; k++) {
        const a = cortes[k - 1], b = cortes[k], wa = semiG(d, a + 1e-4), wb = semiG(d, b - 1e-4);
        if (hueco && a >= hueco.x0 - 1e-3 && b <= hueco.x1 + 1e-3 && zb > -hueco.z && za < hueco.z) {
          for (const [p, q] of [[za, -hueco.z], [hueco.z, zb]]) if (q > p) S.quad([a, y, p], [b, y, p], [b, y, q], [a, y, q], col);
          continue;
        }
        const c = (z, m) => mate(z, -m, m);
        if (c(za, wa) === c(zb, wa) && c(za, wb) === c(zb, wb)) continue;
        S.quad([a, y, c(za, wa)], [b, y, c(za, wb)], [b, y, c(zb, wb)], [a, y, c(zb, wa)], col);
      }
    }
  }
  suelo(dk - 0.02, d.xP - 0.55, d.xF + 0.55);
  const bordaEsc = d.borda / 1.3, sondaB = e.diseno ? 1.3 : PISO;
  fila(recorrido(tramo(d, d.xP - 0.55, d.xF + 0.55), false), dk, () => 'borda', bordaEsc, sondaB);

  /* ---- alcázar de popa y castillo de proa: pisos con ventanas, suelo arriba, borda y escaleras ---- */
  const xT = d.xP - 3.2 * d.kp, xPunta = d.xF + 4.5 * d.kf;
  function castillo(popa) {
    const niveles = popa ? d.nP : d.nF, alto = popa ? 1.8 : 1.4, frente = popa ? d.xP - 0.55 : d.xF + 0.55;
    const x0 = popa ? xT : frente, x1 = popa ? frente : xPunta, pts = tramo(d, x0, x1);
    const rec = recorrido(pts, popa, !popa), mw = semiG(d, frente);
    const muro = popa ? {a: [frente, mw], b: [frente, -mw], tipo: 'frente'} : {a: [frente, -mw], b: [frente, mw], tipo: 'frente'};
    for (let k = 0; k < niveles; k++) {
      const y = dk + alto * k, todo = [...rec, muro];
      banda(todo, y, y + alto, C.casco); banda(todo, y + alto - 0.16, y + alto, C.franjas);
      const v = F.ventanas ? 'ventana' : 'lisa';
      fila(todo, y, (g, i) => g.tipo === 'frente' ? (Math.abs(i - Math.round(mw)) < 1 ? null : i % 2 ? v : 'lisa') : popa && g.tipo === 'lado' && i % 2 ? v : 'lisa', alto / PISO);
      /* escalera del frente, metida en la cubierta alta como en el galeón */
      const paso = (popa ? 1.56 : 1.30) / 6;
      for (let s = 0; s < 6; s++) caja(S, [frente + (popa ? 0.55 - paso * (s + 0.5) : -0.55 + paso * (s + 0.5)), y + alto * (s + 1) / 12, 0], [paso, alto * (s + 1) / 6, 1.6], C.tostado);
    }
    const arriba = dk + alto * niveles;
    suelo(arriba - 0.02, x0, x1, !niveles ? null : popa ? {x0: frente - 1.01, x1: frente, z: 0.85} : {x0: frente, x1: frente + 0.75, z: 0.85});
    fila(recorrido(pts, false, !popa), arriba, () => 'borda', bordaEsc, sondaB);
    if (popa && F.popaId !== 'galeria' && semiG(d, xT) > 0.3) fila([{a: [xT, -semiG(d, xT)], b: [xT, semiG(d, xT)], tipo: 'popa'}], arriba, () => 'borda', bordaEsc, sondaB);
    if (niveles) balaustrada([muro], arriba);
    return arriba;
  }
  function balaustrada(rec, y) {
    for (const g of rec) {
      const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1], l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 0.5)), giro = -Math.atan2(dz, dx);
      for (let i = 0; i <= n; i++) {
        const x = g.a[0] + dx * i / n, z = g.a[1] + dz * i / n;
        if (Math.abs(z) > 0.9) caja(S, [x, y + 0.45, z], [0.09, 0.9, 0.09], C.baranda);
      }
      for (const lado of [-1, 1]) if (l / 2 > 0.9) caja(S, [(g.a[0] + g.b[0]) / 2, y + 0.95, lado * (l / 4 + 0.45)], [l / 2 - 0.9, 0.12, 0.16], C.adorno, giro);
    }
  }
  /* ventana de arco en el espejo (plano x): de y0 a y0+alto, con el remate en medio punto */
  function arco(x, z, y0, ancho, alto, col) {
    const r = ancho / 2, yc = y0 + alto - r;
    S.quad([x, y0, z - r], [x, y0, z + r], [x, yc, z + r], [x, yc, z - r], col);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * i / 5, b = Math.PI * (i + 1) / 5;
      S.tri([x, yc, z], [x, yc + r * Math.sin(a), z + r * Math.cos(a)], [x, yc + r * Math.sin(b), z + r * Math.cos(b)], col);
    }
  }
  const yPopa = castillo(true), yProa = castillo(false);
  /* ---- la popa: galería con balcones (galeón), ventanales sueltos u otros remates ---- */
  {
    const mw = semiG(d, xT), B2 = mw * 0.94, galeria = F.popaId === 'galeria', conVentanas = galeria || (F.ventanas && mw > 1.2);
    for (let k = 0; conVentanas && k < d.nP; k++) {
      const y = dk + 1.8 * k, n = Math.max(2, Math.round(2 * B2 / 0.7));
      if (galeria) {
      caja(S, [xT - 0.42, y + 0.06, 0], [0.8, 0.14, 2 * B2 + 0.3], C.franjas);                              // balcón
      caja(S, [xT - 0.78, y + 0.62, 0], [0.13, 0.12, 2 * B2 + 0.3], C.adorno);
      for (let i = 0; i <= n; i++) caja(S, [xT - 0.78, y + 0.34, -B2 + 2 * B2 * i / n], [0.09, 0.5, 0.09], C.adorno);
      }
      /* ventanales de arco, con su marco dorado */
      const nv = Math.max(3, Math.floor(2 * B2 * 0.92 / 1.6)), hueco = 2 * B2 * 0.92 / nv;
      for (let i = 0; i < nv; i++) {
        const z = -B2 * 0.92 + hueco * (i + 0.5), a = Math.min(1.2, hueco * 0.78);
        arco(xT - 0.24, z, y + 0.18, a, 1.42, C.adorno);
        arco(xT - 0.27, z, y + 0.27, a - 0.2, 1.23, C.cristal);
        caja(S, [xT - 0.29, y + 0.82, z], [0.04, 1.08, 0.06], C.oscuro);
        caja(S, [xT - 0.29, y + 0.95, z], [0.04, 0.06, a - 0.2], C.oscuro);
      }
      if (!galeria) continue;
      /* tejadillo de madera sobre la galería y jambas en las esquinas */
      const vuela = [[xT - 1.0, y + 1.6], [xT - 0.1, y + 1.98]], ancho = B2 + 0.25;
      S.quad([vuela[0][0], vuela[0][1], -ancho], [vuela[0][0], vuela[0][1], ancho], [vuela[1][0], vuela[1][1], ancho], [vuela[1][0], vuela[1][1], -ancho], C.tejado);
      prisma(S, [vuela[0][0], vuela[0][1], -ancho], [vuela[0][0], vuela[0][1], ancho], 0.09, 0.09, 4, C.adorno);
      for (const lado of [-1, 1]) prisma(S, [xT - 0.78, y, lado * (B2 + 0.1)], [xT - 0.95, y + 1.62, lado * (B2 + 0.1)], 0.09, 0.09, 4, C.adorno);
      for (let i = 0; i <= 8; i++) caja(S, [xT - 0.3, y - 0.14, -B2 * 0.9 + B2 * 1.8 * i / 8], [0.4, 0.28, 0.22], C.franjas);   // ménsulas
    }
    if (galeria && d.nP) {
    /* coronamiento: se arquea por el centro */
    const N = 16, alto = z => yPopa + 0.95 + Math.cos(z / mw * Math.PI / 2) * Math.min(3, 1.0 + 0.012 * d.B);
    for (let i = 0; i < N; i++) {
      const z0 = -mw + 2 * mw * i / N, z1 = -mw + 2 * mw * (i + 1) / N, x = xT - 0.05;
      S.quad([x, yPopa, z0], [x, yPopa, z1], [x, alto(z1), z1], [x, alto(z0), z0], C.casco);
      prisma(S, [x - 0.08, alto(z0), z0], [x - 0.08, alto(z1), z1], 0.14, 0.14, 4, C.adorno);
      prisma(S, [x - 0.08, (alto(z0) + yPopa) / 2, z0], [x - 0.08, (alto(z1) + yPopa) / 2, z1], 0.07, 0.07, 4, C.franjas);
    }
    for (const lado of [-1, 1]) {
      const z = lado * mw * 0.7, y = alto(z), g = mate(1 + d.B / 120, 1, 4);
      prisma(S, [xT - 0.15, y, z], [xT - 0.15, y + 0.6 * g, z], 0.07 * g, 0.07 * g, 6, C.adorno);
      prisma(S, [xT - 0.15, y + 0.6 * g, z], [xT - 0.15, y + 1.2 * g, z], 0.2 * g, 0.28 * g, 6, C.luz);
      prisma(S, [xT - 0.15, y + 1.2 * g, z], [xT - 0.15, y + 1.55 * g, z], 0.34 * g, 0.02, 6, C.adorno);
      for (let y = dk - PISO * 2; y < yPopa + 1.3; y += PISO / 4) prisma(S, [xT, y, lado * mw], [xT, Math.min(y + PISO / 4, yPopa + 1.3), lado * mw], 0.13, 0.13, 6, C.adorno);
    }
    } else if (F.popaId === 'alta') {
      const y = yPopa + 0.9 + Math.min(2.5, 0.02 * d.L);
      S.quad([xT - 0.05, yPopa, -mw], [xT - 0.05, yPopa, mw], [xT - 0.35, y, mw * 0.85], [xT - 0.35, y, -mw * 0.85], C.casco);
      prisma(S, [xT - 0.4, y, -mw * 0.85], [xT - 0.4, y, mw * 0.85], 0.16, 0.16, 4, C.adorno);
      for (const lado of [-1, 1]) prisma(S, [xT - 0.05, yPopa, lado * mw], [xT - 0.4, y, lado * mw * 0.85], 0.14, 0.14, 4, C.adorno);
    }
    /* proa: la roda y las dos molduras doradas que suben hasta el mascarón */
    const tramos = conProa ? 12 : 1, pie = Math.max(-1, d.keelY + 0.1);
    for (let i = 0; i < tramos; i++) prisma(S, [xPunta, pie + (yProa + 1.3 - pie) * i / tramos, 0], [xPunta, pie + (yProa + 1.3 - pie) * (i + 1) / tramos, 0], 0.3, 0.3, 6, C.adorno);
    const g = Math.min(d.kx, 45);
    if (F.proaId === 'galeon') for (const lado of [-1, 1]) for (const [y0, y1, r] of [[dk - 0.2, dk + 0.1, 0.11], [dk - 1.4, dk - 0.5, 0.09]]) {
      const x0 = d.xF + 2.3 * d.kf, z0 = lado * (semiG(d, x0) + 0.2);
      const medio = [xPunta + 0.15 * g, y0 - 0.25, lado * 0.45 * g];
      prisma(S, [x0, y0, z0], medio, r * Math.sqrt(g), r * Math.sqrt(g), 5, C.franjas);
      prisma(S, medio, [xPunta + 0.9 * g, y1, lado * 0.1 * g], r * Math.sqrt(g), r * Math.sqrt(g) * 0.6, 5, C.franjas);
    }
  }

  /* ---- arrufo: la borda sube hacia las puntas (drakkar, junco, goleta…) ---- */
  for (const [alto, xa, xb, base] of [[F.popa.arrufo, xT, d.xP, yPopa], [F.proa.arrufo, xPunta, d.xF, yProa]]) {
    if (!alto) continue;
    const sube = x => alto * Math.min(2.5, Math.sqrt(d.kx)) * Math.pow(mate((x - xb) / (xa - xb), 0, 1), 2), N = 12;
    for (let i = 0; i < N; i++) {
      const a = xb + (xa - xb) * i / N, b = xb + (xa - xb) * (i + 1) / N, wa = semiG(d, a), wb = semiG(d, b), y = base + d.borda - 0.06;
      for (const s of [1, -1]) {
        S.quad([a, y, s * wa], [b, y, s * wb], [b, y + sube(b), s * wb], [a, y + sube(a), s * wa], C.casco);
        prisma(S, [a, y + sube(a), s * wa], [b, y + sube(b), s * wb], 0.09, 0.09, 4, C.adorno);
      }
      if (i === N - 1) S.quad([b, y, -wb], [b, y, wb], [b, y + sube(b), wb], [b, y + sube(b), -wb], C.casco);
    }
  }
  if (F.proaId === 'espolon') {
    const y = 0.35, x = proaX(d, xPunta, y), l = mate(0.12 * d.L, 1.5, 30);
    prisma(S, [x - l, y, 0], [x + 0.2, y, 0], 0.6 * Math.sqrt(d.kx), 0.45 * Math.sqrt(d.kx), 8, C.oscuro);
    prisma(S, [x + 0.2, y, 0], [x + l, y - 0.1, 0], 0.45 * Math.sqrt(d.kx), 0.02, 8, C.baranda);
  }

  /* ---- todo lo construido hasta aquí toma la forma de la popa; después, el timón, que va por el canto de atrás ---- */
  for (let i = 0; i < S.p.length; i += 3) { S.p[i] = deforma(d, S.p[i], S.p[i + 1]); if (conPerfil) S.p[i + 2] *= perfil(d, S.p[i + 1]); }
  {
    const gr = Math.min(d.kx, 8), tope = Math.max(0.9, d.keelY + d.hb), punto = y => [popaX(d, xT, y), y, 0];
    for (let k = 0; k < 6; k++) {
      const y0 = d.keelY + 0.1 + (tope - d.keelY - 0.1) * k / 6, y1 = d.keelY + 0.1 + (tope - d.keelY - 0.1) * (k + 1) / 6;
      const a = punto(y0), b = punto(y1), c0 = 0.55 * gr * (1 - k / 9), c1 = 0.55 * gr * (1 - (k + 1) / 9);
      for (const z of [-0.07 * gr, 0.07 * gr]) S.quad([a[0] + 0.1, y0, z], [a[0] - c0, y0, z], [b[0] - c1, y1, z], [b[0] + 0.1, y1, z], C.oscuro);
      S.quad([a[0] - c0, y0, -0.07 * gr], [a[0] - c0, y0, 0.07 * gr], [b[0] - c1, y1, 0.07 * gr], [b[0] - c1, y1, -0.07 * gr], C.oscuro);
      if (k === 2 || k === 4) prisma(S, [a[0] - c0 - 0.02, y0, 0], [a[0] + 0.1, y0, 0], 0.05 * gr, 0.05 * gr, 4, C.adorno);
    }
  }

  /* ---- mástiles, vergas, velas, cofas, jarcia y banderas ---- */
  const mastiles = mastilesG(e, d), principal = mastiles.reduce((a, b) => b.h > a.h ? b : a);
  const anchoVelas = m => Math.min(m.h * 0.62, m.filas > 1 ? d.B * 0.27 : d.B * 0.98);
  /* obenques como los del galeón: a cada banda, una mesa en la borda y una escala de cuerda hasta lo alto del palo */
  const ponOb = (nodo, mat) => poner(S, V, 'aparejo/obenques', mat, pal, nodo);
  function obenques(m) {
    const {h, x, z} = m, g = mate(h / 30, 1, 4), paso = 0.42 * mate(h / 40, 1, 3), ancho = mate(0.17 * h, 0.95, 2 * g);
    const x0 = mate(x, d.xP + ancho + 0.3, d.xF - 0.3), zt = dk + 0.885 * h;
    for (const lado of [-1, 1]) {
      const abierto = m.filas > 1 ? d.B * 0.11 : Math.min(0.3 * h, d.B / 2);
      const pie = xx => {
        const borde = semiG(d, xx) - 0.05, enBorda = m.filas === 1 && abierto >= borde - 0.01;
        return new THREE.Vector3(xx, dk + (enBorda ? d.borda : 0.05), z + lado * Math.min(abierto, Math.max(0.6, borde - Math.abs(z))));
      };
      const A = pie(x0), B = pie(x0 - ancho), fuera = new THREE.Vector3(0, 0, lado);
      const mesa = A.clone().add(B).multiplyScalar(0.5);
      caja(S, [mesa.x, mesa.y - 0.06, mesa.z + lado * 0.14], [ancho + 0.5, 0.16, 0.5], C.oscuro);
      escala(ponOb, A.clone().setZ(A.z + lado * 0.2), B.clone().setZ(B.z + lado * 0.2), new THREE.Vector3(x + 0.04, zt, z + lado * m.rm * 0.7), new THREE.Vector3(x - 0.14, zt, z + lado * m.rm * 0.7), 4, fuera, true, paso, g);
    }
  }
  /* roda y codaste curvados de drakkar y barcos de roda curva */
  if (F.popaId === 'curva') voluta(xT, yPopa, -1);
  if (F.proaId === 'curva') voluta(xPunta, yProa, 1);
  function voluta(x0, y0, s) {
    const R = mate(0.13 * d.L, 1.6, 22), sube = (F[s < 0 ? 'popa' : 'proa'].arrufo || 0) * Math.min(2.5, Math.sqrt(d.kx));
    const arriba = y0 + d.borda + sube - 0.2, grosor = 0.12 + 0.035 * R;
    /* la roda (o el codaste) sube hasta el final del arrufo y de ahí se enrosca */
    for (let i = 0; i < 8; i++) {
      const y1 = y0 - 0.5 + (arriba - y0 + 0.5) * i / 8, y2 = y0 - 0.5 + (arriba - y0 + 0.5) * (i + 1) / 8;
      prisma(S, [deforma(d, x0, y1), y1, 0], [deforma(d, x0, y2), y2, 0], grosor, grosor, 6, C.adorno);
    }
    let p = [deforma(d, x0, arriba), arriba, 0];
    for (let i = 1; i <= 14; i++) {
      const u = i / 14, a = u * 4.2, r = R * (1 - 0.55 * u);
      const q = [p[0] + s * Math.sin(a) * r * 0.22, p[1] + Math.cos(a) * r * 0.22, 0];
      prisma(S, p, q, grosor * (1 - 0.6 * (u - 1 / 14)), grosor * (1 - 0.6 * u), 6, C.adorno);
      p = q;
    }
  }
  if (e.diseno) vestir({S, e, d, C, bocas, yPopa, yProa, xT, xPunta});
  const A = new Sopa();                                       // el animal va en su malla: en la vista interior se quita para ver las habitaciones
  if (F.animal) animal({S: A, e, d, C, tipo: F.animal, yPopa, yProa, xT, xPunta});
  velamen({S, V, e, d, pal, C, mastiles, principal, grupo, banderas, obenques, anchoVelas, yProa, xPunta});
  adornar({S, e, d, C, yPopa, yProa, xT, xPunta});
  const infoEl = anadirElementos(S, pal, e, d, opc);
  if (e.mascaron.tipo !== 'ninguno') {
    const esc = 1.1 * Math.min(d.kx, 45), pm = paleta(e.colores, e.mascaron.color ? {mascaron: e.mascaron.color} : {});
    poner(S, V, 'mascarones/mascaron_' + e.mascaron.tipo, matriz(proaX(d, xPunta, dk - 0.42 * esc) + 0.5 * esc, dk - 0.42 * esc, 0, 0, esc, esc, esc), pm);
  }

  const mat = {vertexColors: true, flatShading: true, side: THREE.DoubleSide};
  const piel = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial(mat));
  piel.castShadow = true; piel.receiveShadow = true;
  const vmesh = new THREE.Mesh(V.geometria(), new THREE.MeshLambertMaterial(mat));
  vmesh.castShadow = true; vmesh.receiveShadow = true; vmesh.name = 'velas';
  grupo.add(piel, vmesh);
  let bicho = null;
  if (A.p.length) {
    bicho = new THREE.Mesh(A.geometria(), new THREE.MeshLambertMaterial(mat));
    bicho.castShadow = true; bicho.receiveShadow = true; grupo.add(bicho);
  }

  /* ---- niveles de detalle ---- */
  const geos = paneles(e.colores), material = new THREE.MeshLambertMaterial(mat);
  const lista = [...trozos.values()];
  for (const t of lista) { t.centro = t.caja.getCenter(new THREE.Vector3()); t.radio = t.caja.getSize(new THREE.Vector3()).length() / 2 + 1; t.bola = new THREE.Sphere(t.centro, t.radio); t.mallas = [null, null]; t.nivel = -1; }
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), ojo = new THREE.Vector3(), esfera = new THREE.Sphere();
  function malla(t, n) {
    if (!t.mallas[n]) {
      const m = new THREE.InstancedMesh(geos[t.tipo][n], material, t.mats.length);
      t.mats.forEach((M, i) => m.setMatrixAt(i, M));
      m.castShadow = false; m.receiveShadow = true; m.frustumCulled = true; m.computeBoundingSphere();
      grupo.add(m); t.mallas[n] = m;
    }
    return t.mallas[n];
  }
  /* según la distancia y el tamaño en pantalla: cerca, panel del modelo; a media distancia, panel sencillo; lejos, solo la piel.
     Hay un tope de paneles de cada clase para que el móvil no pase de unos cientos de miles de triángulos. */
  function actualizar(camara, altoPx, movil, corteY) {
    camara.updateMatrixWorld();
    frustum.setFromProjectionMatrix(PV.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse));
    ojo.copy(camara.position);
    const k = altoPx / (2 * Math.tan(camara.fov * Math.PI / 360));
    for (const t of lista) { esfera.center.copy(t.centro); esfera.radius = t.radio; t.d = frustum.intersectsSphere(esfera) && !(corteY != null && t.caja.min.y > corteY) ? Math.max(1, t.caja.distanceToPoint(ojo)) : Infinity; }
    lista.sort((a, b) => a.d - b.d);
    let cerca = movil ? 1000 : 4000, medio = movil ? 5000 : 18000, cambio = false;
    for (const t of lista) {
      const px = 2 * k / t.d;
      let n = -1;
      if (px > 24 && cerca >= t.mats.length) { n = 0; cerca -= t.mats.length; }
      else if (px > 3 && medio >= t.mats.length) { n = 1; medio -= t.mats.length; }
      if (n === t.nivel) continue;
      if (t.nivel >= 0) t.mallas[t.nivel].visible = false;
      if (n >= 0) malla(t, n).visible = true;
      t.nivel = n; cambio = true;
    }
    return cambio;
  }
  grupo.userData = {banderas, medidas: d, elementos: infoEl, velas: vmesh, animal: bicho, actualizar, propios: geos,
    paneles: lista.reduce((a, t) => a + t.mats.length, 0), altura: Math.max(...mastiles.map(m => m.h)) + dk + 2.5,
    triangulos: (S.p.length + V.p.length + A.p.length) / 9};
  return grupo;
}
/* suelo de una cubierta interior: el contorno del casco a esa altura */
export function sueloG(S, d, y, col) {
  const k = estira(d, y + 0.6), kf = estiraProa(d, y + 0.6), f = cierre(d, y + 0.6);
  const pts = babor(d).map(([x, w]) => [x < d.xP ? d.xP - (d.xP - x) * k : x > d.xF ? d.xF + (x - d.xF) * kf : x, w]);
  for (let i = 1; i < pts.length; i++) {
    const [a, wa] = pts[i - 1], [b, wb] = pts[i];
    const p = Math.max(0, wa * f - 0.14), q = Math.max(0, wb * f - 0.14);
    S.quad([a, y, -p], [b, y, -q], [b, y, q], [a, y, p], col);
  }
}
