/* Catálogos del astillero (muebles del interior y elementos de cubierta): categorías, sugeridos por habitación,
   búsqueda por nombre tolerante a faltas y recientes. Sin three.js ni DOM, para poder probarlo con Node. */

const de = t => t.split(' ');

/* [clave, nombre, tipos] — un tipo puede estar en varias categorías */
export const CAT_MUEBLES = [
  ['dormir', 'Dormir', de('cama_simple litera hamaca cama_capitan')],
  ['cocina', 'Cocina y comedor', de('fogon_cocina caldero alacena mesa_comedor mesa mesa_redonda silla banco taburete barril sacos cubo_agua')],
  ['almacen', 'Almacén', de('barril pila_barriles caja pila_cajas sacos cofre cofre_grande rollo_cuerda cubo_agua barril_polvora heno')],
  ['armas', 'Armas y cañones', de('canon_interior pila_balas barril_polvora armero armario_armas')],
  ['calabozo', 'Calabozo', de('celda banco cubo_agua letrina')],
  ['taller', 'Taller', de('banco_trabajo yunque fragua herramientas_pared rollo_cuerda')],
  ['enfermeria', 'Enfermería', de('camilla botiquin lavabo tina_bano')],
  ['tesoro', 'Tesoro', de('pila_monedas cofre_tesoro_abierto cofre cofre_grande')],
  ['establo', 'Establo', de('cuadra_establo pesebre heno')],
  ['bano', 'Baño', de('tina_bano letrina lavabo cubo_agua')],
  ['mesas', 'Mesas y asientos', de('mesa_comedor mesa mesa_redonda escritorio mesa_cartas banco_trabajo silla banco taburete')],
  ['estanterias', 'Estanterías y armarios', de('estanteria libreria alacena armario armario_armas armero botiquin')],
  ['pared', 'Pared', de('ojo_buey puerta_madera ventana_camarote lampara_pared herramientas_pared')],
  ['iluminacion', 'Iluminación', de('lampara_techo farol_mesa lampara_pared')],
  ['decoracion', 'Decoración', de('alfombra_2x2 alfombra_3x2 columna escalera_cubiertas ojo_buey ventana_camarote pila_monedas')]
];

export const CAT_CUBIERTA = [
  ['armas', 'Armas', de('canon_cubierta')],
  ['navegacion', 'Gobierno y navegación', de('timon_rueda catalejo_tripode mesa_mapas campana')],
  ['maniobra', 'Anclas y cabos', de('ancla cabrestante rollo_cuerda red_carga')],
  ['carga', 'Carga', de('barril pila_barriles caja pila_cajas sacos red_carga')],
  ['cofres', 'Cofres', de('cofre cofre_grande')],
  ['vida', 'Vida a bordo', de('cocina_exterior cubo_agua barril mesa_mapas')],
  ['avisos', 'Luz y avisos', de('farol_poste campana')],
  ['botes', 'Botes y escotillas', de('bote_salvavidas escotilla')]
];

/* muebles propios de cada tipo de habitación, en el orden en que se enseñan («vacia» no tiene) */
export const SUGERIDOS = {
  camarote: de('cama_simple litera hamaca armario mesa taburete silla cofre ojo_buey lampara_techo alfombra_2x2'),
  camarote_capitan: de('cama_capitan escritorio silla libreria armario alfombra_2x2 alfombra_3x2 ventana_camarote farol_mesa lampara_techo mesa_cartas cofre_grande puerta_madera'),
  cocina: de('fogon_cocina caldero alacena mesa taburete barril sacos cubo_agua estanteria caja lampara_techo'),
  comedor: de('mesa_comedor mesa_redonda mesa silla banco taburete alacena armario alfombra_3x2 farol_mesa lampara_techo ojo_buey barril'),
  almacen: de('barril pila_barriles caja pila_cajas sacos cofre cofre_grande rollo_cuerda cubo_agua estanteria'),
  bodega_carga: de('pila_barriles pila_cajas barril caja sacos cofre_grande rollo_cuerda columna escalera_cubiertas pila_balas'),
  calabozo: de('celda banco cubo_agua lampara_pared puerta_madera taburete mesa letrina'),
  armeria: de('armero armario_armas banco_trabajo pila_balas barril_polvora canon_interior taburete herramientas_pared lampara_techo'),
  enfermeria: de('camilla botiquin armario mesa silla lavabo tina_bano cubo_agua estanteria lampara_techo'),
  cubierta_canones: de('canon_interior pila_balas barril_polvora cubo_agua rollo_cuerda columna escalera_cubiertas lampara_techo'),
  taller: de('fragua yunque banco_trabajo herramientas_pared cubo_agua taburete caja barril rollo_cuerda lampara_pared'),
  biblioteca: de('libreria estanteria mesa escritorio silla taburete alfombra_2x2 farol_mesa lampara_techo ventana_camarote'),
  sala_tesoro: de('pila_monedas cofre_tesoro_abierto cofre cofre_grande armario alfombra_2x2 lampara_techo'),
  santabarbara: de('barril_polvora pila_balas caja sacos canon_interior lampara_pared puerta_madera'),
  sala_mapas: de('mesa_cartas escritorio silla estanteria libreria farol_mesa lampara_techo ventana_camarote'),
  establo: de('cuadra_establo pesebre heno cubo_agua sacos barril herramientas_pared lampara_pared'),
  bano: de('tina_bano letrina lavabo cubo_agua taburete armario ojo_buey lampara_pared')
};

