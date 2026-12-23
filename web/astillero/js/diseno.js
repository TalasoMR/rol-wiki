/* Sistema de diseños: un barco puede llevar `diseno` {familia, proa, popa, aparejo, material, adornos[]}.
   Sin él (null) es el galeón con las piezas propias. Con él, el casco lo genera gigante.js con la forma que se describe aquí. Sin DOM ni three. */

/* ---- proas: semianchura [distancia a la unión con el tramo central (0..4,5), fracción], cuánto avanza a cada altura y su adorno ----
   `estira`: [altura entre quilla (0) y cubierta (1), fracción del largo]; `lanza`: metros que se adelanta por cada metro que sube */
const PX = [0, 1.35, 2.26, 2.99, 3.62, 4.02, 4.50];
export const PROAS = {
  galeon: {nombre: 'De galeón', ancho: [PX, [1, 0.935, 0.80, 0.59, 0.31, 0.13, 0]]},
  redonda: {largo: 0.8, arrufo: 0.4, nombre: 'Redonda', ancho: [PX, [1, 0.985, 0.94, 0.85, 0.68, 0.46, 0]]},
  afilada: {largo: 1.35, nombre: 'Afilada', ancho: [PX, [1, 0.86, 0.66, 0.46, 0.26, 0.14, 0]], estira: [[0, 0.5, 1], [0.6, 0.86, 1]]},
  lanzada: {largo: 1.45, arrufo: 0.6, nombre: 'Lanzada', ancho: [PX, [1, 0.88, 0.69, 0.48, 0.27, 0.14, 0]], estira: [[0, 0.3, 0.6, 1], [0.2, 0.48, 0.72, 1]], lanza: 0.35},
  curva: {largo: 1.45, arrufo: 1.7, nombre: 'De roda curva', ancho: [PX, [1, 0.90, 0.70, 0.47, 0.24, 0.11, 0]], estira: [[0, 0.25, 0.55, 1], [0.25, 0.6, 0.85, 1]], lanza: 0.15},
  plana: {largo: 0.7, arrufo: 0.7, nombre: 'Plana (junco)', ancho: [PX, [1, 0.96, 0.89, 0.82, 0.73, 0.66, 0.56]], estira: [[0, 0.5, 1], [0.45, 0.75, 1]], lanza: 0.3},
  espolon: {largo: 1.2, nombre: 'Con espolón', ancho: [PX, [1, 0.91, 0.74, 0.53, 0.30, 0.15, 0]]}
};
/* ---- popas: semianchura [distancia (0..3,2), fracción], recogida hacia la quilla, voladizo (m) y lo que se echa atrás por metro ---- */
const SX = [0, 1.38, 1.96, 2.40, 2.66, 3.20], GAL = [[0, 0.2, 0.4, 0.55, 0.72, 0.86, 1], [0.12, 0.26, 0.42, 0.56, 0.74, 0.9, 1]];
export const POPAS = {
  galeria: {nombre: 'Con galería', ancho: [SX, [1, 0.945, 0.91, 0.87, 0.835, 0.815]], estira: GAL, vuelo: 1.1, inclina: 0.3},
  plana: {largo: 0.85, nombre: 'Espejo plano', ancho: [SX, [1, 0.96, 0.92, 0.88, 0.85, 0.82]], estira: [[0, 0.3, 0.6, 1], [0.3, 0.6, 0.85, 1]], vuelo: 0.3, inclina: 0.18},
  redonda: {largo: 0.9, arrufo: 0.5, nombre: 'Redonda', ancho: [SX, [1, 0.93, 0.83, 0.70, 0.56, 0.20]], estira: [[0, 0.3, 0.6, 1], [0.35, 0.7, 0.92, 1]], vuelo: 0, inclina: 0.1},
  alta: {arrufo: 1.1, nombre: 'Alta (junco)', ancho: [SX, [1, 0.97, 0.94, 0.90, 0.87, 0.82]], estira: [[0, 0.4, 0.75, 1], [0.35, 0.65, 0.88, 1]], vuelo: 0.4, inclina: 0.45},
  lanzada: {largo: 1.4, arrufo: 0.3, nombre: 'Lanzada', ancho: [SX, [1, 0.92, 0.84, 0.74, 0.64, 0.45]], estira: [[0, 0.4, 0.65, 0.85, 1], [0.1, 0.22, 0.45, 0.75, 1]], vuelo: 0.9, inclina: 0.35},
  curva: {largo: 1.5, arrufo: 1.7, nombre: 'De codaste curvo', ancho: [SX, [1, 0.82, 0.62, 0.40, 0.24, 0]], estira: [[0, 0.25, 0.55, 1], [0.25, 0.6, 0.85, 1]], vuelo: 0, inclina: 0.15}
};
export const APAREJOS = {
  cuadra: 'Velas cuadras', latina: 'Velas latinas', cangreja: 'Velas cangrejas', junco: 'Velas de junco', mixto: 'Mixto (cuadras y latina)',
  vikingo: 'Vela a rayas y remos', remos: 'Solo remos', paletas: 'Ruedas de paletas'
};
/* ---- familias: lo que traen de serie. `niveles` = pisos de alcázar y castillo; `cierre` = forma bajo el agua; `portas` = cañoneras ---- */
export const FAMILIAS = {
  galeon: {nombre: 'Galeón', proa: 'galeon', popa: 'galeria', aparejo: 'cuadra', niveles: [1, 1], cierre: 'redondo', portas: 'todas', ventanas: true},
  carabela: {nombre: 'Carabela', proa: 'redonda', popa: 'plana', aparejo: 'latina', niveles: [1, 0], cierre: 'redondo', portas: 'no'},
  carraca: {nombre: 'Carraca', proa: 'redonda', popa: 'redonda', aparejo: 'mixto', niveles: [2, 2], cierre: 'redondo', portas: 'pocas', ventanas: true},
  bergantin: {nombre: 'Bergantín', proa: 'afilada', popa: 'plana', aparejo: 'cuadra', niveles: [1, 0], cierre: 'fino', portas: 'una'},
  goleta: {nombre: 'Goleta', proa: 'lanzada', popa: 'lanzada', aparejo: 'cangreja', niveles: [0, 0], cierre: 'fino', portas: 'no'},
  fragata: {nombre: 'Fragata', proa: 'afilada', popa: 'galeria', aparejo: 'cuadra', niveles: [1, 0], cierre: 'fino', portas: 'una', ventanas: true},
  navio: {nombre: 'Navío de línea', proa: 'galeon', popa: 'galeria', aparejo: 'cuadra', niveles: [2, 1], cierre: 'redondo', portas: 'todas', ventanas: true},
  junco: {nombre: 'Junco oriental', proa: 'plana', popa: 'alta', aparejo: 'junco', niveles: [2, 1], cierre: 'plano', portas: 'no', ventanas: true},
  drakkar: {nombre: 'Drakkar vikingo', proa: 'curva', popa: 'curva', aparejo: 'vikingo', niveles: [0, 0], cierre: 'fino', portas: 'no', adornos: ['escudos']},
  dhow: {nombre: 'Dhow árabe', proa: 'lanzada', popa: 'alta', aparejo: 'latina', niveles: [1, 0], cierre: 'fino', portas: 'no'}
};
/* fracción del ancho bajo el agua, en las alturas 0, 0,08, 0,24, 0,41, 0,58, 0,72 y 1 de la bodega */
export const CIERRES = {redondo: [0.04, 0.36, 0.63, 0.83, 0.95, 1, 1], fino: [0.02, 0.18, 0.40, 0.63, 0.82, 0.94, 1], plano: [0.62, 0.80, 0.90, 0.96, 0.99, 1, 1]};

