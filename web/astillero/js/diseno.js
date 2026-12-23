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
  espolon: {largo: 1.2, nombre: 'Con espolón', ancho: [PX, [1, 0.91, 0.74, 0.53, 0.30, 0.15, 0]]},
  chata: {largo: 0.45, nombre: 'Chata', ancho: [PX, [1, 0.99, 0.97, 0.95, 0.92, 0.89, 0.86]]}
};
/* ---- popas: semianchura [distancia (0..3,2), fracción], recogida hacia la quilla, voladizo (m) y lo que se echa atrás por metro ---- */
const SX = [0, 1.38, 1.96, 2.40, 2.66, 3.20], GAL = [[0, 0.2, 0.4, 0.55, 0.72, 0.86, 1], [0.12, 0.26, 0.42, 0.56, 0.74, 0.9, 1]];
export const POPAS = {
  galeria: {nombre: 'Con galería', ancho: [SX, [1, 0.945, 0.91, 0.87, 0.835, 0.815]], estira: GAL, vuelo: 1.1, inclina: 0.3},
  plana: {largo: 0.85, nombre: 'Espejo plano', ancho: [SX, [1, 0.96, 0.92, 0.88, 0.85, 0.82]], estira: [[0, 0.3, 0.6, 1], [0.3, 0.6, 0.85, 1]], vuelo: 0.3, inclina: 0.18},
  redonda: {largo: 0.9, arrufo: 0.5, nombre: 'Redonda', ancho: [SX, [1, 0.93, 0.83, 0.70, 0.56, 0.20]], estira: [[0, 0.3, 0.6, 1], [0.35, 0.7, 0.92, 1]], vuelo: 0, inclina: 0.1},
  alta: {arrufo: 1.1, nombre: 'Alta (junco)', ancho: [SX, [1, 0.97, 0.94, 0.90, 0.87, 0.82]], estira: [[0, 0.4, 0.75, 1], [0.35, 0.65, 0.88, 1]], vuelo: 0.4, inclina: 0.45},
  lanzada: {largo: 1.4, arrufo: 0.3, nombre: 'Lanzada', ancho: [SX, [1, 0.92, 0.84, 0.74, 0.64, 0.45]], estira: [[0, 0.4, 0.65, 0.85, 1], [0.1, 0.22, 0.45, 0.75, 1]], vuelo: 0.9, inclina: 0.35},
  curva: {largo: 1.5, arrufo: 1.7, nombre: 'De codaste curvo', ancho: [SX, [1, 0.82, 0.62, 0.40, 0.24, 0]], estira: [[0, 0.25, 0.55, 1], [0.25, 0.6, 0.85, 1]], vuelo: 0, inclina: 0.15},
  chata: {largo: 0.55, nombre: 'Chata', ancho: [SX, [1, 0.99, 0.98, 0.96, 0.94, 0.91]], vuelo: 0, inclina: 0.05, estira: [[0, 0.5, 1], [0.7, 0.9, 1]]}
};
export const APAREJOS = {
  cuadra: 'Velas cuadras', latina: 'Velas latinas', cangreja: 'Velas cangrejas', junco: 'Velas de junco', mixto: 'Mixto (cuadras y latina)',
  vikingo: 'Vela a rayas y remos', remos: 'Solo remos', paletas: 'Ruedas de paletas'
};
/* ---- familias: lo que traen de serie ----
   `niveles` = pisos de alcázar y castillo; `cierre` = forma bajo el agua; `portas` = cañoneras y `tapas` = cuántas filas las llevan abiertas con cañones.
   Tramo central: `panza` = ancho del casco en cada fila bajo la cubierta (1 = recto; los de cubierta no cambian, así que habitaciones y muebles siguen cabiendo),
   `incl` = cuánto se abre (+) o se cierra (−) la borda, `borda` = su altura, `tabla` = tablazón y cintones, `deco` = remates propios, `bancos` = filas de remos */
