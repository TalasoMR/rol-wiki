/* Catálogo de diseños ya hechos: combinaciones con nombre. Elegir uno aplica sus piezas al barco (el tamaño no cambia). Sin DOM ni three. */
import {FAMILIAS, MATERIALES, ESTILOS, deFamilia} from './diseno.js';

/* tamaño para el que está pensado (solo para filtrar) */
export const TAMANOS = {p: 'Pequeño (hasta 25 m)', m: 'Mediano (25 a 60 m)', g: 'Grande (más de 60 m)'};
/* [nombre, familia, material, tamaño, cambios] · cambios: {proa, popa, aparejo, adornos, estilo} */
const LISTA = [
  ['Galeón real', 'galeon', 'oro', 'g', {adornos: ['estandartes', 'faroles', 'tallas']}],
  ['Galeón del tesoro', 'galeon', 'noble', 'm', {adornos: ['faroles', 'cadenas']}],
  ['Galeón pirata', 'galeon', 'tosca', 'm', {adornos: ['calaveras', 'faroles'], estilo: 'guerra'}],
  ['Barco fantasma', 'galeon', 'fantasma', 'm', {adornos: ['calaveras', 'cadenas'], estilo: 'guerra'}],
  ['Galeón de coral', 'galeon', 'coral', 'm', {adornos: ['conchas']}],
  ['Carabela mercante', 'carabela', 'normal', 'p', {}],
  ['Carabela exploradora', 'carabela', 'noble', 'p', {aparejo: 'mixto', adornos: ['faroles']}],
  ['Carabela pescadora', 'carabela', 'tosca', 'p', {proa: 'lanzada'}],
  ['Carraca de Indias', 'carraca', 'normal', 'm', {adornos: ['estandartes']}],
  ['Carraca del mercader', 'carraca', 'noble', 'g', {adornos: ['tallas', 'faroles']}],
  ['Fortaleza flotante', 'carraca', 'hierro', 'g', {adornos: ['pinchos', 'cadenas'], estilo: 'guerra'}],
  ['Bergantín corsario', 'bergantin', 'noble', 'p', {adornos: ['escudos']}],
  ['Bergantín negrero del miedo', 'bergantin', 'tosca', 'm', {adornos: ['cadenas', 'calaveras']}],
  ['Bergantín de la Marina', 'bergantin', 'marina', 'm', {adornos: ['faroles']}],
  ['Goleta correo', 'goleta', 'normal', 'p', {}],
  ['Goleta de contrabando', 'goleta', 'tosca', 'p', {proa: 'afilada'}],
  ['Goleta de hielo', 'goleta', 'hielo', 'p', {adornos: ['faroles']}],
  ['Fragata de escolta', 'fragata', 'normal', 'm', {}],
  ['Fragata de la Marina', 'fragata', 'marina', 'm', {adornos: ['estandartes']}],
  ['Fragata espolón', 'fragata', 'hierro', 'm', {proa: 'espolon', adornos: ['pinchos']}],
  ['Navío almirante', 'navio', 'marina', 'g', {adornos: ['estandartes', 'faroles', 'tallas']}],
  ['Navío de línea', 'navio', 'noble', 'g', {}],
  ['Acorazado de vapor', 'navio', 'hierro', 'g', {aparejo: 'paletas', proa: 'espolon'}],
  ['Navío del rey muerto', 'navio', 'hueso', 'g', {adornos: ['calaveras', 'pinchos']}],
  ['Balandra pesquera', 'balandra', 'tosca', 'p', {}],
  ['Balandra de recreo', 'balandra', 'oro', 'p', {adornos: ['faroles']}],
  ['Balandra pirata', 'balandra', 'noble', 'p', {adornos: ['calaveras'], estilo: 'guerra'}],
  ['Junco del dragón', 'junco', 'noble', 'm', {adornos: ['estandartes', 'tallas']}],
  ['Junco mercante', 'junco', 'normal', 'p', {}],
  ['Junco imperial', 'junco', 'oro', 'g', {adornos: ['faroles', 'estandartes', 'tallas']}],
  ['Junco de jade', 'junco', 'hielo', 'm', {adornos: ['conchas']}],
  ['Dhow de las especias', 'dhow', 'normal', 'p', {}],
  ['Dhow del sultán', 'dhow', 'oro', 'm', {adornos: ['faroles', 'tallas']}],
  ['Dhow de las perlas', 'dhow', 'coral', 'p', {adornos: ['conchas']}],
  ['Drakkar vikingo', 'drakkar', 'normal', 'p', {}],
  ['Drakkar del jarl', 'drakkar', 'noble', 'm', {adornos: ['escudos', 'tallas']}],
  ['Drakkar de escarcha', 'drakkar', 'hielo', 'm', {proa: 'espolon', adornos: ['escudos', 'pinchos']}],
  ['Drakkar de huesos', 'drakkar', 'hueso', 'm', {adornos: ['escudos', 'calaveras']}],
  ['Trirreme de combate', 'galera', 'normal', 'm', {adornos: ['escudos']}],
  ['Galera imperial', 'galera', 'oro', 'g', {adornos: ['estandartes', 'tallas', 'faroles']}],
  ['Galera de condenados', 'galera', 'tosca', 'm', {adornos: ['cadenas', 'pinchos']}],
  ['Vapor de río', 'paletas', 'marina', 'm', {adornos: ['faroles']}],
  ['Vapor de lujo', 'paletas', 'oro', 'm', {popa: 'galeria', adornos: ['estandartes', 'faroles']}],
  ['Vapor acorazado', 'paletas', 'hierro', 'g', {adornos: ['cadenas'], estilo: 'guerra'}],
  ['Barcaza de carga', 'barcaza', 'tosca', 'p', {}],
  ['Barcaza de río', 'barcaza', 'normal', 'm', {aparejo: 'remos'}],
  ['Balsa de náufragos', 'balsa', 'tosca', 'p', {}],
  ['Gran balsa pirata', 'balsa', 'noble', 'm', {aparejo: 'latina', adornos: ['calaveras', 'faroles']}],
  ['Cordero viajero', 'cordero', 'normal', 'p', {}],
  ['León de los mares', 'leon', 'normal', 'm', {adornos: ['estandartes']}],
  ['León dorado', 'leon', 'oro', 'g', {adornos: ['faroles', 'tallas']}],
  ['Ballena alegre', 'ballena', 'normal', 'm', {}],
  ['Ballena de guerra', 'ballena', 'hierro', 'g', {adornos: ['pinchos', 'cadenas'], estilo: 'guerra'}],
  ['Serpiente marina', 'serpiente', 'normal', 'm', {}],
  ['Serpiente de hueso', 'serpiente', 'hueso', 'g', {aparejo: 'junco', adornos: ['calaveras']}],
  ['Tortuga acorazada', 'tortuga', 'normal', 'g', {adornos: ['faroles']}],
  ['Cisne blanco', 'cisne', 'marina', 'p', {}],
  ['Cisne de cristal', 'cisne', 'hielo', 'm', {adornos: ['faroles']}],
  ['Tiburón cazador', 'tiburon', 'normal', 'm', {adornos: ['cadenas']}],
  ['Tiburón de acero', 'tiburon', 'hierro', 'm', {aparejo: 'paletas'}],
  ['Pulpo de las profundidades', 'pulpo', 'normal', 'm', {}],
  ['Pulpo fantasma', 'pulpo', 'fantasma', 'g', {adornos: ['calaveras']}]
];

export const CATALOGO_DISENOS = LISTA.map(([nombre, familia, material, tamano, c]) => {
  const d = deFamilia(familia, material, c.adornos);
  for (const k of ['proa', 'popa', 'aparejo']) if (c[k]) d[k] = c[k];
  return {id: nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-'), nombre, diseno: d,
    estilo: c.estilo || FAMILIAS[familia].estilo, tamano, calidad: material};
});
export const FILTROS = {estilo: ['Estilo', ESTILOS], tamano: ['Tamaño', TAMANOS], calidad: ['Calidad', Object.fromEntries(Object.entries(MATERIALES).map(([k, m]) => [k, m.nombre]))]};
/* texto en el que busca el buscador */
export const textoDe = x => [x.nombre, FAMILIAS[x.diseno.familia].nombre, MATERIALES[x.calidad].nombre, ESTILOS[x.estilo]].join(' ');