/* ---- materiales y calidades: al elegirlos se ponen sus colores (luego se pueden cambiar) ---- */
const col = (casco, franjas, madera, velas, barandillas, adornos) => ({casco, franjas, madera, velas, barandillas, adornos});
export const MATERIALES = {
  normal: {nombre: 'Madera normal', colores: col('#5a3a22', '#d9a441', '#c69a62', '#efe6d0', '#4a2c17', '#d9a441')},
  tosca: {nombre: 'Madera tosca', colores: col('#6b4c31', '#5a3d26', '#8c6c49', '#c9b791', '#4a3420', '#7a5a36')},
  noble: {nombre: 'Madera noble', colores: col('#5a1f1a', '#d9a441', '#b98450', '#f2e8cf', '#3a2013', '#e8c04a')},
  hierro: {nombre: 'Acorazado de hierro', colores: col('#4d565f', '#2f363d', '#6d6a66', '#c4c4bd', '#2b3036', '#99a3ab')},
  hueso: {nombre: 'Hueso', colores: col('#d6ccb2', '#8c7f64', '#b9a988', '#e8dfc8', '#a89a7a', '#f1e9d2')},
  coral: {nombre: 'Coral', colores: col('#b4505e', '#f29b7a', '#d9a08a', '#f7d9c9', '#8c3644', '#ff7f8f')},
  hielo: {nombre: 'Hielo', colores: col('#a9d6ea', '#f4fbff', '#cfe8f2', '#e9f7ff', '#7fb6d0', '#ffffff')},
  oro: {nombre: 'Dorado de lujo', colores: col('#a87b12', '#ffe07a', '#d8b465', '#fff3c4', '#7a5608', '#ffd23f')},
  fantasma: {nombre: 'Barco fantasma', colores: col('#35423d', '#566f61', '#4c574c', '#9db0a2', '#232c28', '#7fd6a8')},
  marina: {nombre: 'Militar de la Marina', colores: col('#e9edf2', '#1f4f9e', '#c9ab7d', '#ffffff', '#173660', '#d9a441')}
};
export const ADORNOS = {faroles: 'Faroles', estandartes: 'Estandartes', escudos: 'Escudos', tallas: 'Tallas doradas', cadenas: 'Cadenas', pinchos: 'Pinchos', calaveras: 'Calaveras', conchas: 'Conchas'};