/* otras palabras por las que se busca una pieza */
const SINONIMOS = {
  cama_simple: 'camastro', litera: 'camas', hamaca: 'coy', barril: 'tonel', pila_barriles: 'toneles', barril_polvora: 'tonel', canon_interior: 'canon', canon_cubierta: 'artilleria',
  pila_balas: 'municion canon', celda: 'carcel jaula barrotes preso', fogon_cocina: 'horno', caldero: 'olla', lampara_techo: 'luz candil', farol_mesa: 'luz candil lampara', lampara_pared: 'luz candil farol',
  farol_poste: 'luz lampara', ojo_buey: 'ventana claraboya', sacos: 'saco costal', cofre: 'arcon baul', cofre_grande: 'arcon baul', cofre_tesoro_abierto: 'arcon baul oro', pila_monedas: 'oro joyas tesoro',
  libreria: 'libros', estanteria: 'estante balda', alfombra_2x2: 'tapete', alfombra_3x2: 'tapete', banco: 'asiento', taburete: 'asiento', silla: 'asiento', letrina: 'retrete vater', tina_bano: 'banera',
  bote_salvavidas: 'barca chalupa', timon_rueda: 'rueda', catalejo_tripode: 'telescopio', heno: 'paja', cuadra_establo: 'caballo animales', botiquin: 'medicinas', armero: 'espadas mosquetes rifles', columna: 'poste'
};

/* minúsculas, sin tildes ni eñes (así «cañon», «canon» y «cañón» son lo mismo) */
export const limpiar = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/* distancia de edición (letras cambiadas, de más, de menos o intercambiadas) entre q y el mejor COMIENZO de p */
function distPrefijo(q, p) {
  let ant2 = null, ant = Array.from({length: p.length + 1}, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const fila = [i];
    for (let j = 1; j <= p.length; j++) {
      let v = Math.min(ant[j] + 1, fila[j - 1] + 1, ant[j - 1] + (q[i - 1] === p[j - 1] ? 0 : 1));
      if (ant2 && j > 1 && q[i - 1] === p[j - 2] && q[i - 2] === p[j - 1]) v = Math.min(v, ant2[j - 2] + 1);
      fila.push(v);
    }
    ant2 = ant; ant = fila;
  }
  return Math.min(...ant);
}
const faltasAdmitidas = q => q.length < 4 ? 0 : q.length < 7 ? 1 : 2;
/* puntos de una palabra buscada contra una palabra de la pieza (menor = mejor; null = no vale) */
function puntos(q, p) {
  if (p.startsWith(q)) return 0;
  if (q.length >= 3 && p.includes(q)) return 0.5;
  if (q.endsWith('s') && q.length > 3 && p.startsWith(q.slice(0, -1))) return 0.2;     // plurales
  const f = faltasAdmitidas(q);
  if (!f) return null;
  const d = distPrefijo(q, p);
  return d <= f ? d + 1 : null;
}
const VACIAS = new Set(['de', 'del', 'la', 'el', 'para']);
/* items [{tipo, nombre}] que casan con el texto, los mejores primero. Todas las palabras buscadas tienen que casar. */
export function buscar(items, texto) {
  let q = limpiar(texto).split(' ').filter(Boolean);
  if (q.length > 1) q = q.filter(w => !VACIAS.has(w));
  if (!q.length) return items.slice();
  const r = [];
  items.forEach((it, orden) => {
    const nombre = limpiar(it.nombre).split(' '), extra = limpiar(SINONIMOS[it.tipo] || '').split(' ').filter(Boolean);
    let total = 0;
    for (const w of q) {
      let mejor = null;
      nombre.forEach((p, k) => { const s = puntos(w, p); if (s != null && (mejor == null || s + k * 0.01 < mejor)) mejor = s + k * 0.01; });
      for (const p of extra) { const s = puntos(w, p); if (s != null && (mejor == null || s + 0.3 < mejor)) mejor = s + 0.3; }
      if (mejor == null) return;
      total += mejor;
    }
    r.push({it, total, orden});
  });
  /* si hay coincidencias buenas, las aproximadas sobran («baril» no debe traer otras cosas) */
  const min = Math.min(...r.map(x => x.total));
  return r.filter(x => x.total <= min + 1).sort((a, b) => a.total - b.total || a.orden - b.orden).map(x => x.it);
}

/* qué piezas se ven: con texto se busca en todo; si no, manda la pestaña («sug», «todos» o una categoría) */
export function filtrar(items, categorias, {texto = '', cat = 'todos', sugeridos = null} = {}) {
  if (limpiar(texto)) return buscar(items, texto);
  if (cat === 'sug' && sugeridos) {
    const por = new Map(items.map(i => [i.tipo, i]));
    return sugeridos.map(t => por.get(t)).filter(Boolean);
  }
  const c = categorias.find(x => x[0] === cat);
  return c ? items.filter(i => c[2].includes(i.tipo)) : items.slice();
}

export const MAX_RECIENTES = 6;
export const meterReciente = (lista, tipo) => [tipo, ...lista.filter(t => t !== tipo)].slice(0, MAX_RECIENTES);
