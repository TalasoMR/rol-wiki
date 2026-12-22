/* Mascarones de proa hechos por código (low poly). Todos miran hacia +X, con la base en el origen y unos 2 de alto.
   Un único color editable: el resto de tonos (claro, oscuro) salen de él. */
import {G, color, prisma} from './sopa.js';

const OJO = color('#14110f');
const BLANCO = color('#f4efe2');

/* [clave, nombre] en el orden del catálogo */
export const CATALOGO = [
  ['ninguno', 'Ninguno'], ['sirena', 'Sirena'], ['dragon', 'Dragón'], ['leon', 'León'], ['serpiente', 'Serpiente marina'],
  ['aguila', 'Águila'], ['calavera', 'Calavera'], ['kraken', 'Kraken'], ['doncella', 'Doncella']
];

/* color con el que se ve cada mascarón hecho por código si nadie elige otro («colores originales») */
export const ORIGINAL = {sirena: '#3aa6a0', dragon: '#4a9a50', leon: '#d9a441', serpiente: '#2f8f78', aguila: '#8a5a2b', calavera: '#b9b6a4', kraken: '#7a4a9a', doncella: '#c9a07a'};
/* ajuste de tamaño y apoyo de los mascarones hechos por código: esc = tamaño relativo, alto = altura en unidades,
   dx = avance (en unidades ya escaladas) para que la espalda toque el tajamar, giro = inclinación hacia delante */
export const AJUSTE = {calavera: {esc: 1.5, alto: 2.0, dx: 0.35, giro: -0.12}};
const c = (S, geo, p, e, r, col) => S.forma(geo, p, e, r, col);
const esfera = (S, p, r, col, e = [1, 1, 1]) => c(S, G.ico1(), p, [r * e[0], r * e[1], r * e[2]], [0.3, 0.5, 0], col);
const ojos = (S, x, y, z, r) => { c(S, G.ico(), [x, y, z], [r, r, r], [0, 0, 0], OJO); c(S, G.ico(), [x, y, -z], [r, r, r], [0, 0, 0], OJO); };
/* cadena curva de segmentos: de a a b pasando por una curva con «alabeo» */
function cadena(S, pts, r0, r1, col) {
  for (let i = 0; i < pts.length - 1; i++) {
    const k0 = i / (pts.length - 1), k1 = (i + 1) / (pts.length - 1);
    prisma(S, pts[i], pts[i + 1], r0 + (r1 - r0) * k0, r0 + (r1 - r0) * k1, 5, col, i === pts.length - 2);
  }
}

