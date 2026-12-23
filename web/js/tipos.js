/* Cambiar el tipo de una ficha (país, reino, ciudad, tripulación, personaje…). Es una capa encima de lo generado:
   data/tipos.json (decidido y seguro) y, por encima, las correcciones «tipo~<id>» hechas con el lápiz.
   La ficha conserva su id, así que los enlaces siguen valiendo; aquí se recolocan grupos, miembros y menú.
   La primera parte no usa el DOM (se puede probar con Node). */
(function (raiz) {
'use strict';
const LISTA = [['personaje', 'Personaje'], ['dios', 'Dios'], ['pais', 'País'], ['reino', 'Reino'], ['ciudad', 'Ciudad'], ['tripulacion', 'Tripulación'],
  ['organizacion', 'Organización'], ['suborganizacion', 'Suborganización'], ['lugar', 'Lugar'], ['objeto', 'Objeto'], ['arma', 'Arma legendaria'], ['suceso', 'Suceso']];
const NOMBRE = Object.assign(Object.fromEntries(LISTA), {grupo: 'Grupo'});
const RAIZ = {pais: 'Países', reino: 'Reinos', ciudad: 'Reinos', tripulacion: 'Piratas', organizacion: 'Organizaciones', suborganizacion: 'Organizaciones'};
const esGrupo = t => t in RAIZ;
const esPersona = t => t === 'personaje' || t === 'dios';
const colador = new Intl.Collator('es', {sensitivity: 'base', numeric: true});
/* a qué puede pertenecer cada tipo: etiqueta, si es obligatorio y qué fichas valen */
const PADRES = {
  ciudad: {texto: 'País o reino', obligatorio: true, vale: ['pais', 'reino']},
  suborganizacion: {texto: 'Organización', obligatorio: true, vale: ['organizacion', 'suborganizacion']},
  personaje: {texto: 'Grupo al que pertenece', vale: ['pais', 'reino', 'ciudad', 'tripulacion', 'organizacion', 'suborganizacion', 'grupo']},
  dios: {texto: 'Grupo al que pertenece', vale: ['pais', 'reino', 'ciudad', 'tripulacion', 'organizacion', 'suborganizacion', 'grupo']},
  arma: {texto: 'Portador actual', vale: ['personaje', 'dios']}
};

/* el tipo «fino»: un grupo es país, reino, ciudad, tripulación… según su ruta */
function clase(e) {
  if (e.tipo !== 'grupo') return e.tipo;
  const r = e.ruta || [], hondo = r.length > 2;
  if (r[0] === 'Países') return hondo ? 'ciudad' : 'pais';
  if (r[0] === 'Reinos') return hondo ? 'ciudad' : 'reino';
  if (r[0] === 'Piratas') return 'tripulacion';
  if (r[0] === 'Organizaciones') return hondo ? 'suborganizacion' : 'organizacion';
  return 'grupo';
}
/* para chips y categorías solo «País» se distingue de «Grupo» */
const chip = e => clase(e) === 'pais' ? 'pais' : e.tipo;

function grupoPadre(ent, g) {
  if (!g.ruta || g.ruta.length < 3) return null;
  const k = g.ruta.slice(0, -1).join('\x1f');
  return Object.values(ent).find(x => x.tipo === 'grupo' && x.id !== g.id && (x.ruta || []).join('\x1f') === k) || null;
}
function padre(ent, e) {
  if (e.tipo === 'grupo') { const p = grupoPadre(ent, e); return p ? p.id : ''; }
  if (e.tipo === 'arma') return (e.portador && e.portador.id) || '';
  const c = (e.clasificacion || [])[0];
  return c ? c.subgrupo_id || c.grupo_id || '' : '';
}
const firma = (ent, e) => clase(e) + '|' + padre(ent, e);
const antes = new Map();             // id -> firma de antes de aplicar la capa

function clasifica(ent, g) {
  const p = g.ruta.length > 2 ? grupoPadre(ent, g) : null;
  return p ? {categoria: g.ruta[0], grupo: p.nombre, grupo_id: p.id, subgrupo: g.nombre, subgrupo_id: g.id}
    : {categoria: g.ruta[0], grupo: g.nombre, grupo_id: g.id, subgrupo: null, subgrupo_id: null};
}

/* ---------- menú ---------- */
function sacar(lista, id, disolver, out) {
  for (let i = 0; i < lista.length; i++) {
    const n = lista[i];
    if (n.hijos) sacar(n.hijos, id, disolver, out);
    if (n.id === id) {
      out.push(n);
      const hijos = disolver && n.hijos ? n.hijos : [];
      lista.splice(i, 1, ...hijos); i += hijos.length - 1;
    }
  }
  return out;
}
function buscar(lista, id) {
  for (const n of lista) {
    if (n.id === id && n.hijos) return n;
    const x = n.hijos && buscar(n.hijos, id);
    if (x) return x;
  }
  return null;
}
function categoria(menu, nombre) {
  let c = menu.find(n => !n.id && n.nombre === nombre);
  if (!c) {
    c = {nombre, tipo: 'categoria', hijos: []};
    const i = menu.findIndex(n => n.nombre === 'Reinos');
    if (nombre === 'Países') menu.splice(i < 0 ? 0 : i, 0, c); else menu.push(c);
  }
  return c;
}
function meter(lista, n) {
  const i = lista.findIndex(x => x.tipo === n.tipo && colador.compare(x.nombre, n.nombre) > 0);
  lista.splice(i < 0 ? lista.length : i, 0, n);
}
const marca = e => ({k: 'menu~' + e.id, h: '', e: 'Menú › ' + e.nombre, t: 'menu', actual: e.nombre, ficha: (e.m || {}).ficha, nom: (e.m || {}).nom});
function nodoPersona(e) { const n = {id: e.id, nombre: e.nombre, tipo: 'persona', retrato: e.retrato, m: marca(e)}; if (e.estado) n.estado = e.estado; return n; }

/* ---------- aplicar un cambio ---------- */
function mover(C, e, tipo, p, tocados) {
  const ent = C.ent, id = e.id, grupos = Object.values(ent).filter(x => x.tipo === 'grupo');
  const eraGrupo = e.tipo === 'grupo', eraArma = e.tipo === 'arma';
  const viejo = eraGrupo ? grupoPadre(ent, e) : null, hijos = eraGrupo ? (e.subgrupos || []).map(i => ent[i]).filter(Boolean) : [];
  const gente = eraGrupo ? (e.miembros || []).slice() : [];
  const quitarSub = () => grupos.forEach(g => { if ((g.subgrupos || []).includes(id)) { g.subgrupos = g.subgrupos.filter(i => i !== id); tocados.add(g.id); } });
  const quitarMiembro = () => grupos.forEach(g => { if ((g.miembros || []).includes(id)) { g.miembros = g.miembros.filter(i => i !== id); tocados.add(g.id); } });
  const recolocar = (g, base) => { g.ruta = base.concat(g.nombre); g.categoria = base[0]; tocados.add(g.id); (g.subgrupos || []).forEach(i => ent[i] && recolocar(ent[i], g.ruta)); };
  tocados.add(id);
  if (esGrupo(tipo)) {
    quitarSub(); quitarMiembro();
    if (!eraGrupo) Object.assign(e, {miembros: [], subgrupos: [], origen: 'web'});
    delete e.clasificacion; delete e.estado; delete e.muerte;
    e.tipo = 'grupo';
    const base = p ? p.ruta : [RAIZ[tipo]];
    e.ruta = base.concat(e.nombre); e.categoria = e.ruta[0];
    (e.subgrupos || []).forEach(i => ent[i] && recolocar(ent[i], e.ruta));
    if (p) { p.subgrupos = (p.subgrupos || []).concat(id); tocados.add(p.id); }
  } else {
    if (eraGrupo) {
      quitarSub();
      for (const h of hijos) { recolocar(h, viejo ? viejo.ruta : [e.ruta[0]]); if (viejo) viejo.subgrupos = viejo.subgrupos.concat(h.id); }
      if (viejo) { viejo.miembros = [...new Set((viejo.miembros || []).concat(gente))]; tocados.add(viejo.id); }
      gente.forEach(i => tocados.add(i));
      delete e.ruta; delete e.categoria; delete e.miembros; delete e.subgrupos;
    }
    quitarMiembro();
    if (esPersona(tipo)) {
      e.clasificacion = [p ? clasifica(ent, p) : {categoria: tipo === 'dios' ? 'Dioses' : 'Otros', grupo: null, grupo_id: null, subgrupo: null, subgrupo_id: null}];
      if (p) { p.miembros = (p.miembros || []).concat(id); tocados.add(p.id); }
    } else { delete e.clasificacion; delete e.estado; delete e.muerte; }
    if (eraArma && tipo !== 'arma') {
      Object.values(ent).forEach(x => { if (x.armas) x.armas = x.armas.filter(i => i !== id); });
      delete e.portador; delete e.anteriores; delete e.historia; delete e.poderes;
    }
    if (tipo === 'arma') {
      const texto = e.resumen;
      e.m = Object.assign({}, e.m, {historia: [], anteriores: [], poderes: []});
      Object.assign(e, {icono: e.icono || 'broadsword', historia: [], anteriores: [], poderes: texto && !eraArma ? [{texto, fuente: e.fuente || ''}] : [],
        portador: p ? {nombre: p.nombre, id: p.id, duda: false, fuente: ''} : null});
      e.resumen = p ? 'Portador actual: ' + p.nombre : 'Portador actual desconocido';
      if (p) p.armas = (p.armas || []).concat(id);
    }
    e.tipo = tipo;
  }
  /* menú */
  const quitados = sacar(C.menu, id, !esGrupo(tipo), []);
  if (esGrupo(tipo)) {
    const n = quitados.find(x => x.hijos) || {id, nombre: e.nombre, tipo: 'grupo', hijos: [], m: marca(e)};
    const destino = (p && buscar(C.menu, p.id)) || categoria(C.menu, e.ruta[0]);
    meter(destino.hijos, n);
  } else if (esPersona(tipo)) {
    const destino = (p && buscar(C.menu, p.id)) || categoria(C.menu, tipo === 'dios' ? 'Dioses' : 'Otros');
    meter(destino.hijos, nodoPersona(e));
  }
}

/* cambios: [{id, tipo, padre, antes}] ; si hay dos del mismo id manda el último */
function aplicar(C, cambios) {
  antes.clear();
  const porId = new Map(), avisos = [], tocados = new Set();
  for (const c of cambios || []) if (c && c.id && NOMBRE[c.tipo]) porId.set(c.id, c);
  const turno = c => ['pais', 'reino', 'organizacion', 'tripulacion'].includes(c.tipo) ? 0 : esGrupo(c.tipo) ? 1 : 2;
  for (const c of [...porId.values()].sort((a, b) => turno(a) - turno(b))) {
    const e = C.ent[c.id];
    if (!e) continue;
    const ahora = firma(C.ent, e), quiere = c.tipo + '|' + (c.padre || '');
    antes.set(c.id, ahora);
    const aviso = motivo => avisos.push({clave: 'tipo~' + c.id, etiqueta: 'Tipo de ' + e.nombre, op: 'tipo', nuevo: NOMBRE[c.tipo], ahora: motivo});
    /* los apuntes (lo generado) dicen ahora otra cosa que cuando se cambió: se respeta lo puesto y se avisa */
    if (c.antes && ahora !== c.antes && ahora !== quiere) aviso(NOMBRE[clase(e)]);
    if (ahora === quiere) continue;
    const regla = PADRES[c.tipo];
    let p = regla && c.padre ? C.ent[c.padre] : null;
    if (p && (p.id === e.id || !regla.vale.includes(clase(p)))) p = null;
    if (regla && regla.obligatorio && !p) { aviso('no está la ficha a la que pertenecía'); continue; }
    mover(C, e, c.tipo, p, tocados);
  }
  if (!tocados.size) return avisos;
  /* clasificaciones de quien pertenece a un grupo que se ha movido, y cuentas de los resúmenes */
  for (const e of Object.values(C.ent)) {
    if (e.clasificacion) e.clasificacion = e.clasificacion.map(c => {
      const gid = c.subgrupo_id || c.grupo_id;
      if (!gid || !(tocados.has(gid) || tocados.has(c.grupo_id) || tocados.has(e.id))) return c;
      const g = C.ent[gid];
      return g && g.tipo === 'grupo' && g.ruta ? clasifica(C.ent, g) : {categoria: 'Otros', grupo: null, grupo_id: null, subgrupo: null, subgrupo_id: null};
    });
    if (e.tipo === 'grupo' && tocados.has(e.id)) {
      const cuenta = e.miembros.length + ' personaje(s) de los apuntes en este grupo' + (e.subgrupos.length ? ' y ' + e.subgrupos.length + ' subgrupo(s).' : '.');
      e.resumen = String(e.resumen || '').replace(/\s*\d+ personaje\(s\) de los apuntes.*$/, '');
      e.resumen = (e.resumen ? e.resumen + ' ' : '') + cuenta;
    }
  }
  for (let i = C.menu.length - 1; i >= 0; i--) if (!C.menu[i].id && C.menu[i].hijos && !C.menu[i].hijos.length) C.menu.splice(i, 1);
  return avisos;
}

/* ---------- diálogo del lápiz (solo editores) ---------- */
function dialogo(id) {
  const W = raiz.Wiki, N = raiz.Editables.nucleo, K = raiz.Correcciones, ent = W.D.ent, e = ent[id], esc = W.esc;
  if (!e) return;
  const actual = clase(e), padreActual = padre(ent, e);
  const d = N.dialogo('<h2>Cambiar tipo</h2><p class="apagado">' + esc(e.nombre) + ' · ahora: ' + esc(NOMBRE[actual]) + '</p>' +
    '<label>Tipo<select name="tipo">' + LISTA.map(([v, t]) => '<option value="' + v + '"' + (v === actual ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
    '<label class="tp-padre"><span></span><select name="padre"></select></label>' +
    '<label>Motivo (opcional)<input name="motivo" maxlength="200" autocomplete="off"></label>' +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
      const tipo = f.tipo.value, p = PADRES[tipo] ? f.padre.value : '';
      if (PADRES[tipo] && PADRES[tipo].obligatorio && !p) { f.padre.focus(); return false; }
      if (tipo + '|' + p === actual + '|' + padreActual) return;
      const texto = NOMBRE[actual] + ' → ' + NOMBRE[tipo] + (p ? ' (de ' + ent[p].nombre + ')' : '');
      K.guardarTipo(id, {tipo, padre: p}, e.nombre, texto, antes.get(id) || actual + '|' + padreActual, f.motivo.value.trim());
    });
  const f = d.querySelector('form'), caja = d.querySelector('.tp-padre');
  const opciones = () => {
    const r = PADRES[f.tipo.value];
    caja.hidden = !r;
    if (!r) return;
    caja.querySelector('span').textContent = r.texto + (r.obligatorio ? '' : ' (opcional)');
    const rotulo = x => x.tipo === 'grupo' ? (x.ruta || []).slice(1).join(' › ') || x.nombre : x.nombre;
    const lista = Object.values(ent).filter(x => x.id !== id && r.vale.includes(clase(x))).sort((a, b) => colador.compare(rotulo(a), rotulo(b)));
    f.padre.innerHTML = '<option value="">' + (r.obligatorio ? 'Elige…' : '(ninguno)') + '</option>' +
      lista.map(x => '<option value="' + x.id + '"' + (x.id === padreActual ? ' selected' : '') + '>' + esc(rotulo(x)) + '</option>').join('');
    f.padre.required = !!r.obligatorio;
  };
  f.tipo.onchange = opciones; opciones();
}

raiz.Tipos = {clasifica, LISTA, NOMBRE, PADRES, clase, chip, padre, firma, aplicar, dialogo};
})(typeof window !== 'undefined' ? window : globalThis);
