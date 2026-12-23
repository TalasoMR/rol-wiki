/* Aparejos, materiales y adornos de los barcos con casco generado (ver diseno.js y gigante.js).
   Lo del galeón (velas cuadras) usa las piezas propias; el resto se genera por código. */
import * as THREE from 'three';
import {color, prisma, caja, G} from './sopa.js';
import {poner, matriz} from './piezas.js';
import {crearBandera} from './banderas.js';
import {babor, semiG, proaX, deforma, perfil} from './gigante.js';

const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const azar = (i, j, k = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

/* paño entre cuatro puntos (abajo a → b, arriba d → c; en una vela triangular d = c), abombado hacia `panza`; `roto` = barco fantasma */
function pano(V, a, b, c, d, panza, col, roto, semilla, nu = 8, nv = 6) {
  const p = (u, v) => {
    const q = mezcla(mezcla(a, b, u), mezcla(d, c, u), v), k = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.7 * v));
    return [q[0] + panza[0] * k, q[1] + panza[1] * k, q[2] + panza[2] * k];
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (roto && (azar(i, j, semilla) < 0.09 || (j === 0 && azar(i, 9, semilla) < 0.6))) continue;
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    V.quad(p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1), typeof col === 'function' ? col(i, j) : col);
  }
}

export function velamen({S, V, e, d, pal, C, mastiles, principal, grupo, banderas, obenques, anchoVelas, yProa, xPunta}) {
  const dk = d.deckY, F = d.forma, tipo = F.aparejo, roto = F.material === 'fantasma';
  const lona = color(e.colores.velas), raya = color(e.colores.franjas);
  const popero = mastiles.reduce((a, b) => b.x < a.x ? b : a);
  const palo = (a, b, r0, r1 = r0) => prisma(S, a, b, r0, r1, 6, C.tostado);

  /* velas cuadras del galeón: dos o tres pisos (piezas propias; rasgadas y generadas en los barcos fantasma) */
  function cuadras(m, g) {
    const {h, x, z} = m, an = anchoVelas(m);
    const niv = h > 60 ? [[0.22, 0.45, 1.0], [0.48, 0.70, 0.86], [0.73, 0.93, 0.68]] : [[0.30, 0.635, 1.0], [0.715, 0.925, 0.78]];
    niv.forEach(([a, b, f], n) => {
      const y = dk + b * h, ancho = an * f, xv = x + m.rm + 0.1 * g;
      const panza = mate((m.sep - 1.45 * g) / (1.27 * g), 0.55, 1) * g;
      poner(S, V, 'aparejo/verga', matriz(xv, y, z, 0, g, g, (ancho + 0.7) / 6), pal);
      if (!roto) poner(S, V, 'aparejo/vela_cuadra', matriz(xv, y, z, 0, panza, (b - a) * h / 4, ancho / 6), pal);
      else pano(V, [xv, dk + a * h, z - ancho * 0.47], [xv, dk + a * h, z + ancho * 0.47], [xv, y, z + ancho / 2], [xv, y, z - ancho / 2], [Math.min(ancho * 0.14, 1.2 * panza), 0, 0], lona, true, m.i * 5 + n);
    });
  }
  /* latina: antena inclinada y vela triangular */
  function latina(m, g) {
    const {h, x, z, rm} = m, l = Math.min(h * 0.85, m.sep < 90 ? m.sep * 1.5 : h * 0.85), zz = z + rm + 0.12 * g;
    const A = [x + 0.45 * l, dk + 0.22 * h, zz], B = [x - 0.42 * l, dk + 1.04 * h, zz], Cc = [x - 0.46 * l, Math.max(dk + 0.20 * h, dk + d.hp + 0.9), zz + 0.04 * l];
    palo(A, B, 0.09 * g, 0.06 * g);
    pano(V, A, Cc, B, B, [0, 0, 0.11 * l], lona, roto, m.i + 3);
  }
  /* cangreja: botavara, pico y vela trapezoidal de popa a proa */
  function cangreja(m, g) {
    const {h, x, z, rm} = m, l = Math.min(h * 0.6, m === popero || m.sep > 90 ? h * 0.6 : m.sep * 0.92), zz = z;
    const yb = dk + Math.max(0.13 * h, d.hp + 1.1), ya = dk + 0.66 * h;
    const amura = [x - rm, yb, zz], escota = [x - rm - l, yb + 0.03 * h, zz], driza = [x - rm, ya, zz], pico = [x - rm - 0.8 * l, dk + 0.93 * h, zz];
    palo(amura, escota, 0.09 * g, 0.06 * g); palo(driza, pico, 0.08 * g, 0.05 * g);
    pano(V, amura, escota, pico, driza, [0, 0, 0.09 * l], lona, roto, m.i + 7);
    pano(V, driza, pico, [x - rm, dk + 0.99 * h, zz], [x - rm, dk + 0.99 * h, zz], [0, 0, 0.05 * l], lona, roto, m.i + 11, 5, 4);
  }
  /* junco: paños con sables, más altos por la baluma */
  function junco(m, g) {
    const {h, x, z, rm} = m, l = Math.min(h * 0.72, m.sep > 90 ? h * 0.72 : m.sep * 1.05), zz = z + rm + 0.15 * g, N = 6;
    const yb = dk + Math.max(0.16 * h, d.hp * 0.6 + 0.8);
    const proa = t => [x + 0.22 * l * (1 - 0.35 * t), yb + (dk + 0.80 * h - yb) * t, zz];
    const popa = t => [x - 0.78 * l * (1 - 0.18 * t * t), yb + 0.05 * h + (dk + 1.0 * h - yb - 0.05 * h) * t, zz];
    for (let k = 0; k < N; k++) pano(V, proa(k / N), popa(k / N), popa((k + 1) / N), proa((k + 1) / N), [0, 0, 0.035 * l], k % 2 ? lona : lona.clone().multiplyScalar(0.93), roto, m.i * 9 + k, 7, 2);
    for (let k = 0; k <= N; k++) { const a = proa(k / N), b = popa(k / N); palo([a[0], a[1], zz + 0.04], [b[0], b[1], zz + 0.04], 0.055 * g); }
  }
  /* vikingo: una vela cuadra ancha a rayas verticales */
  function vikingo(m, g) {
    const {h, x, z, rm} = m, an = Math.min(h * 0.9, d.B * 1.7, m.sep > 90 ? 1e9 : m.sep * 2), xv = x + rm + 0.1 * g, y1 = dk + 0.90 * h, y0 = dk + Math.max(0.28 * h, d.borda + 0.8);
    palo([xv, y1, z - an * 0.54], [xv, y1, z + an * 0.54], 0.1 * g);
    pano(V, [xv, y0, z - an * 0.46], [xv, y0, z + an * 0.46], [xv, y1, z + an * 0.5], [xv, y1, z - an * 0.5], [Math.min(an * 0.16, m.sep * 0.6), 0, 0], i => i % 2 ? raya : lona, roto, m.i, 10, 6);
  }
  /* sin vela: la verga con la lona aferrada */
  function aferrada(m, g, f) {
    const {h, x, z, rm} = m, an = anchoVelas(m) * f, xv = x + rm + 0.1 * g, y = dk + 0.74 * h;
    palo([xv, y, z - an / 2], [xv, y, z + an / 2], 0.09 * g);
    prisma(S, [xv + 0.14 * g, y - 0.12 * g, z - an * 0.42], [xv + 0.14 * g, y - 0.12 * g, z + an * 0.42], 0.16 * g, 0.16 * g, 6, lona);
  }

  for (const m of mastiles) {
    const {h, x, z} = m, k = m.rm / 0.25, g = Math.max(1, h / 16);
    poner(S, V, 'aparejo/mastil', matriz(x, dk, z, 0, k, h / 10, k), pal);
    if (tipo === 'latina' || (tipo === 'mixto' && m === popero && mastiles.length > 1)) latina(m, g);
    else if (tipo === 'cangreja') cangreja(m, g);
    else if (tipo === 'junco') junco(m, g);
    else if (tipo === 'vikingo') vikingo(m, g);
    else if (tipo === 'remos') aferrada(m, g, 0.8);
    else if (tipo === 'paletas') aferrada(m, g, 0.45);
    else cuadras(m, g);
    if ((tipo === 'cuadra' || tipo === 'mixto') && (g < 3 || m === principal)) poner(S, V, 'aparejo/cofa', matriz(x, dk + 0.70 * h, z, 0, g, g, g), pal);
    obenques(m);
    const hF = Math.max(1.5, h * 0.09);
    poner(S, V, 'aparejo/asta_bandera', matriz(x, dk + h - 0.02, z, 0, 1.3 * g, hF * 1.1 / 1.6, 1.3 * g), pal);
    if (banderas.length < 8 || m === principal) {
      const b = crearBandera(e.bandera, hF);
      b.malla.position.set(x, dk + h + 0.2 + hF / 2, z);
      grupo.add(b.malla); banderas.push(b);
    }
  }

  /* ---- bauprés y foque ---- */
  if (F.baupres) {
    const g = Math.min(d.kx, Math.max(1, d.mastil / 16)), bx = proaX(d, d.xF + 3.05 * d.kf, yProa), by = yProa + 0.66, INC = 18 * Math.PI / 180;
    poner(S, V, 'aparejo/bauspres', matriz(bx, by, 0, 0, g, g, g), pal);
    const pr = mastiles.reduce((a, b) => b.x > a.x ? b : a);
    const pu = [bx + Math.cos(INC) * 6.4 * g, by + Math.sin(INC) * 6.4 * g, 0], to = [pr.x, dk + 0.97 * pr.h, 0], es = [bx, by + 1.2 * g, 0];
    if (!roto) V.tri(pu, to, es, lona); else pano(V, es, pu, to, to, [0, 0, 0.3], lona, true, 41);
    prisma(S, pu, to, 0.04 * g, 0.04 * g, 3, C.baranda, false);
  }

  if (tipo === 'remos' || tipo === 'vikingo') remos(S, C, d);
  if (tipo === 'paletas') paletas(S, C, e, d, mastiles);
}