export const FAMILIAS = {
  galeon: {nombre: 'Galeón', estilo: 'clasico', proa: 'galeon', popa: 'galeria', aparejo: 'cuadra', niveles: [1, 1], cierre: 'redondo', portas: 'todas', ventanas: true,
    panza: [1, 1.08, 1.06, 1], incl: -0.06, borda: 1.3, tabla: ['friso']},
  carabela: {nombre: 'Carabela', estilo: 'comercio', proa: 'redonda', popa: 'plana', aparejo: 'latina', niveles: [1, 0], cierre: 'redondo', portas: 'no',
    panza: [1, 1.11, 1.07, 1], borda: 1.05, tabla: ['cintones', 'defensas']},
  carraca: {nombre: 'Carraca', estilo: 'comercio', proa: 'redonda', popa: 'redonda', aparejo: 'mixto', niveles: [2, 2], cierre: 'redondo', portas: 'pocas', ventanas: true,
    panza: [1, 1.16, 1.12, 1], incl: -0.08, borda: 1.55, tabla: ['cintones', 'costillas'], deco: ['pavesada']},
  bergantin: {nombre: 'Bergantín', estilo: 'guerra', proa: 'afilada', popa: 'plana', aparejo: 'cuadra', niveles: [1, 0], cierre: 'fino', portas: 'una', tapas: 1,
    panza: [1, 1.03, 1, 1], borda: 1.0, tabla: ['franja'], deco: ['ancla']},
  goleta: {nombre: 'Goleta', estilo: 'comercio', proa: 'lanzada', popa: 'lanzada', aparejo: 'cangreja', niveles: [0, 0], cierre: 'fino', portas: 'no',
    incl: 0.05, borda: 0.7, tabla: ['linea'], deco: ['postes']},
  fragata: {nombre: 'Fragata', estilo: 'guerra', proa: 'afilada', popa: 'galeria', aparejo: 'cuadra', niveles: [1, 0], cierre: 'fino', portas: 'una', tapas: 1, ventanas: true,
    panza: [1, 1.05, 1.02, 1], incl: -0.04, borda: 1.15, tabla: ['franja', 'ajedrez'], deco: ['hamacas', 'ancla']},
  navio: {nombre: 'Navío de línea', estilo: 'guerra', proa: 'galeon', popa: 'galeria', aparejo: 'cuadra', niveles: [2, 1], cierre: 'redondo', portas: 'todas', tapas: 9, ventanas: true,
    panza: [1, 1.11, 1.11, 1.05], incl: -0.11, borda: 1.55, tabla: ['franja', 'franja2'], deco: ['hamacas', 'ancla']},
  balandra: {nombre: 'Balandra', estilo: 'comercio', proa: 'lanzada', popa: 'plana', aparejo: 'cangreja', niveles: [0, 0], cierre: 'fino', portas: 'pocas', tapas: 1,
    panza: [1, 1.06, 1, 1], borda: 0.8, tabla: ['tingladillo'], deco: ['barandilla']},
  junco: {nombre: 'Junco oriental', estilo: 'oriente', proa: 'plana', popa: 'alta', aparejo: 'junco', niveles: [2, 1], cierre: 'plano', portas: 'no', ventanas: true,
    incl: 0.07, borda: 1.25, tabla: ['travesanos'], deco: ['celosia', 'ojo', 'farolillos']},
  dhow: {nombre: 'Dhow árabe', estilo: 'oriente', proa: 'lanzada', popa: 'alta', aparejo: 'latina', niveles: [1, 0], cierre: 'fino', portas: 'no',
    panza: [1, 1.07, 1.03, 1], incl: 0.09, borda: 0.85, tabla: ['cosida'], deco: ['arcos', 'toldo']},
  drakkar: {nombre: 'Drakkar vikingo', estilo: 'norte', proa: 'curva', popa: 'curva', aparejo: 'vikingo', niveles: [0, 0], cierre: 'fino', portas: 'no', adornos: ['escudos'],
    incl: 0.16, borda: 0.65, tabla: ['tingladillo']},
  galera: {nombre: 'Galera (trirreme)', estilo: 'antiguo', proa: 'espolon', popa: 'curva', aparejo: 'remos', niveles: [0, 0], cierre: 'fino', portas: 'no', bancos: 3,
    incl: 0.1, borda: 0.7, tabla: ['apostis'], deco: ['ojo', 'arcos', 'toldo']},
  paletas: {nombre: 'Barco de ruedas', estilo: 'comercio', proa: 'redonda', popa: 'redonda', aparejo: 'paletas', niveles: [1, 0], cierre: 'plano', portas: 'no', ventanas: true,
    borda: 0.95, tabla: ['linea', 'friso'], deco: ['barandilla', 'caseta']},
  barcaza: {nombre: 'Barcaza', estilo: 'comercio', proa: 'chata', popa: 'chata', aparejo: 'cangreja', niveles: [0, 0], cierre: 'plano', portas: 'no',
    borda: 0.6, tabla: ['cintones', 'neumaticos'], deco: ['postes', 'carga']},
  balsa: {nombre: 'Balsa', estilo: 'antiguo', proa: 'chata', popa: 'chata', aparejo: 'cuadra', niveles: [0, 0], cierre: 'plano', portas: 'no', sinPaneles: true,
    borda: 0.7, tabla: ['troncos'], deco: ['cuerdas']},
  /* barcos con forma de animal: la cabeza en la proa, la cola en la popa y el costado con su piel */
  cordero: {nombre: 'Cordero', estilo: 'animal', animal: 'cordero', proa: 'redonda', popa: 'redonda', aparejo: 'cuadra', niveles: [1, 0], cierre: 'redondo', portas: 'no', panza: [1, 1.1, 1.06, 1], borda: 1.0},
  leon: {nombre: 'León', estilo: 'animal', animal: 'leon', proa: 'redonda', popa: 'plana', aparejo: 'cuadra', niveles: [1, 0], cierre: 'redondo', portas: 'pocas', ventanas: true, panza: [1, 1.07, 1.03, 1], borda: 1.15},
  ballena: {nombre: 'Ballena', estilo: 'animal', animal: 'ballena', proa: 'redonda', popa: 'curva', aparejo: 'cuadra', niveles: [0, 0], cierre: 'redondo', portas: 'no', panza: [1, 1.18, 1.13, 1.03], incl: -0.12, borda: 1.0},
  serpiente: {nombre: 'Serpiente marina', estilo: 'animal', animal: 'serpiente', proa: 'afilada', popa: 'curva', aparejo: 'latina', niveles: [0, 0], cierre: 'fino', portas: 'no', incl: 0.08, borda: 0.8},
  tortuga: {nombre: 'Tortuga', estilo: 'animal', animal: 'tortuga', proa: 'redonda', popa: 'redonda', aparejo: 'junco', niveles: [0, 0], cierre: 'redondo', portas: 'no', panza: [1, 1.2, 1.12, 1], incl: -0.16, borda: 0.9},
  cisne: {nombre: 'Cisne', estilo: 'animal', animal: 'cisne', proa: 'lanzada', popa: 'lanzada', aparejo: 'latina', niveles: [0, 0], cierre: 'fino', portas: 'no', panza: [1, 1.06, 1, 1], incl: 0.12, borda: 0.8},
  tiburon: {nombre: 'Tiburón', estilo: 'animal', animal: 'tiburon', proa: 'afilada', popa: 'lanzada', aparejo: 'cangreja', niveles: [0, 0], cierre: 'fino', portas: 'no', borda: 0.85},
  pulpo: {nombre: 'Pulpo', estilo: 'animal', animal: 'pulpo', proa: 'redonda', popa: 'redonda', aparejo: 'cuadra', niveles: [1, 0], cierre: 'redondo', portas: 'no', panza: [1, 1.1, 1.06, 1], borda: 0.9}
};
export const ESTILOS = {clasico: 'Clásico', guerra: 'Guerra', comercio: 'Comercio y transporte', oriente: 'Oriente y desierto', norte: 'Norte', antiguo: 'Antiguos', animal: 'Animales'};

