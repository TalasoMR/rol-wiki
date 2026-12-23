/* Barcos con forma de animal (diseños propios): la cabeza sobre la proa, la cola en la popa y la piel en los costados.
   Con un material especial (hierro, hueso, hielo, oro…) el animal toma los colores del barco; con madera o pintura normal, los suyos. */
import {color, prisma, G} from './sopa.js';
import {popaX, deforma, perfil, semiG} from './gigante.js';
import {bandas} from './aparejos.js';

const mate = (x, a, b) => Math.min(b, Math.max(a, x));
const PIELES = {
  cordero: ['#f4f0e6', '#e3c9a6', '#8a6a44'], leon: ['#e4a52f', '#b4561c', '#f3d79a'], ballena: ['#3f6f9e', '#cfe0ea', '#2c5075'],
  serpiente: ['#3f8f5a', '#e8d36a', '#2a6340'], tortuga: ['#6f9a3e', '#c9a95a', '#4a6b2a'], cisne: ['#fbfbf7', '#f08a24', '#e4e6ea'],
  tiburon: ['#6d8494', '#e8eef2', '#50646f'], pulpo: ['#b4488f', '#f3b0d2', '#7f2f66']
};

export function animal({S, e, d, C, tipo, yPopa, yProa, xT, xPunta}) {
  const dk = d.deckY, m = d.forma.material;
  const natural = ['normal', 'noble', 'tosca', 'marina'].includes(m);
  const [c1, c2, c3] = natural ? PIELES[tipo].map(h => color(h)) : [C.adorno, C.franjas, C.baranda];
  const blanco = color('#fbf8ee'), negro = color('#121212'), rojo = color('#c2403a');
  const s = mate(0.27 * d.B, 1.5, 40);                                        // tamaño de la cabeza
  const xF = deforma(d, xPunta, yProa), yB = yProa + d.borda;               // lo alto de la roda
  const xA = popaX(d, xT, yPopa), yA = yPopa + d.borda * 0.5;                 // el canto de popa
  const elip = (p, r, col, rot = [0, 0, 0]) => S.forma(G.ico1(), p, r, rot, col);
  const bola = (p, r, col) => elip(p, [r, r, r], col);
  const tubo = (a, b, r0, r1, col, n = 7) => prisma(S, a, b, r0, r1, n, col);
  const punta = (a, b, r, col, n = 5) => prisma(S, a, b, r, 0.004, n, col);
  /* curva de Bézier cúbica con grosor que cambia */
  const curva = (p0, p1, p2, p3, r0, r1, col, N = 14, aro) => {
    const en = t => [0, 1, 2].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t * t * p2[k] + t ** 3 * p3[k]);
    let a = p0;
    for (let i = 1; i <= N; i++) {
      const b = en(i / N), ra = r0 + (r1 - r0) * (i - 1) / N, rb = r0 + (r1 - r0) * i / N;
      tubo(a, b, ra, rb, col);
      if (aro) aro(a, b, ra, i);
      a = b;
    }
  };
  const ojos = (x, y, z, r, iris = negro) => { for (const l of [-1, 1]) { bola([x, y, l * z], r, blanco); bola([x + r * 0.55, y, l * (z + r * 0.45)], r * 0.55, iris); bola([x + r * 0.95, y + r * 0.22, l * (z + r * 0.62)], r * 0.14, blanco); } };
  /* aleta plana (triángulo grueso) */
  const aleta = (a, b, c, col, g = 0.12) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map(x => x / l * g / 2);
    const [a1, b1, c1_] = [a, b, c].map(p => p.map((x, k) => x + n[k])), [a2, b2, c2_] = [a, b, c].map(p => p.map((x, k) => x - n[k]));
    S.tri(a1, b1, c1_, col); S.tri(a2, c2_, b2, col); S.quad(a1, a2, b2, b1, col); S.quad(b1, b2, c2_, c1_, col); S.quad(c1_, c2_, a2, a1, col);
  };
  const costado = (q, y, fuera) => [deforma(d, q.x + q.nx * fuera, y), y, (q.z + q.nz * fuera) * perfil(d, y)];
  const lados = paso => bandas(d, d.xP - d.kp, d.xF + d.kf, paso);
  const cuello = (h, r, col) => curva([xF - 1.3 * s, yProa - 0.6, 0], [xF - 0.1 * s, yProa, 0], [h[0] - 0.9 * s, h[1] - 0.6 * s, 0], [h[0] - 0.3 * s, h[1] - 0.1 * s, 0], r, r * 0.85, col, 10);

  if (tipo === 'cordero') {
    const h = [xF + 0.2 * s, yB + 0.75 * s, 0];
    cuello(h, 0.55 * s, c1);
    elip(h, [0.75 * s, 0.68 * s, 0.6 * s], c2);
    elip([h[0] + 0.6 * s, h[1] - 0.22 * s, 0], [0.42 * s, 0.36 * s, 0.38 * s], c2);
    for (const l of [-1, 1]) {
      bola([h[0] + 1.0 * s, h[1] - 0.2 * s, l * 0.13 * s], 0.06 * s, negro);
      elip([h[0] - 0.1 * s, h[1] + 0.02 * s, l * 0.85 * s], [0.2 * s, 0.14 * s, 0.38 * s], c2, [l * 0.35, 0, 0]);
      /* cuerno enroscado */
      let p = [h[0] - 0.05 * s, h[1] + 0.52 * s, l * 0.42 * s];
      for (let i = 1; i <= 16; i++) {
        const a = i / 16 * 7.2, r = 0.62 * s * (1 - i / 24), q = [h[0] - 0.05 * s - Math.sin(a) * r, h[1] + 0.05 * s + Math.cos(a) * r * 0.85, l * (0.62 + 0.3 * i / 16) * s];
        tubo(p, q, 0.19 * s * (1 - i / 22), 0.19 * s * (1 - (i + 1) / 22), c3, 6); p = q;
      }
    }
    ojos(h[0] + 0.55 * s, h[1] + 0.12 * s, 0.4 * s, 0.14 * s);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.25 + 0.3 * (i % 3) / 2;
      bola([h[0] - 0.35 * s + 0.4 * s * Math.cos(a) * r * 1.6, h[1] + 0.52 * s + 0.16 * s * Math.sin(i), 0.7 * s * Math.sin(a) * r * 1.5], 0.3 * s, c1);
    }
    for (const q of lados(1.0)) { bola(costado(q, dk + d.borda * 0.55, 0.15), 0.5 + 0.1 * (q.k % 2), c1); bola(costado({...q, x: q.x + 0.5}, dk - 0.15, 0.12), 0.42, c1); }
    for (let i = 0; i < 9; i++) bola([xA - 0.3 * s + 0.2 * s * Math.cos(i * 2.2), yA + 0.3 * s * Math.sin(i * 1.7), 0.35 * s * Math.sin(i * 2.2)], 0.3 * s, c1);
  }

  if (tipo === 'leon') {
    const h = [xF + 0.35 * s, yB + 0.85 * s, 0];
    cuello(h, 0.6 * s, c1);
    elip(h, [0.7 * s, 0.75 * s, 0.72 * s], c1);
    for (const [n, r, dx, largo, col] of [[18, 0.72, -0.05, 0.75, c2], [15, 0.6, -0.35, 0.95, color(natural ? '#8c3d12' : '#555555')]]) for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, y = Math.cos(a), z = Math.sin(a);
      prisma(S, [h[0] + dx * s, h[1] + y * r * s, z * r * s], [h[0] + (dx - 0.45) * s, h[1] + y * (r + largo) * s, z * (r + largo) * s], 0.27 * s, 0.004, 4, col);
    }
    elip([h[0] + 0.62 * s, h[1] - 0.24 * s, 0], [0.36 * s, 0.3 * s, 0.46 * s], c3);
    elip([h[0] + 0.95 * s, h[1] - 0.05 * s, 0], [0.13 * s, 0.11 * s, 0.17 * s], negro);
    elip([h[0] + 0.55 * s, h[1] - 0.62 * s, 0], [0.34 * s, 0.14 * s, 0.34 * s], c3, [0, 0, -0.25]);
    for (const l of [-1, 1]) {
      punta([h[0] + 0.83 * s, h[1] - 0.45 * s, l * 0.22 * s], [h[0] + 0.86 * s, h[1] - 0.68 * s, l * 0.22 * s], 0.065 * s, blanco);
      elip([h[0] - 0.02 * s, h[1] + 0.72 * s, l * 0.55 * s], [0.14 * s, 0.24 * s, 0.22 * s], c1);
      /* zarpas sobre la proa */
      const p = [xF - 0.6 * s, dk - 0.55, l * (semiG(d, d.xF + 1.5 * d.kf) * 0.75 + 0.5 * s)];
      curva([xF - 2.0 * s, dk - 0.2, p[2] * 0.95], [xF - 1.5 * s, dk + 0.1, p[2]], [xF - 1.0 * s, dk - 0.4, p[2]], p, 0.3 * s, 0.28 * s, c1, 6);
      elip(p, [0.45 * s, 0.3 * s, 0.34 * s], c1);
      for (const k of [-1, 0, 1]) punta([p[0] + 0.4 * s, p[1] - 0.1 * s, p[2] + k * 0.18 * s], [p[0] + 0.65 * s, p[1] - 0.28 * s, p[2] + k * 0.2 * s], 0.06 * s, blanco);
    }
    ojos(h[0] + 0.55 * s, h[1] + 0.14 * s, 0.36 * s, 0.14 * s, color('#5a3208'));
    curva([xA, yPopa - 0.8, 0], [xA - 2.2 * s, yPopa - 0.6, 0], [xA - 1.8 * s, yA + 1.6 * s, 0], [xA - 0.7 * s, yA + 2.0 * s, 0], 0.2 * s, 0.13 * s, c1);
    for (let i = 0; i < 7; i++) elip([xA - 0.55 * s + 0.12 * s * Math.cos(i * 2), yA + 2.05 * s + 0.14 * s * Math.sin(i * 2), 0.1 * s * Math.sin(i)], [0.34 * s, 0.24 * s, 0.24 * s], c2);
  }

  if (tipo === 'ballena') {
    const c = [xF - 0.55 * s, dk - 0.15 * s, 0], w = semiG(d, d.xF + d.kf * 1.2) * perfil(d, dk - 1);
    elip(c, [1.7 * s, 1.35 * s, Math.max(1.05 * s, w * 0.92)], c1);
    elip([c[0] + 0.25 * s, c[1] - 0.75 * s, 0], [1.45 * s, 0.7 * s, Math.max(0.95 * s, w * 0.86)], c2);
    const z = Math.max(1.05 * s, w * 0.92);
    ojos(c[0] + 0.75 * s, c[1] + 0.3 * s, z * 0.82, 0.22 * s);
    for (const l of [-1, 1]) {
      curva([c[0] + 1.6 * s, c[1] - 0.1 * s, l * z * 0.25], [c[0] + 1.3 * s, c[1] - 0.3 * s, l * z * 0.85], [c[0] + 0.4 * s, c[1] - 0.2 * s, l * z * 1.05], [c[0] - 0.6 * s, c[1] - 0.05 * s, l * z * 0.98], 0.07 * s, 0.05 * s, c3, 9);
      aleta([0.8 * s, 0.35, l * (semiG(d, 0.8 * s) * perfil(d, 0.3) - 0.2)], [-1.2 * s, 0.35, l * (semiG(d, 0) * perfil(d, 0.3) - 0.2)], [-1.6 * s, -0.5, l * (semiG(d, 0) + 2.0 * s)], c1, 0.2 * s);
    }
    /* surtidor */
    const top = [c[0] + 0.3 * s, c[1] + 1.3 * s, 0], agua = color('#bfe6f6');
    tubo(top, [top[0], top[1] + 1.1 * s, 0], 0.13 * s, 0.09 * s, agua);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; curva([top[0], top[1] + 1.1 * s, 0], [top[0] + 0.3 * s * Math.cos(a), top[1] + 1.7 * s, 0.3 * s * Math.sin(a)], [top[0] + 0.6 * s * Math.cos(a), top[1] + 1.7 * s, 0.6 * s * Math.sin(a)], [top[0] + 0.85 * s * Math.cos(a), top[1] + 1.05 * s, 0.85 * s * Math.sin(a)], 0.08 * s, 0.03 * s, agua, 5); }
    /* cola */
    const b = [xA - 1.6 * s, yA + 1.2 * s, 0];
    curva([xA + 0.4, dk - 0.6, 0], [xA - 1.2 * s, dk - 0.4, 0], [xA - 1.5 * s, yA, 0], b, 0.55 * s, 0.22 * s, c1, 10);
    for (const l of [-1, 1]) aleta(b, [b[0] - 0.2 * s, b[1] + 0.95 * s, l * 1.7 * s], [b[0] - 0.9 * s, b[1] + 0.5 * s, l * 1.2 * s], c1, 0.2 * s);
    for (const q of lados(1.6)) elip(costado(q, dk - 0.9, 0.1), [0.75, 0.28, 0.12], c2, [0, -Math.atan2(q.tz, q.tx), 0]);
  }

  if (tipo === 'serpiente') {
    const h = [xF + 1.5 * s, yB + 2.1 * s, 0];
    curva([xF - 1.4 * s, yProa - 0.5, 0], [xF + 1.0 * s, yProa, 0], [xF - 1.6 * s, h[1] - 0.2 * s, 0], [h[0] - 0.4 * s, h[1], 0], 0.55 * s, 0.33 * s, c1, 18,
      (a, b, r, i) => { if (i % 2) punta([a[0] - r * 0.5, a[1] + r * 0.6, 0], [a[0] - r * 1.5, a[1] + r * 1.5, 0], r * 0.35, c2); });
    elip(h, [0.7 * s, 0.34 * s, 0.45 * s], c1, [0, 0, 0.12]);
    elip([h[0] + 0.15 * s, h[1] - 0.46 * s, 0], [0.55 * s, 0.14 * s, 0.34 * s], c2, [0, 0, -0.28]);
    for (const l of [-1, 1]) {
      punta([h[0] + 0.55 * s, h[1] - 0.18 * s, l * 0.2 * s], [h[0] + 0.62 * s, h[1] - 0.5 * s, l * 0.2 * s], 0.075 * s, blanco);
      punta([h[0] - 0.2 * s, h[1] + 0.25 * s, l * 0.3 * s], [h[0] - 0.95 * s, h[1] + 0.75 * s, l * 0.55 * s], 0.13 * s, c2);
      tubo([h[0] + 0.55 * s, h[1] - 0.36 * s, 0], [h[0] + 1.25 * s, h[1] - 0.48 * s, l * 0.12 * s], 0.035 * s, 0.02 * s, rojo, 4);
    }
    ojos(h[0] + 0.15 * s, h[1] + 0.14 * s, 0.34 * s, 0.13 * s, color('#d8a515'));
    /* anillos que salen del agua junto al casco */
    for (const [l, x] of [[1, 0.22], [-1, 0.02], [1, -0.2]]) {
      const cx = x * d.L, z = l * (semiG(d, cx) + 1.0 * s), R = 0.85 * s;
      let p = [cx - R, -0.5, z];
      for (let i = 1; i <= 10; i++) {
        const a = Math.PI - Math.PI * i / 10, q = [cx + R * Math.cos(a), -0.5 + R * 1.25 * Math.sin(a), z];
        tubo(p, q, 0.32 * s, 0.32 * s, c1);
        if (i % 3 === 0) punta([q[0], q[1] + 0.26 * s, z], [q[0] - 0.2 * s, q[1] + 0.8 * s, z], 0.13 * s, c2);
        p = q;
      }
    }
    const fin = [xA - 1.3 * s, yA + 1.9 * s, 0];
    curva([xA + 0.5, dk - 0.5, 0], [xA - 2.4 * s, dk - 0.2, 0], [xA + 0.2 * s, yA + 1.5 * s, 0], fin, 0.42 * s, 0.1 * s, c1, 14);
    for (const l of [-1, 1]) aleta(fin, [fin[0] - 0.9 * s, fin[1] + 0.3 * s + l * 0.5 * s, 0], [fin[0] - 0.5 * s, fin[1] - 0.05 * s, 0], c2);
    for (const q of lados(0.75)) for (const [y, o] of [[dk - 0.35, 0], [dk - 0.85, 0.37], [dk + d.borda * 0.45, 0.37]]) elip(costado({...q, x: q.x + o}, y, 0.2), [0.34, 0.28, 0.07], (q.k + (o ? 1 : 0)) % 3 ? c3 : c2, [0, -Math.atan2(q.tz, q.tx), 0.78]);
  }

  if (tipo === 'tortuga') {
    const h = [xF + 1.0 * s, dk + 0.55 * s, 0];
    curva([xF - 1.2 * s, dk - 0.4, 0], [xF - 0.2 * s, dk - 0.5, 0], [xF + 0.3 * s, dk + 0.3 * s, 0], [h[0] - 0.4 * s, h[1], 0], 0.55 * s, 0.45 * s, c2, 8);
    elip(h, [0.75 * s, 0.6 * s, 0.6 * s], c2);
    punta([h[0] + 0.55 * s, h[1] - 0.1 * s, 0], [h[0] + 1.05 * s, h[1] - 0.35 * s, 0], 0.3 * s, c3, 6);
    ojos(h[0] + 0.3 * s, h[1] + 0.2 * s, 0.45 * s, 0.14 * s);
    for (const [x, g] of [[0.24, 1], [-0.24, 0.85]]) for (const l of [-1, 1]) {
      const cx = x * d.L, z = l * semiG(d, cx) * 0.95;
      aleta([cx + 0.8 * s * g, 0.55, z], [cx - 0.8 * s * g, 0.55, z], [cx - 1.3 * s * g, -0.45, z + l * 2.1 * s * g], c2, 0.25 * s);
    }
    punta([xA + 0.2, dk - 0.5, 0], [xA - 1.2 * s, dk - 0.9, 0], 0.32 * s, c2);
    /* placas del caparazón por los costados */
    const placa = (q, y, r, col, fuera) => { const c = costado(q, y, fuera); S.forma(G.cil(6), c, [r, 0.2, r], [Math.PI / 2, 0, 0], col); S.forma(G.cil(6), costado(q, y, fuera + 0.1), [r * 0.55, 0.14, r * 0.55], [Math.PI / 2, 0, 0], c2); };
    for (const q of lados(1.7)) if (Math.abs(q.tz) < 0.6) { placa(q, dk - 0.35, 0.85, c1, 0.14); placa({...q, x: q.x + 0.85}, dk - 1.55, 0.75, c3, 0.1); }
    for (const q of lados(1.1)) bola(costado(q, dk + d.borda * 0.95, 0.12), 0.34, q.k % 2 ? c3 : c1);
  }

  if (tipo === 'cisne') {
    const h = [xF + 0.6 * s, yB + 2.7 * s, 0];
    curva([xF - 1.3 * s, yProa - 0.7, 0], [xF + 1.6 * s, yProa + 0.2 * s, 0], [xF - 1.9 * s, h[1] - 0.4 * s, 0], [h[0] - 0.25 * s, h[1] + 0.1 * s, 0], 0.55 * s, 0.24 * s, c1, 20);
    elip(h, [0.46 * s, 0.34 * s, 0.34 * s], c1);
    punta([h[0] + 0.3 * s, h[1] - 0.04 * s, 0], [h[0] + 1.15 * s, h[1] - 0.42 * s, 0], 0.2 * s, c2, 6);
    elip([h[0] + 0.34 * s, h[1] + 0.06 * s, 0], [0.2 * s, 0.17 * s, 0.3 * s], negro);
    ojos(h[0] + 0.14 * s, h[1] + 0.1 * s, 0.27 * s, 0.075 * s);
    for (const l of [-1, 1]) for (let f = 0; f < 3; f++) for (let i = 0; i < 6; i++) {
      const x = d.xF - 0.1 * d.L - i * 0.11 * d.L + f * 0.4, z = l * (semiG(d, x) * perfil(d, dk) + 0.4 + 0.13 * f), sube = (i / 5) ** 2 * 1.5 * s;
      const a = [x + 0.09 * d.L, dk + d.borda * 0.9 - f * 0.55 + sube * 0.3, z], b = [x - 0.06 * d.L, dk + d.borda * 1.1 - f * 0.55 + sube, z + l * 0.25 * s];
      aleta([a[0], a[1] + 0.35 * s, a[2]], [a[0], a[1] - 0.35 * s, a[2]], b, f % 2 ? c3 : c1);
    }
    for (let i = -3; i <= 3; i++) aleta([xA + 0.3, yA - 0.5 * s, i * 0.18 * s], [xA + 0.3, yA + 0.2 * s, i * 0.18 * s], [xA - 1.5 * s + Math.abs(i) * 0.14 * s, yA + 1.4 * s - Math.abs(i) * 0.14 * s, i * 0.5 * s], i % 2 ? c3 : c1);
  }

  if (tipo === 'tiburon') {
    const c = [xF - 0.5 * s, dk - 0.25 * s, 0], w = semiG(d, d.xF + d.kf * 1.3);
    elip(c, [1.6 * s, 0.85 * s, Math.max(0.85 * s, w * 0.8)], c1);
    punta([c[0] + 0.6 * s, c[1] + 0.12 * s, 0], [c[0] + 3.0 * s, c[1] + 0.2 * s, 0], 0.62 * s, c1, 9);
    const z = Math.max(0.85 * s, w * 0.8);
    elip([c[0] + 0.3 * s, c[1] - 0.5 * s, 0], [1.35 * s, 0.5 * s, z * 0.92], c2);
    elip([c[0] + 1.0 * s, c[1] - 0.52 * s, 0], [0.85 * s, 0.2 * s, z * 0.72], rojo);
    for (const l of [-1, 1]) for (let i = 0; i < 7; i++) {
      const x = c[0] + (0.45 + i * 0.22) * s, zz = l * z * (0.85 - i * 0.09);
      punta([x, c[1] - 0.3 * s, zz], [x + 0.05 * s, c[1] - 0.66 * s, zz], 0.1 * s, blanco, 4);
      punta([x + 0.11 * s, c[1] - 0.78 * s, zz * 0.95], [x + 0.14 * s, c[1] - 0.46 * s, zz * 0.95], 0.08 * s, blanco, 4);
    }
    ojos(c[0] + 0.8 * s, c[1] + 0.26 * s, z * 0.72, 0.13 * s);
    for (const l of [-1, 1]) {
      for (let i = 0; i < 4; i++) { const x = d.xF - 0.35 * i * s; tubo(costado({x, z: l * semiG(d, x), nx: 0, nz: l}, dk - 0.15, 0.24), costado({x: x - 0.25 * s, z: l * semiG(d, x), nx: 0, nz: l}, dk - 1.2, 0.24), 0.07, 0.07, c3, 4); }
      aleta([0.14 * d.L, 0.4, l * (semiG(d, 0.14 * d.L) - 0.2)], [0.02 * d.L, 0.4, l * (semiG(d, 0) - 0.2)], [-0.08 * d.L, -0.4, l * (semiG(d, 0) + 2.4 * s)], c1, 0.18 * s);
    }
    aleta([d.xP + 0.6 * s, yPopa - 0.05, 0], [xA + 0.3, yPopa - 0.05, 0], [xA - 0.4 * s, yPopa + 2.4 * s, 0], c1, 0.2 * s);
    const b = [xA - 1.3 * s, dk + 0.2, 0];
    tubo([xA + 0.5, dk - 0.5, 0], b, 0.5 * s, 0.18 * s, c1);
    aleta(b, [b[0] - 1.3 * s, b[1] + 2.3 * s, 0], [b[0] - 0.2 * s, b[1] + 0.3 * s, 0], c1, 0.18 * s);
    aleta(b, [b[0] - 0.8 * s, b[1] - 1.4 * s, 0], [b[0] - 0.1 * s, b[1] - 0.2 * s, 0], c1, 0.18 * s);
    for (const q of lados(1.5)) elip(costado(q, dk - 1.1, 0.12), [0.85, 0.45, 0.1], c2, [0, -Math.atan2(q.tz, q.tx), 0]);
  }

  if (tipo === 'pulpo') {
    const h = [xF - 0.1 * s, yB + 1.3 * s, 0];
    cuello(h, 0.6 * s, c1);
    elip([h[0] - 0.25 * s, h[1] + 0.35 * s, 0], [1.0 * s, 1.35 * s, 1.05 * s], c1, [0, 0, 0.35]);
    for (let i = 0; i < 9; i++) bola([h[0] - 0.5 * s + 0.55 * s * Math.cos(i * 2.3), h[1] + 0.9 * s + 0.5 * s * Math.sin(i * 1.3), 0.82 * s * Math.sin(i * 2.3)], 0.14 * s, c2);
    ojos(h[0] + 0.6 * s, h[1] - 0.05 * s, 0.55 * s, 0.3 * s, color('#4a1660'));
    const ventosa = (a, b, r) => bola([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - r * 0.85, (a[2] + b[2]) / 2], r * 0.38, c2);
    for (const l of [-1, 1]) {
      /* dos brazos delante, en alto */
      curva([xF - 0.8 * s, yProa, l * 0.5 * s], [xF + 1.6 * s, yProa - 0.4 * s, l * 1.2 * s], [xF + 2.4 * s, yProa + 1.2 * s, l * 1.6 * s], [xF + 1.2 * s, yProa + 1.9 * s, l * 1.8 * s], 0.34 * s, 0.07 * s, c1, 16, ventosa);
      /* y tres por cada costado, que bajan al agua y se enroscan */
      for (const x of [0.22, -0.02, -0.26]) {
        const cx = x * d.L, z = semiG(d, cx) * perfil(d, dk);
        curva([cx + 0.3 * s, dk - 0.1, l * (z - 0.2)], [cx, dk + 0.3 * s, l * (z + 1.4 * s)], [cx - 0.9 * s, -0.9, l * (z + 2.0 * s)], [cx - 1.8 * s, 0.05, l * (z + 1.6 * s)], 0.34 * s, 0.13 * s, c1, 14, ventosa);
        curva([cx - 1.8 * s, 0.05, l * (z + 1.6 * s)], [cx - 2.4 * s, 0.5 * s, l * (z + 1.35 * s)], [cx - 2.0 * s, 0.95 * s, l * (z + 1.2 * s)], [cx - 1.7 * s, 0.6 * s, l * (z + 1.25 * s)], 0.13 * s, 0.03 * s, c1, 9);
      }
    }
  }
}