/* puntos repartidos por las dos bandas entre x0 y x1: {x, z, nx, nz} (n hacia fuera) */
export function bandas(d, x0, x1, paso) {
  const pts = babor(d), r = [];
  let largo = 0;
  for (let i = 1; i < pts.length; i++) largo += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const p = Math.max(paso, largo / 300);
  let resto = p / 2, k = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-4) continue;
    const tx = (bx - ax) / l, tz = (bz - az) / l;
    for (; resto < l; resto += p) {
      const x = ax + tx * resto, z = az + tz * resto;
      if (x >= x0 && x <= x1) { for (const s of [1, -1]) r.push({x, z: z * s, nx: -tz, nz: tx * s, tx, tz: tz * s, k, s}); k++; }
    }
    resto -= l;
  }
  return r;
}
/* cinta que sigue el casco, un poco por fuera de los paneles */
export function cinta(S, d, y, alto, col, fuera = 0.17, x0 = -1e9, x1 = 1e9) {
  const pts = babor(d);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-4 || bx < x0 || ax > x1) continue;
    const ox = -(bz - az) / l * fuera, oz = (bx - ax) / l * fuera;
    for (const s of [1, -1]) {
      const p = (x, z, yy) => [deforma(d, x + ox, yy), yy, s * (z + oz) * perfil(d, yy)];
      S.quad(p(ax, az, y), p(bx, bz, y), p(bx, bz, y + alto), p(ax, az, y + alto), col);
    }
  }
}