/* qué proas, popas y aparejos le van a cada familia (para el diseño aleatorio) */
const OCCIDENTE = {proas: ['galeon', 'redonda', 'afilada', 'lanzada'], popas: ['galeria', 'plana', 'redonda', 'lanzada'], aparejos: ['cuadra', 'latina', 'cangreja', 'mixto']};
const ANIMAL = {aparejos: ['cuadra', 'latina', 'cangreja', 'junco', 'vikingo', 'remos']};
export function compatibles(familia) {
  const f = FAMILIAS[familia];
  if (f.animal) return {proas: [f.proa], popas: [f.popa], aparejos: ANIMAL.aparejos};
  return {
    junco: {proas: ['plana', 'lanzada'], popas: ['alta', 'plana'], aparejos: ['junco', 'latina']},
    dhow: {proas: ['lanzada', 'curva'], popas: ['alta', 'curva'], aparejos: ['latina', 'junco']},
    drakkar: {proas: ['curva', 'espolon'], popas: ['curva'], aparejos: ['vikingo', 'cuadra', 'remos']},
    galera: {proas: ['espolon', 'curva'], popas: ['curva', 'lanzada'], aparejos: ['remos', 'vikingo', 'latina']},
    paletas: {proas: ['redonda', 'afilada'], popas: ['redonda', 'plana', 'galeria'], aparejos: ['paletas']},
    barcaza: {proas: ['chata', 'plana'], popas: ['chata', 'plana'], aparejos: ['cangreja', 'remos', 'paletas', 'latina']},
    balsa: {proas: ['chata'], popas: ['chata'], aparejos: ['cuadra', 'latina', 'remos']}
  }[familia] || OCCIDENTE;
}
/* diseño al azar con piezas compatibles; `azar()` da un número en [0, 1) */
export function alAzar(azar) {
  const uno = l => l[Math.floor(azar() * l.length)];
  const familia = uno(Object.keys(FAMILIAS)), f = FAMILIAS[familia], c = compatibles(familia);
  const quedan = Object.keys(ADORNOS), adornos = (f.adornos || []).slice();
  for (let n = Math.floor(azar() * 3); n > 0; n--) { const a = uno(quedan); if (!adornos.includes(a)) adornos.push(a); }
  return {familia, proa: azar() < 0.6 ? f.proa : uno(c.proas), popa: azar() < 0.6 ? f.popa : uno(c.popas),
    aparejo: azar() < 0.55 ? f.aparejo : uno(c.aparejos), material: uno(Object.keys(MATERIALES)), adornos};
}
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
  if (p && Object.keys(MATERIALES.normal.colores).every(k => /^#[0-9a-f]{6}$/i.test(p[k]))) d.previos = {...p};
  return d;
}
/* la forma completa que usa gigante.js; sin diseño, la del galeón */
export function formaDe(diseno) {
  const d = diseno || deFamilia('galeon'), f = FAMILIAS[d.familia];
  return {...f, familia: d.familia, proa: PROAS[d.proa], proaId: d.proa, popa: POPAS[d.popa], popaId: d.popa, aparejo: d.aparejo, material: d.material,
    adornos: d.adornos, ff: CIERRES[f.cierre], baupres: !f.animal && !f.sinPaneles && ['cuadra', 'cangreja', 'mixto'].includes(d.aparejo),
    /* sin diseño, el casco de siempre: recto y sin añadidos */
    panza: diseno && f.panza || [1], incl: diseno && f.incl || 0, borda: diseno && f.borda || 1.3, tabla: diseno && f.tabla || [], deco: diseno && f.deco || [], tapas: diseno && f.tapas || 0};
}
