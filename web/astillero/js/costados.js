/* El tramo central de cada familia: tablazón y cintones, cañoneras abiertas y remates propios. Todo por código, sobre el contorno del casco. */
import * as THREE from 'three';
import {color, prisma, caja, G} from './sopa.js';
import {semiG, deforma, perfil} from './gigante.js';
import {bandas, cinta} from './aparejos.js';

const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const azar = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export function vestir({S, e, d, C, bocas, yPopa, yProa, xT, xPunta}) {
  const F = d.forma, dk = d.deckY, borde = dk + d.borda, x0 = d.xP - 1.2 * d.kp, x1 = d.xF + 1.4 * d.kf;
  const hierro = color('#3a3f45'), lona = color(e.colores.velas);
  const P = (q, y, fuera) => [deforma(d, q.x + q.nx * fuera, y), y, (q.z + q.nz * fuera) * perfil(d, y)];
  const bola = (p, r, col) => S.forma(G.ico(), p, [r, r, r], [0, 0, 0], col);
  const palo = (a, b, r, col, n = 5) => prisma(S, a, b, r, r, n, col);
  /* listón que sobresale: cara de fuera y cara de arriba */
  const liston = (y, alto, fuera, col) => {
    cinta(S, d, y, alto, col, fuera);
    cinta(S, d, y + alto, 0.001, col, fuera);
    const paso = bandas(d, x0, x1, 0.9);
    for (const q of paso) S.quad(P({...q, x: q.x - q.tx * 0.5, z: q.z - q.tz * 0.5}, y + alto, 0.05), P({...q, x: q.x + q.tx * 0.5, z: q.z + q.tz * 0.5}, y + alto, 0.05),
      P({...q, x: q.x + q.tx * 0.5, z: q.z + q.tz * 0.5}, y + alto, fuera), P({...q, x: q.x - q.tx * 0.5, z: q.z - q.tz * 0.5}, y + alto, fuera), col);
  };
  /* barandilla encima de la borda */
  const barandilla = (alto, paso, col, pomo) => {
    const qs = bandas(d, d.xP, d.xF, paso);
    for (const s of [1, -1]) {
      const lado = qs.filter(q => q.s === s);
      lado.forEach((q, i) => {
        palo(P(q, borde - 0.05, 0.03), P(q, borde + alto, 0.03), 0.045, col);
        if (pomo) bola(P(q, borde + alto + 0.06, 0.03), 0.08, pomo);
        if (i) palo(P(lado[i - 1], borde + alto, 0.03), P(q, borde + alto, 0.03), 0.05, col);
      });
    }
  };
  const tabla = a => F.tabla.includes(a), deco = a => F.deco.includes(a);

  /* ---- tablazón ---- */
  if (tabla('friso')) { liston(dk - 0.24, 0.1, 0.24, C.adorno); }
  if (tabla('cintones')) for (const y of [dk - 0.55, dk - 1.75]) if (y > 0) liston(y, 0.3, 0.36, C.oscuro);
  if (tabla('tingladillo')) for (let y = dk - 0.32, i = 0; y > 0.05; y -= 0.36, i++) liston(y, 0.09, 0.27, i % 2 ? C.casco : C.oscuro);
  if (tabla('defensas')) for (const q of bandas(d, x0, x1, 2.8)) { palo(P(q, dk + 0.2, 0.3), P(q, 0.05, 0.3), 0.13, C.tostado, 6); }
  if (tabla('costillas')) for (const q of bandas(d, x0, x1, 2.2)) { palo(P(q, borde, 0.24), P(q, dk - 0.55, 0.36), 0.11, C.oscuro, 4); palo(P(q, dk - 0.55, 0.36), P(q, 0, 0.26), 0.11, C.oscuro, 4); }
  if (tabla('franja') || tabla('franja2')) {
    const col = e.colores.franjas.toLowerCase() === e.colores.casco.toLowerCase() ? C.adorno : C.franjas;
    cinta(S, d, dk - 1.45, 0.55, col, 0.24);
    if (tabla('franja2') && dk > 2.6) cinta(S, d, dk - 3.15, 0.55, col, 0.24);
  }
  if (tabla('ajedrez')) for (const q of bandas(d, x0, x1, 1.0)) if (q.k % 2 === 0) caja(S, P(q, dk - 0.45, 0.25), [0.45, 0.34, 0.1], C.oscuro, -Math.atan2(q.tz, q.tx));
  if (tabla('linea')) { cinta(S, d, 0.32, 0.16, color('#efe9da'), 0.24); cinta(S, d, 0.1, 0.22, C.franjas, 0.23); }
  if (tabla('travesanos')) {
    for (const y of [dk - 0.2, dk - 1.15, dk - 2.1]) if (y > -0.2) liston(y, 0.24, 0.42, C.tostado);
    for (const q of bandas(d, x0, x1, 1.9)) caja(S, P(q, dk - 0.55, 0.42), [0.28, 0.28, 0.55], C.claro, -Math.atan2(q.tz, q.tx));
  }
  if (tabla('cosida')) for (let y = dk - 0.45, f = 0; y > 0.1; y -= 0.6, f++) {
    cinta(S, d, y, 0.05, C.oscuro, 0.22);
    for (const q of bandas(d, x0 + (f % 2) * 0.3, x1, 0.65)) palo(P({...q, x: q.x - q.tx * 0.14}, y - 0.13, 0.24), P({...q, x: q.x + q.tx * 0.14}, y + 0.18, 0.24), 0.028, C.claro, 3);
  }
  if (tabla('apostis')) {
    const y = Math.max(0.8, dk - 0.45);
    liston(y, 0.2, 0.85, C.tostado);
    for (const q of bandas(d, d.xP, d.xF, 1.8)) palo(P(q, y - 0.55, 0.1), P(q, y, 0.8), 0.08, C.oscuro);
  }
  if (tabla('neumaticos')) for (const q of bandas(d, x0, x1, 2.3)) {
    const c = P(q, Math.max(0.35, dk - 0.75), 0.42);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2, p = t => [c[0] + q.tx * 0.42 * Math.cos(t), c[1] + 0.42 * Math.sin(t), c[2] + q.tz * 0.42 * Math.cos(t)];
      palo(p(a), p(b), 0.14, color('#1c1c1e'), 6);
    }
    palo(c, P(q, dk + 0.1, 0.1), 0.03, C.claro, 3);
  }
  /* balsa: troncos apilados, atados, con las puntas asomando */
  if (tabla('troncos')) {
    let fila = 0;
    for (let y = dk - 0.28; y > -0.6 && fila < 14; y -= 0.56, fila++) {
      const qs = bandas(d, -1e9, 1e9, 2.4);
      for (const s of [1, -1]) {
        const lado = qs.filter(q => q.s === s);
        for (let i = 1; i < lado.length; i++) palo(P(lado[i - 1], y, 0.12), P(lado[i], y, 0.12), 0.3 + 0.03 * azar(i, fila), (i + fila) % 3 ? C.casco : C.tostado, 7);
      }
      for (const x of [d.xP - 3.2 * d.kp, d.xF + 4.5 * d.kf]) {
        const w = semiG(d, mate(x, d.xP - 3.1 * d.kp, d.xF + 4.4 * d.kf)) + 0.45;
        palo([x, y, -w], [x, y, w], 0.29, fila % 2 ? C.casco : C.tostado, 7);
        for (const z of [-w, w]) bola([x, y, z], 0.24, C.claro);
      }
    }
  }
  if (deco('cuerdas')) {
    for (const q of bandas(d, x0, x1, 2.4)) for (let y = dk; y > -0.2; y -= 0.56) palo(P({...q, x: q.x - q.tx * 0.12}, y, 0.45), P({...q, x: q.x + q.tx * 0.12}, y - 0.56, 0.45), 0.05, C.claro, 4);
    barandilla(0.05, 2.2, C.tostado, C.claro);
    for (const q of bandas(d, d.xP, d.xF, 2.2)) palo(P(q, borde - 0.7, 0.03), P(q, borde, 0.03), 0.09, C.casco);
  }

  /* ---- cañoneras abiertas: la tapa levantada y la boca del cañón (M es la matriz del panel) ---- */
  const v = new THREE.Vector3();
  for (const M of bocas) {
    const L = (x, y, z) => v.set(x, y, z).applyMatrix4(M).toArray();
    S.quad(L(-0.36, 1.12, 0.3), L(0.36, 1.12, 0.3), L(0.36, 1.45, 0.82), L(-0.36, 1.45, 0.82), C.franjas);
    S.quad(L(-0.3, 1.14, 0.33), L(0.3, 1.14, 0.33), L(0.3, 1.41, 0.76), L(-0.3, 1.41, 0.76), C.oscuro);
    prisma(S, L(0, 0.68, 0.24), L(0, 0.68, 0.98), 0.14, 0.11, 8, hierro);
    prisma(S, L(0, 0.68, 0.96), L(0, 0.68, 1.06), 0.14, 0.14, 8, color('#1b1d20'));
  }

  /* ---- remates propios ---- */
  if (deco('barandilla')) barandilla(0.5, 1.2, C.baranda, C.adorno);
  if (deco('postes')) barandilla(0.55, 2.0, C.tostado, null);
  if (deco('celosia')) {
    barandilla(0.55, 0.8, C.adorno, null);
    const qs = bandas(d, d.xP, d.xF, 0.8);
    for (const s of [1, -1]) { const l = qs.filter(q => q.s === s); for (let i = 1; i < l.length; i++) { palo(P(l[i - 1], borde, 0.03), P(l[i], borde + 0.55, 0.03), 0.028, C.adorno, 3); palo(P(l[i - 1], borde + 0.55, 0.03), P(l[i], borde, 0.03), 0.028, C.adorno, 3); } }
  }
  if (deco('arcos')) {
    const qs = bandas(d, d.xP, d.xF, 1.1);
    for (const s of [1, -1]) {
      const l = qs.filter(q => q.s === s);
      l.forEach((q, i) => {
        palo(P(q, borde - 0.05, 0.04), P(q, borde + 0.32, 0.04), 0.05, C.adorno);
        if (!i) return;
        let p = P(l[i - 1], borde + 0.32, 0.04);
        for (let k = 1; k <= 5; k++) { const a = P(l[i - 1], borde + 0.32, 0.04), b = P(q, borde + 0.32, 0.04), n = [a[0] + (b[0] - a[0]) * k / 5, a[1] + 0.3 * Math.sin(Math.PI * k / 5), a[2] + (b[2] - a[2]) * k / 5]; palo(p, n, 0.045, C.adorno, 4); p = n; }
      });
    }
  }
  if (deco('hamacas')) {
    const qs = bandas(d, d.xP, d.xF, 1.15);
    for (const s of [1, -1]) {
      for (const q of qs.filter(q => q.s === s)) {
        const a = P({...q, x: q.x - q.tx * 0.5, z: q.z - q.tz * 0.5}, borde + 0.16, -0.05), b = P({...q, x: q.x + q.tx * 0.5, z: q.z + q.tz * 0.5}, borde + 0.16, -0.05);
        prisma(S, a, b, 0.19, 0.19, 6, lona);
        palo(P(q, borde - 0.1, 0.12), P(q, borde + 0.42, 0.12), 0.035, hierro, 4);
      }
    }
  }
  if (deco('pavesada')) for (const [x, y, popa] of [[d.xP, yPopa, true], [d.xF, yProa, false]]) {
    for (const q of bandas(d, popa ? x - 3 * d.kp : x + 0.6, popa ? x - 0.6 : x + 3 * d.kf, 0.9)) {
      const c = P(q, y + d.borda * 0.5, 0.26), col = q.k % 2 ? C.franjas : C.adorno;
      caja(S, c, [0.62, 0.72, 0.1], col, -Math.atan2(q.tz, q.tx));
      bola(P(q, y + d.borda * 0.5, 0.34), 0.11, C.oscuro);
    }
  }
  if (deco('ojo')) for (const s of [1, -1]) {
    const x = d.xF + 1.5 * d.kf, y = dk - 0.55, r = mate(0.07 * d.B, 0.42, 8), z = s * (semiG(d, x) * perfil(d, y) + 0.34), xx = deforma(d, x, y);
    S.forma(G.ico1(), [xx, y, z], [r * 1.5, r, r * 0.35], [0, s * 0.45, 0], color('#f4efe2'));
    S.forma(G.ico1(), [xx + 0.3 * r, y, z + s * r * 0.3], [r * 0.55, r * 0.6, r * 0.25], [0, s * 0.45, 0], color('#111111'));
    palo([xx - r * 1.8, y + r * 1.1, z], [xx + r * 1.6, y + r * 1.5, z - s * r * 0.5], r * 0.16, C.franjas);
  }
  if (deco('farolillos')) for (const q of bandas(d, d.xP, d.xF, 3.2)) {
    const a = P(q, borde + 0.55, 0.25);
    palo(P(q, borde - 0.1, 0.02), [a[0], a[1] + 0.2, a[2]], 0.035, C.oscuro, 4);
    S.forma(G.ico1(), [a[0], a[1] - 0.14, a[2]], [0.23, 0.28, 0.23], [0, 0, 0], color('#d7392e'));
    bola([a[0], a[1] - 0.46, a[2]], 0.07, C.adorno);
  }
  if (deco('ancla')) for (const s of [1, -1]) {
    const x = d.xF + 1.7 * d.kf, y = dk - 0.2, g = mate(d.B / 8, 1, 6), z = s * (semiG(d, x) * perfil(d, y) + 0.42), xx = deforma(d, x, y);
    palo([xx, y + 0.5 * g, z - s * 0.3], [xx, y, z], 0.04 * g, C.claro, 4);
    palo([xx, y, z], [xx, y - 1.3 * g, z], 0.1 * g, hierro, 6);
    palo([xx - 0.35 * g, y - 0.12 * g, z], [xx + 0.35 * g, y - 0.12 * g, z], 0.07 * g, C.tostado, 6);
    for (const l of [-1, 1]) { palo([xx, y - 1.3 * g, z], [xx + l * 0.5 * g, y - 0.95 * g, z], 0.09 * g, hierro); prisma(S, [xx + l * 0.5 * g, y - 0.95 * g, z], [xx + l * 0.62 * g, y - 0.66 * g, z], 0.14 * g, 0.005, 4, hierro); }
  }
  /* toldo de popa: cuatro postes y la lona a dos aguas */
  if (deco('toldo')) {
    const a = d.xP - 0.6 * d.kp, b = d.xP + mate(0.12 * d.L, 2, 30), y = yPopa + 2.3, w = semiG(d, d.xP) * 0.82;
    for (const x of [a, b]) for (const s of [1, -1]) palo([x, yPopa - 0.05, s * w], [x, y, s * w], 0.07, C.adorno);
    for (const s of [1, -1]) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n;
        S.quad([p, y, s * w], [q, y, s * w], [q, y + 0.55, 0], [p, y + 0.55, 0], i % 2 ? C.franjas : lona);
      }
      palo([a, y, s * w], [b, y, s * w], 0.06, C.adorno);
    }
  }
  /* caseta del puente con ventanas y tejado (barcos de ruedas) */
  if (deco('caseta')) {
    const x = d.xF - mate(0.12 * d.L, 2, 25), w = mate(d.B * 0.26, 1.1, 20), largo = mate(d.L * 0.09, 1.8, 24), y = dk;
    caja(S, [x, y + 0.95, 0], [largo, 1.9, 2 * w], C.claro);
    caja(S, [x, y + 2.0, 0], [largo + 0.4, 0.2, 2 * w + 0.4], C.franjas);
    for (let z = -w + 0.45; z <= w - 0.4; z += 0.8) for (const xx of [x - largo / 2 - 0.02, x + largo / 2 + 0.02]) caja(S, [xx, y + 1.25, z], [0.06, 0.6, 0.45], C.cristal);
    for (let xx = x - largo / 2 + 0.45; xx <= x + largo / 2 - 0.4; xx += 0.8) for (const s of [-1, 1]) caja(S, [xx, y + 1.25, s * (w + 0.02)], [0.45, 0.6, 0.06], C.cristal);
  }
  /* cajas y fardos a la vista (barcaza) */
  if (deco('carga')) {
    const n = Math.min(24, Math.floor((d.xF - d.xP) / 2.6)), w = semiG(d, 0) - 0.8;
    for (let i = 0; i < n; i++) for (const s of [1, -1]) {
      const x = d.xP + (d.xF - d.xP) * (i + 0.5) / n, t = azar(i, s + 2);
      if (t < 0.45) continue;
      const l = 0.7 + 0.5 * t;
      caja(S, [x, dk + l / 2, s * (w - 0.35)], [l, l, l], t > 0.75 ? C.tostado : C.claro, t);
      caja(S, [x, dk + l / 2, s * (w - 0.35)], [l * 1.03, 0.1, l * 1.03], C.oscuro, t);
    }
  }
}