/* filas de remos: una o dos según lo alto que sea el casco; la galera lleva tres, al tresbolillo */
function remos(S, C, d) {
  const n = d.forma.bancos || (d.deckY > 3.2 ? 2 : 1), alto = Math.min(d.deckY - 0.6, 1.9);
  const filas = n === 1 ? [Math.max(0.55, d.deckY - 0.8)] : n === 2 ? [Math.min(d.deckY - 0.75, 1.7), 0.75] : [alto, alto * 0.66 + 0.1, alto * 0.33 + 0.1];
  filas.forEach((y, f) => {
    for (const q of bandas(d, d.xP + 0.3 + f * 0.45, d.xF - 0.3, n > 2 ? 1.35 : 1.5)) {
      const z = q.z * perfil(d, y), largo = 2.6 + 1.4 * y + (n > 2 ? (n - 1 - f) * 0.7 : 0), a = [q.x, y, z + q.nz * 0.1], b = [q.x - 0.25 * largo, -0.15, z + q.nz * largo];
      prisma(S, a, b, 0.06, 0.05, 5, C.claro);
      const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...dir), fin = [b[0] + dir[0] / l * 0.75, b[1] + dir[1] / l * 0.75, b[2] + dir[2] / l * 0.75];
      prisma(S, b, fin, 0.16, 0.13, 4, C.tostado);
      S.forma(G.cil(8), [q.x, y, z + q.nz * 0.16], [0.17, 0.08, 0.17], [Math.PI / 2, 0, 0], C.oscuro);      // tolete
    }
  });
}