/* el diseño que traería una familia recién elegida */
export const deFamilia = (familia, material = 'normal', adornos) => {
  const f = FAMILIAS[familia];
  return {familia, proa: f.proa, popa: f.popa, aparejo: f.aparejo, material, adornos: (adornos || f.adornos || []).slice()};
};
/* el galeón sin cambios es el de las piezas propias: no se guarda diseño */
const original = d => d.familia === 'galeon' && d.proa === 'galeon' && d.popa === 'galeria' && d.aparejo === 'cuadra' && d.material === 'normal' && !d.adornos.length;
export function validarDiseno(x) {
  if (!x || typeof x !== 'object' || !FAMILIAS[x.familia]) return null;
  const f = FAMILIAS[x.familia];
  const d = {
    familia: x.familia, proa: PROAS[x.proa] ? x.proa : f.proa, popa: POPAS[x.popa] ? x.popa : f.popa,
    aparejo: APAREJOS[x.aparejo] ? x.aparejo : f.aparejo, material: MATERIALES[x.material] ? x.material : 'normal',
    adornos: Array.isArray(x.adornos) ? Object.keys(ADORNOS).filter(a => x.adornos.includes(a)) : []
  };
  if (original(d)) return null;
  /* los colores propios que había antes de poner un material, para recuperarlos al quitarlo */
  const p = x.previos;
  if (d.material !== 'normal' && p && Object.keys(MATERIALES.normal.colores).every(k => /^#[0-9a-f]{6}$/i.test(p[k]))) d.previos = {...p};
  return d;
}
/* la forma completa que usa gigante.js; sin diseño, la del galeón */
export function formaDe(diseno) {
  const d = diseno || deFamilia('galeon'), f = FAMILIAS[d.familia];
  return {...f, familia: d.familia, proa: PROAS[d.proa], proaId: d.proa, popa: POPAS[d.popa], popaId: d.popa, aparejo: d.aparejo, material: d.material,
    adornos: d.adornos, ff: CIERRES[f.cierre], baupres: ['cuadra', 'cangreja', 'mixto'].includes(d.aparejo)};
}