const F = {
  sirena(S, k) {
    const cl = color(k, 0.3), os = color(k, -0.35);
    cadena(S, [[-0.1, 0.2, 0], [-0.35, -0.2, 0], [-0.7, -0.45, 0], [-1.0, -0.2, 0]], 0.3, 0.12, os);          // cola
    c(S, G.cono(4), [-1.2, -0.05, 0], [0.34, 0.4, 0.06], [0, 0, 1.9], cl);                                      // aleta
    prisma(S, [0, 0.1, 0], [0.18, 0.95, 0], 0.3, 0.22, 6, k);                                                    // torso inclinado
    c(S, G.ico(), [0.19, 0.6, 0.17], [0.13, 0.13, 0.13], [0, 0, 0], cl); c(S, G.ico(), [0.19, 0.6, -0.17], [0.13, 0.13, 0.13], [0, 0, 0], cl);
    esfera(S, [0.3, 1.2, 0], 0.22, color(k, 0.45));                                                              // cabeza
    ojos(S, 0.47, 1.25, 0.09, 0.035);
    for (const z of [-0.2, 0, 0.2]) c(S, G.cono(4), [0.0, 1.0, z], [0.14, 0.8, 0.14], [0, 0, 1.35], os);        // melena hacia atrás
    c(S, G.caja(), [0.33, 0.9, 0.34], [0.12, 0.5, 0.1], [0.4, 0, -0.7], k); c(S, G.caja(), [0.33, 0.9, -0.34], [0.12, 0.5, 0.1], [-0.4, 0, -0.7], k);   // brazos
  },
  doncella(S, k) {
    const cl = color(k, 0.35), os = color(k, -0.4);
    c(S, G.cono(7), [0, 0.1, 0], [0.55, 1.0, 0.55], [0, 0, -0.15], os);                                         // falda
    prisma(S, [0.05, 0.55, 0], [0.22, 1.1, 0], 0.26, 0.2, 6, k);
    esfera(S, [0.32, 1.38, 0], 0.2, color(k, 0.55));
    ojos(S, 0.49, 1.42, 0.08, 0.03);
    for (const z of [-0.18, 0, 0.18]) c(S, G.cono(4), [0.08, 1.2, z], [0.13, 0.95, 0.13], [0, 0, 1.45], os);   // pelo largo
    prisma(S, [0.28, 0.95, 0.2], [0.75, 0.95, 0.12], 0.07, 0.05, 4, cl);                                         // brazo con farol
    c(S, G.caja(), [0.82, 0.88, 0.1], [0.14, 0.2, 0.14], [0, 0, 0], color('#f0c96b'));
    prisma(S, [0.28, 0.95, -0.2], [0.1, 0.55, -0.22], 0.07, 0.05, 4, cl);
  },
  dragon(S, k) {
    const cl = color(k, 0.3), os = color(k, -0.4), ro = color('#c8402a');
    cadena(S, [[-0.1, 0.1, 0], [0.05, 0.6, 0], [0.0, 1.1, 0], [0.2, 1.45, 0]], 0.3, 0.2, k);                    // cuello
    c(S, G.caja(), [0.62, 1.6, 0], [0.8, 0.28, 0.34], [0, 0, -0.1], k);                                         // morro
    c(S, G.caja(), [0.58, 1.38, 0], [0.7, 0.12, 0.3], [0, 0, 0.12], os);                                        // mandíbula
    esfera(S, [0.12, 1.62, 0], 0.3, k);
    ojos(S, 0.3, 1.75, 0.2, 0.05);
    for (const z of [-0.13, 0.13]) { c(S, G.cono(4), [-0.1, 1.95, z], [0.07, 0.55, 0.07], [0, 0, 0.9], cl); c(S, G.cono(3), [0.85, 1.72, z * 0.5], [0.05, 0.14, 0.05], [0, 0, 0], BLANCO); }
    for (let i = 0; i < 4; i++) c(S, G.cono(3), [-0.15 + i * 0.02, 0.35 + i * 0.3, 0], [0.09, 0.22, 0.05], [0, 0, 0.7], ro);   // cresta
    c(S, G.caja(), [0.4, 1.9, 0], [0.5, 0.06, 0.8], [0, 0, 0.5], color(k, 0.1));                                // alas pequeñas
  },
  leon(S, k) {
    const cl = color(k, 0.35), os = color(k, -0.4);
    prisma(S, [0, 0, 0], [0.1, 1.0, 0], 0.36, 0.3, 6, k);
    for (let i = 0; i < 12; i++) {                                                                                // melena: corona de conos hacia fuera
      const a = i / 12 * Math.PI * 2, r = 0.5;
      c(S, G.cono(4), [0.2, 1.45 + Math.cos(a) * r, Math.sin(a) * r], [0.17, 0.5, 0.17], [a, 0, 0], i % 2 ? os : color(k, -0.2));
    }
    esfera(S, [0.35, 1.45, 0], 0.42, cl);
    c(S, G.caja(), [0.75, 1.32, 0], [0.34, 0.24, 0.3], [0, 0, 0], color(k, 0.5));                               // hocico
    c(S, G.ico(), [0.94, 1.4, 0], [0.07, 0.06, 0.09], [0, 0, 0], OJO);
    ojos(S, 0.68, 1.58, 0.16, 0.045);
    for (const z of [-0.3, 0.3]) esfera(S, [0.1, 1.9, z], 0.1, k);
    c(S, G.caja(), [0.7, 0.3, 0.18], [0.5, 0.18, 0.14], [0, 0, 0], k); c(S, G.caja(), [0.7, 0.3, -0.18], [0.5, 0.18, 0.14], [0, 0, 0], k);   // zarpas
  },
  serpiente(S, k) {
    const cl = color(k, 0.4), os = color(k, -0.35);
    const pts = []; for (let i = 0; i <= 9; i++) pts.push([-0.4 + Math.sin(i * 0.9) * 0.35 + i * 0.07, -0.3 + i * 0.22, Math.cos(i * 0.9) * 0.18]);
    cadena(S, pts, 0.3, 0.18, k);
    const f = pts[pts.length - 1];
    c(S, G.caja(), [f[0] + 0.3, f[1] + 0.05, 0], [0.7, 0.26, 0.3], [0, 0, -0.15], cl);
    esfera(S, [f[0] - 0.02, f[1] + 0.05, 0], 0.26, k);
    ojos(S, f[0] + 0.12, f[1] + 0.2, 0.15, 0.045);
    c(S, G.caja(), [f[0] + 0.7, f[1] - 0.06, 0], [0.24, 0.03, 0.05], [0, 0, 0], color('#c8402a'));              // lengua
    for (let i = 1; i < pts.length - 1; i += 2) c(S, G.cono(3), [pts[i][0] - 0.12, pts[i][1], 0], [0.12, 0.3, 0.05], [0, 0, 1.2], os);   // aletas
  },
  aguila(S, k) {
    const cl = color(k, 0.35), os = color(k, -0.4), pico = color('#e0a62a');
    esfera(S, [0.1, 0.6, 0], 0.4, k, [1.2, 1, 0.8]);
    prisma(S, [0.2, 0.85, 0], [0.3, 1.35, 0], 0.2, 0.16, 6, color(k, 0.15));
    esfera(S, [0.4, 1.45, 0], 0.24, BLANCO);
    c(S, G.cono(4), [0.72, 1.38, 0], [0.12, 0.34, 0.12], [0, 0, -1.9], pico);                                    // pico
    ojos(S, 0.55, 1.52, 0.12, 0.04);
    for (const s of [-1, 1]) {
      c(S, G.caja(), [-0.15, 0.9, s * 0.65], [0.9, 0.05, 0.9], [s * 0.5, s * 0.1, 0.35], cl);                    // alas abiertas
      c(S, G.caja(), [-0.45, 0.6, s * 1.1], [0.6, 0.05, 0.5], [s * 0.7, s * 0.2, 0.2], os);
    }
    c(S, G.caja(), [-0.5, 0.3, 0], [0.5, 0.05, 0.5], [0, 0, 0.5], os);                                          // cola
  },
  calavera(S, k) {
    const hueso = color(k, 0.3);
    esfera(S, [0.1, 1.2, 0], 0.5, hueso, [1, 0.95, 0.9]);
    c(S, G.caja(), [0.35, 0.78, 0], [0.4, 0.2, 0.46], [0, 0, 0], color(k, 0.15));                               // mandíbula
    for (const z of [-0.2, 0.2]) { c(S, G.octa(), [0.55, 1.28, z], [0.13, 0.15, 0.13], [0, 0, 0], OJO); }
    c(S, G.cono(3), [0.6, 1.05, 0], [0.07, 0.12, 0.07], [0, 0, -1.57], OJO);                                    // nariz
    for (let i = -2; i <= 2; i++) c(S, G.caja(), [0.58, 0.72, i * 0.08], [0.05, 0.1, 0.05], [0, 0, 0], BLANCO);  // dientes
    for (const s of [-1, 1]) { prisma(S, [-0.2, 0.0, s * 0.45], [0.4, 0.55, -s * 0.45], 0.07, 0.07, 5, hueso); c(S, G.ico(), [0.42, 0.57, -s * 0.47], [0.11, 0.11, 0.11], [0, 0, 0], hueso); }  // huesos cruzados
  },
  kraken(S, k) {
    const cl = color(k, 0.35), os = color(k, -0.4);
    esfera(S, [-0.05, 1.2, 0], 0.55, k, [0.9, 1.25, 0.95]);
    for (const z of [-0.3, 0.3]) { esfera(S, [0.38, 1.3, z * 0.8], 0.15, BLANCO); c(S, G.ico(), [0.5, 1.3, z * 0.8], [0.07, 0.07, 0.07], [0, 0, 0], OJO); }
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 0.17, pts = [];
      for (let j = 0; j <= 5; j++) pts.push([0.1 + j * 0.22 + Math.sin(j * 1.2 + i) * 0.08, 0.7 - j * 0.12 + Math.cos(j + i) * 0.1 + (j > 3 ? 0.25 * (j - 3) : 0), z * (1 + j * 0.12)]);
      cadena(S, pts, 0.13, 0.03, i % 2 ? k : os);
    }
    for (let i = 0; i < 3; i++) c(S, G.cono(3), [-0.2, 1.75 + i * 0.1, (i - 1) * 0.2], [0.07, 0.25, 0.05], [0, 0, 0.3], cl);
  }
};

export function mascaron(S, tipo, hex, pos, escala, giro = 0) {
  const f = F[tipo];
  if (!f) return;
  const parcial = new (S.constructor)();
  f(parcial, color(hex));
  const p = parcial.p, col = parcial.c, cs = Math.cos(giro), sn = Math.sin(giro);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] * escala, y = p[i + 1] * escala, z = p[i + 2] * escala;
    S.p.push(pos[0] + x * cs - y * sn, pos[1] + x * sn + y * cs, pos[2] + z);
    S.c.push(col[i], col[i + 1], col[i + 2]);
  }
}