function paletas(S, C, e, d, mastiles) {
  const R = mate(d.deckY * 0.95 + 0.8, 1.7, 14), y = 0.45 * R, hierro = color('#2b2f33'), x = 0;
  const ancho = mate(d.B * 0.16, 0.7, 5), N = 14;
  for (const s of [1, -1]) {
    const z0 = s * (semiG(d, x) * perfil(d, y) + 0.35), z1 = z0 + s * ancho;
    prisma(S, [x, y, z0 - s * 0.4], [x, y, z1 + s * 0.2], R * 0.09, R * 0.09, 8, hierro);
    for (const z of [z0, z1]) for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * i / N, b = 2 * Math.PI * (i + 1) / N, p = [x + R * Math.cos(a), y + R * Math.sin(a), z], q = [x + R * Math.cos(b), y + R * Math.sin(b), z];
      prisma(S, p, q, 0.04 * R, 0.04 * R, 4, C.baranda);
      prisma(S, [x, y, z], p, 0.028 * R, 0.028 * R, 4, C.tostado);
    }
    for (let i = 0; i < N; i++) {
      const a = 2 * Math.PI * (i + 0.5) / N, r0 = R * 0.78, r1 = R * 1.1, c = Math.cos(a), n = Math.sin(a);
      S.quad([x + r0 * c, y + r0 * n, z0], [x + r1 * c, y + r1 * n, z0], [x + r1 * c, y + r1 * n, z1], [x + r0 * c, y + r0 * n, z1], C.claro);
    }
    /* tambor: arco que cubre la mitad alta de la rueda */
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 8, b = Math.PI * (i + 1) / 8, r = R * 1.2;
      const p = [x + r * Math.cos(a), y + r * Math.sin(a)], q = [x + r * Math.cos(b), y + r * Math.sin(b)];
      S.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1 + s * 0.1], [p[0], p[1], z1 + s * 0.1], C.casco);
      prisma(S, [p[0], p[1], z1 + s * 0.1], [q[0], q[1], z1 + s * 0.1], 0.03 * R, 0.03 * R, 4, C.adorno);
    }
  }
  /* chimeneas, lejos de los palos */
  const h = mate(d.mastil * 0.55, 3, 40), r = mate(d.B * 0.045, 0.3, 4);
  for (const xc of [d.L * 0.08, -d.L * 0.06]) {
    let cx = xc;
    for (const m of mastiles) if (Math.abs(m.x - cx) < r + m.rm + 0.6) cx += r + m.rm + 0.8;
    prisma(S, [cx, d.deckY, 0], [cx, d.deckY + h, 0], r, r * 0.9, 10, hierro);
    for (const t of [0.72, 0.98]) prisma(S, [cx, d.deckY + h * t, 0], [cx, d.deckY + h * t + 0.25, 0], r * 1.12, r * 1.12, 10, C.franjas);
  }
}

