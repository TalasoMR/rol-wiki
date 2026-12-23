/* Catálogo de edificios: medidas en casillas y habitantes por nivel. Sin DOM: también lo usa el generador. Los precios están en ../costes.js */
export const CATEGORIAS = ['Defensa', 'Viviendas', 'Gobierno', 'Servicios', 'Comercio', 'Producción', 'Decoraciones'];
/* niveles: los que tiene (5 si no se dice) · cruza: puente, apoya sus dos extremos en tierra y pasa sobre agua · salto: va en un escalón del río
   carpeta: la de su .glb si no es la de su categoría · muro: se une con los vecinos · tramo: se pone arrastrando · suelo: va pegado al terreno (también en cuesta) */
const e = (nombre, cat, w, h, mas) => Object.assign({nombre, cat, w, h}, mas || {});
export const EDIFICIOS = {
  valla: e('Valla', 'Defensa', 1, 1, {muro: true, tramo: true}),
  empalizada: e('Empalizada', 'Defensa', 1, 1, {muro: true, tramo: true}),
  muralla: e('Muralla', 'Defensa', 1, 1, {muro: true, tramo: true}),
  puerta: e('Puerta', 'Defensa', 1, 1, {muro: true}),
  torre: e('Torre vigía', 'Defensa', 2, 2),
  torre_arq: e('Torre de arqueros', 'Defensa', 2, 2),
  casa_p: e('Casa pequeña', 'Viviendas', 2, 2, {hab: [4, 5, 6, 7, 8]}),
  casa_m: e('Casa mediana', 'Viviendas', 3, 3, {hab: [6, 8, 10, 12, 14]}),
  casa_g: e('Casa grande', 'Viviendas', 4, 3, {hab: [10, 13, 16, 20, 24]}),
  casa_real: e('Casa real', 'Gobierno', 6, 6, {unico: true, desc: 'La casa principal del reino. Su nivel marca el máximo de los demás.'}),
  cuartel: e('Cuartel', 'Gobierno', 5, 4),
  carcel: e('Cárcel', 'Gobierno', 4, 3),
  hospital: e('Hospital', 'Servicios', 5, 4),
  posada: e('Posada', 'Servicios', 4, 4),
  taberna: e('Taberna', 'Servicios', 4, 3),
  templo: e('Templo', 'Servicios', 4, 5),
  pozo: e('Pozo', 'Servicios', 1, 1),
  establo: e('Establo', 'Servicios', 5, 3),
  tienda: e('Tienda', 'Comercio', 3, 3),
  herreria: e('Herrería', 'Comercio', 3, 3),
  armeria: e('Armería', 'Comercio', 3, 3),
  mercado: e('Mercado', 'Comercio', 5, 5),
  panaderia: e('Panadería', 'Comercio', 3, 3),
  alquimista: e('Alquimista', 'Comercio', 3, 3),
  sastre: e('Sastre', 'Comercio', 3, 3),
  granja: e('Granja', 'Producción', 6, 5),
  molino: e('Molino', 'Producción', 3, 3),
  aserradero: e('Aserradero', 'Producción', 5, 4),
  mina: e('Mina', 'Producción', 4, 4),
  camino: e('Camino', 'Decoraciones', 1, 1, {suelo: true, tramo: true}),
  plaza: e('Plaza', 'Decoraciones', 4, 4, {suelo: true}),
  estatua: e('Estatua', 'Decoraciones', 2, 2),
  fuente: e('Fuente', 'Decoraciones', 3, 3),
  jardin: e('Jardín', 'Decoraciones', 3, 3),
  farola: e('Farola', 'Decoraciones', 1, 1),
  bandera: e('Bandera', 'Decoraciones', 1, 1),
  arbol: e('Árbol', 'Decoraciones', 1, 1),
  puente: e('Puente', 'Decoraciones', 2, 6, {niveles: 1, cruza: true, carpeta: 'terreno'}),
  cascada: e('Cascada', 'Decoraciones', 3, 1, {niveles: 1, salto: true, carpeta: 'terreno'}),
  pared_roca: e('Pared de roca', 'Decoraciones', 2, 1, {niveles: 1, carpeta: 'terreno'})
};
export const NIVEL_MAX = 5;
export const nivelMax = t => EDIFICIOS[t].niveles || NIVEL_MAX;
export const medidas = (t, g) => { const x = EDIFICIOS[t]; return g % 2 ? [x.h, x.w] : [x.w, x.h]; };