/* ============ materiales y adornos ============ */
export function adornar({S, e, d, C, yPopa, yProa, xT, xPunta}) {
  const dk = d.deckY, F = d.forma, mat = F.material, borde = dk + d.borda, x0 = d.xP - 1.5 * d.kx, x1 = d.xF + 1.6 * d.kx;
  const P = (q, y, fuera) => [deforma(d, q.x + q.nx * fuera, y), y, (q.z + q.nz * fuera) * perfil(d, y)];
  const bola = (p, r, col) => S.forma(G.ico(), p, [r, r, r], [0, 0, 0], col);
  const faroles = (paso, luz) => {
    for (const q of bandas(d, x0, x1, paso)) {
      const a = P(q, borde - 0.05, 0.05);
      prisma(S, a, [a[0], a[1] + 0.55, a[2]], 0.04, 0.04, 5, C.baranda);
      prisma(S, [a[0], a[1] + 0.55, a[2]], [a[0], a[1] + 0.85, a[2]], 0.1, 0.13, 6, luz);
      prisma(S, [a[0], a[1] + 0.85, a[2]], [a[0], a[1] + 1.02, a[2]], 0.17, 0.01, 6, C.adorno);
    }
  };

  /* ---- materiales y calidades ---- */
  if (mat === 'hierro') {
    const h = color('#3a4249'), r = color('#aab3bb');
    for (const y of [dk - 0.35, dk - 1.95, 0.1]) if (y > d.keelY + d.hb) cinta(S, d, y, 0.3, h);
    for (const q of bandas(d, x0, x1, 2.4)) {
      prisma(S, P(q, dk + 0.1, 0.16), P(q, 0, 0.16), 0.08, 0.08, 4, h);
      for (let y = dk - 0.2; y > 0.1; y -= 0.55) bola(P(q, y, 0.26), 0.07, r);
    }
  } else if (mat === 'hueso') {
    for (const q of bandas(d, x0, x1, 2.2)) {
      let p = P(q, borde + 0.5, -0.05);
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, n = P(q, borde + 0.5 - (borde + 0.6) * t, 0.12 + 0.42 * Math.sin(Math.PI * Math.min(0.92, t)));
        prisma(S, p, n, 0.13 - 0.01 * i, 0.12 - 0.01 * i, 5, C.adorno); p = n;
      }
    }
  } else if (mat === 'coral') {
    for (const q of bandas(d, x0, x1, 1.7)) for (const y of [borde - 0.1, 0.25]) {
      const t = azar(q.k, y > 1 ? 1 : 2, q.s), a = P(q, y - t * 0.3, 0.12), col = t > 0.5 ? C.adorno : C.franjas;
      const b = [a[0] + (t - 0.5) * 0.4, a[1] + 0.45 + t * 0.35, a[2] + q.nz * 0.2];
      prisma(S, a, b, 0.11, 0.06, 5, col); bola(b, 0.09, col);
      prisma(S, mezcla(a, b, 0.45), [a[0] - 0.35 * (t + 0.3), a[1] + 0.5, a[2] + q.nz * 0.3], 0.07, 0.04, 4, col);
    }
  } else if (mat === 'hielo') {
    for (const q of bandas(d, x0, x1, 0.75)) {
      const t = azar(q.k, 3, q.s), a = P(q, dk - 0.02, 0.2);
      prisma(S, a, [a[0], a[1] - 0.3 - t * 0.8, a[2]], 0.09, 0.005, 5, C.adorno);
      if (q.k % 3 === 0) { const b = P(q, borde - 0.1, 0.02); prisma(S, b, [b[0] + (t - 0.5) * 0.4, b[1] + 0.5 + t * 0.7, b[2] + q.nz * 0.25], 0.16, 0.005, 5, C.franjas); }
    }
  } else if (mat === 'oro') {
    for (const y of [dk - 0.2, dk - 1.9]) cinta(S, d, y, 0.12, C.franjas);
    cinta(S, d, borde - 0.05, 0.14, C.adorno, 0.12);
  } else if (mat === 'marina') {
    cinta(S, d, dk - 1.15, 0.7, C.franjas);
    cinta(S, d, dk - 0.45, 0.1, C.adorno, 0.19);
    cinta(S, d, dk - 1.25, 0.1, C.adorno, 0.19);
  } else if (mat === 'tosca') {
    for (const q of bandas(d, x0, x1, 1.3)) {
      const t = azar(q.k, 5, q.s), y = dk - 0.3 - t * Math.max(0.4, dk - 0.4), l = 0.4 + t * 0.7;
      prisma(S, [deforma(d, q.x + q.nx * 0.16 - l, y), y, q.z + q.nz * 0.16], [deforma(d, q.x + q.nx * 0.16 + l, y), y + (t - 0.5) * 0.2, q.z + q.nz * 0.16], 0.07, 0.07, 4, t > 0.5 ? C.tostado : C.oscuro);
    }
  } else if (mat === 'fantasma') faroles(6, color('#8dffc0'));

  /* ---- adornos ---- */
  const hay = a => F.adornos.includes(a);
  if (hay('faroles') && mat !== 'fantasma') faroles(4, C.luz);
  if (hay('estandartes')) for (const q of bandas(d, d.xP, d.xF, 5)) {
    const col = q.k % 2 ? C.adorno : C.franjas, a = 0.55, alto = Math.min(2.2, dk - 0.2);
    const p = (du, dy) => [q.x + q.nx * 0.3 + q.tx * du, dk - dy, (q.z + q.nz * 0.3) * perfil(d, dk - dy)];
    S.quad(p(-a, -0.1), p(a, -0.1), p(a, alto * 0.75), p(-a, alto * 0.75), col);
    S.tri(p(-a, alto * 0.75), p(a, alto * 0.75), p(0, alto), col);
    bola([p(0, alto * 0.35)[0], dk - alto * 0.35, q.z + q.nz * 0.34], 0.17, C.casco);
    prisma(S, p(-a - 0.1, -0.12), p(a + 0.1, -0.12), 0.07, 0.07, 5, C.baranda);
  }
  if (hay('escudos')) for (const q of bandas(d, x0, x1, 1.05)) {
    const c = P(q, borde - 0.45, 0.24), col = q.k % 2 ? C.franjas : C.adorno, N = 10, R = 0.48;
    const borde_ = i => { const a = 2 * Math.PI * i / N; return [c[0] + q.tx * R * Math.cos(a), c[1] + R * Math.sin(a), c[2] + q.tz * R * Math.cos(a)]; };
    for (let i = 0; i < N; i++) {
      S.tri([c[0] + q.nx * 0.08, c[1], c[2] + q.nz * 0.08], borde_(i), borde_(i + 1), col);
      prisma(S, borde_(i), borde_(i + 1), 0.035, 0.035, 3, C.baranda);
    }
    bola([c[0] + q.nx * 0.1, c[1], c[2] + q.nz * 0.1], 0.11, C.oscuro);
  }
  if (hay('tallas')) {
    cinta(S, d, dk - 0.14, 0.09, C.adorno);
    for (const q of bandas(d, x0, x1, 1.6)) {
      S.forma(G.octa(), P(q, dk - 0.42, 0.2), [0.19, 0.27, 0.19], [0, 0, 0], C.adorno);
      for (const s of [-1, 1]) bola([P(q, dk - 0.3, 0.19)[0] + s * q.tx * 0.34, dk - 0.3, q.z + q.nz * 0.19 + s * q.tz * 0.34], 0.09, C.franjas);
    }
  }
  if (hay('cadenas')) {
    const hierro = color('#4b4f54'), qs = bandas(d, x0, x1, 2.6);
    for (const s of [1, -1]) {
      const lado = qs.filter(q => q.s === s);
      for (let i = 1; i < lado.length; i++) {
        let p = P(lado[i - 1], dk - 0.15, 0.26);
        for (let k = 1; k <= 7; k++) {
          const t = k / 7, n = mezcla(P(lado[i - 1], dk - 0.15, 0.26), P(lado[i], dk - 0.15, 0.26), t);
          n[1] -= 0.8 * Math.sin(Math.PI * t);
          prisma(S, p, n, 0.065, 0.065, 4, hierro); p = n;
        }
        bola(P(lado[i], dk - 0.15, 0.26), 0.15, hierro);
      }
    }
  }
  if (hay('pinchos')) {
    const h = color('#8b9299');
    for (const q of bandas(d, x0, x1, 1.3)) {
      prisma(S, P(q, dk - 0.55, 0.1), P(q, dk - 0.55, 0.85), 0.13, 0.005, 5, h);
      prisma(S, P(q, borde - 0.1, 0.02), P(q, borde + 0.55, 0.22), 0.08, 0.005, 5, h);
    }
  }
  if (hay('calaveras')) {
    const hueso = color('#e8e0cc'), negro = color('#141414');
    for (const q of bandas(d, x0, x1, 3.4)) {
      const c = P(q, dk - 0.55, 0.3);
      S.forma(G.ico1(), c, [0.3, 0.3, 0.3], [0, 0, 0], hueso);
      caja(S, [c[0] + q.nx * 0.08, c[1] - 0.29, c[2] + q.nz * 0.08], [0.24, 0.16, 0.24], hueso);
      for (const s of [-1, 1]) bola([c[0] + q.nx * 0.26 + s * q.tx * 0.12, c[1] + 0.02, c[2] + q.nz * 0.26 + s * q.tz * 0.12], 0.085, negro);
    }
  }
  if (hay('conchas')) for (const q of bandas(d, x0, x1, 2.4)) {
    const c = P(q, dk - 1.0, 0.22), col = q.k % 2 ? color('#f4c6b0') : color('#f7ead8'), N = 7, R = 0.55;
    const p = i => { const a = Math.PI * i / N, r = R * (i % 1 ? 1.1 : 0.94); return [c[0] + q.tx * r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + q.tz * r * Math.cos(a)]; };
    for (let i = 0; i < N; i++) {
      const col2 = i % 2 ? col : col.clone().multiplyScalar(0.85), m = [c[0] + q.nx * 0.14, c[1] + 0.1, c[2] + q.nz * 0.14];
      S.tri(m, p(i), p(i + 0.5), col2); S.tri(m, p(i + 0.5), p(i + 1), col2); S.tri(c, p(i), m, col2);
    }
  }
}
