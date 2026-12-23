/* Correcciones hechas desde la web: una capa encima del contenido generado (los JSON de data/ no se tocan).
   Cada corrección guarda la huella del texto que sustituyó: si los apuntes lo cambian, deja de aplicarse y se avisa.
   Nada se borra: «ocultar» y «restaurar» solo cambian la capa. El mismo cálculo está en scripts/leer_correcciones.py. */
window.Correcciones = (function () {
'use strict';
const REST = 'https://firestore.googleapis.com/v1/projects/rol-wiki/databases/(default)/documents/correcciones';
const CACHE = 'correcciones.v1';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

let mapa = new Map();               // clave -> corrección activa
let conocidas = new Set();          // todas las claves que han existido, también las restauradas
let metas = [];                     // lo que hay detrás de cada lápiz pintado

function huella(s) {
  const b = new TextEncoder().encode(String(s == null ? '' : s));
  let h = 2166136261;
  for (const x of b) { h ^= x; h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0') + '-' + b.length;
}
const sinCuenta = s => String(s || '').replace(/\s*\d+ personaje\(s\) de los apuntes.*$/, '');
const firmaFicha = e => sinCuenta(e.resumen) + '\x1f' + Object.keys(e.datos || {}).sort().map(k => k + '=' + e.datos[k]).join('\x1f');
const firmaArco = a => [a.titulo || ''].concat(a.resumen || []).join('\x1f');
const textoRev = c => [c.dato, c.yo, c.amigo, c.detalle].map(x => x || '').join('|');

function poner(lista) {
  conocidas = new Set(lista.filter(c => c && c.clave).map(c => c.clave));
  mapa = new Map(lista.filter(c => c && c.activa && c.clave).map(c => [c.clave, c]));
}
/* solo para pruebas en este ordenador, con el emulador de Firebase */
function base() {
  try { if (location.hostname === '127.0.0.1' && localStorage.getItem('emulador')) return REST.replace('https://firestore.googleapis.com', 'http://127.0.0.1:8089'); } catch (e) { /* sin almacenamiento */ }
  return REST;
}
/* lectura pública, sin cargar Firebase; si falla se usa lo último visto */
async function cargar() {
  try {
    const todo = [];
    let pagina = '';
    do {
      const r = await fetch(base() + '?pageSize=300&key=' + window.FIREBASE_CONFIG.apiKey + (pagina ? '&pageToken=' + pagina : ''), {signal: AbortSignal.timeout(6000)});
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      for (const doc of d.documents || []) {
        todo.push(Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue) : v.stringValue])));
      }
      pagina = d.nextPageToken || '';
    } while (pagina);
    poner(todo);
    try { localStorage.setItem(CACHE, JSON.stringify(todo)); } catch (e) { /* sin caché */ }
  } catch (e) {
    try { poner(JSON.parse(localStorage.getItem(CACHE)) || []); } catch (e2) { poner([]); }
    if (location.hostname !== '127.0.0.1') console.warn('No se han podido leer las correcciones', e);
  }
}

/* ---------- aplicar la capa ---------- */
function aplicar(crudo) {
  const avisos = [], resueltas = [];
  const activa = k => mapa.get(k);
  const aviso = (c, ahora) => avisos.push({clave: c.clave, etiqueta: c.etiqueta, op: c.op, nuevo: c.nuevo || '', ahora: ahora || ''});
  /* dato con sitio fijo (resumen, una fila de datos, un título…) */
  function campo(clave, valor, etiqueta) {
    const c = activa(clave), h = huella(valor), r = {valor, oculto: false, m: {k: clave, h, e: etiqueta, t: 'campo', actual: valor}};
    if (!c) return r;
    if (c.h === h) {
      if (c.op === 'ocultar') r.oculto = true;
      else if (c.op === 'corregir') { r.valor = r.m.actual = c.nuevo; r.m.corregido = true; }
    } else if (!(c.op === 'corregir' && c.nuevo === valor)) aviso(c, valor);
    return r;
  }
  /* lista de párrafos: cada uno se reconoce por su propio texto */
  function parrafos(prefijo, lista, texto, etiqueta, ponerTexto) {
    const usadas = new Set(), salida = [];
    for (const item of lista || []) {
      const t = texto(item), h = huella(t), clave = prefijo + '~' + h, c = activa(clave);
      const m = {k: clave, h, e: etiqueta, t: 'parrafo', actual: t};
      let x = item;
      if (c) {
        usadas.add(clave);
        if (c.op === 'ocultar') continue;
        if (c.op === 'corregir') { x = ponerTexto(item, c.nuevo); m.actual = c.nuevo; m.corregido = true; }
      }
      salida.push({x, m});
    }
    for (const c of mapa.values()) {
      if (c.op === 'corregir' && c.clave.startsWith(prefijo + '~') && !usadas.has(c.clave) && !(lista || []).some(i => texto(i) === c.nuevo)) aviso(c, '');
    }
    return salida;
  }
  const suelto = (x, v) => v;

  /* 1. fichas ocultas enteras */
  const ocultas = new Set();
  for (const e of Object.values(crudo.ent)) {
    // «ocultar» desde el lápiz del nombre (nom~) también oculta la ficha entera
    for (const [clave, firma] of [['ent~' + e.id, firmaFicha(e)], ['nom~' + e.id, e.nombre]]) {
      const c = activa(clave);
      if (c && c.op === 'ocultar') { if (c.h === huella(firma)) ocultas.add(e.id); else aviso(c, e.nombre); }
    }
  }
  /* los personajes de un grupo oculto no desaparecen: suben al grupo de arriba */
  const heredados = g => (g.miembros || []).concat(...(g.subgrupos || []).filter(s => ocultas.has(s) && crudo.ent[s]).map(s => heredados(crudo.ent[s])));
  const subVisibles = g => [].concat(...(g.subgrupos || []).filter(s => crudo.ent[s]).map(s => ocultas.has(s) ? subVisibles(crudo.ent[s]) : [s]));
  const vivo = i => i && crudo.ent[i] && !ocultas.has(i);

  /* 2. fichas */
  const ent = {}, renombradas = new Map(), sinMuerte = new Set();
  for (const e0 of Object.values(crudo.ent)) {
    if (ocultas.has(e0.id)) continue;
    const e = Object.assign({}, e0), id = e.id, de = 'Ficha de ' + e0.nombre;
    const m = e.m = {ficha: {k: 'ent~' + id, h: huella(firmaFicha(e0)), e: de, t: 'ficha', actual: e0.nombre}};
    const nom = campo('nom~' + id, e0.nombre, e0.nombre + ' › nombre');
    m.nom = nom.m; e.nombre = nom.oculto ? e0.nombre : nom.valor;
    if (e.nombre !== e0.nombre) { e.otros = [e0.nombre]; renombradas.set(norm(e0.nombre), e.nombre); }
    if (e0.alias && e0.alias.length) {
      const a = campo('alias~' + id, e0.alias.join(', '), e0.nombre + ' › también');
      m.alias = a.m; e.alias = a.oculto ? [] : a.valor === e0.alias.join(', ') ? e0.alias : a.valor.split(',').map(x => x.trim()).filter(Boolean);
    }
    m.nom.ficha = m.ficha;
    e.datos = {}; m.datos = {};
    for (const k of Object.keys(e0.datos || {})) {
      const d = campo('dato~' + id + '~' + k, e0.datos[k], e0.nombre + ' › ' + k);
      if (!d.oculto) { e.datos[k] = d.valor; m.datos[k] = d.m; }
    }
    /* un resumen compuesto a partir de «Rol — Raza/clase» sigue a los datos corregidos */
    const compuesto = d => [d.Rol, d['Raza/clase']].filter(Boolean).join(' — ');
    let base = e0.resumen || '';
    if (base && base === compuesto(e0.datos || {})) base = compuesto(e.datos);
    if (base) { const r = campo('res~' + id, e0.resumen, e0.nombre + ' › resumen'); m.res = r.m; e.resumen = r.oculto ? '' : r.m.corregido ? r.valor : base; }
    else e.resumen = '';
    if (e0.muerte) {
      const d = campo('muerte~' + id, e0.muerte.detalle, e0.nombre + ' › muerte'); m.muerte = d.m;
      if (d.oculto) { delete e.muerte; delete e.estado; sinMuerte.add(norm(e0.nombre)); }
      else e.muerte = Object.assign({}, e0.muerte, {detalle: d.valor});
    }
    if (e0.apariciones) {
      const l = parrafos('apar~' + id, e0.apariciones, a => a.t, e0.nombre + ' › aparición', (a, t) => Object.assign({}, a, {t}));
      e.apariciones = l.map(y => y.x); m.apar = l.map(y => y.m);
      e.n_apariciones = e0.n_apariciones - (e0.apariciones.length - l.length);
    }
    e.relacionados = (e0.relacionados || []).filter(vivo);
    if (e0.armas) e.armas = e0.armas.filter(vivo);
    if (e0.tipo === 'arma') {
      const h = parrafos('arm~' + id + '~historia', e0.historia, x => x.texto, e0.nombre + ' › cómo cambió de manos', (x, texto) => Object.assign({}, x, {texto}));
      const p = parrafos('arm~' + id + '~datos', e0.poderes, x => x.texto, e0.nombre + ' › poderes y datos', (x, texto) => Object.assign({}, x, {texto}));
      e.historia = h.map(y => y.x); m.historia = h.map(y => y.m); e.poderes = p.map(y => y.x); m.poderes = p.map(y => y.m);
      const persona = (q, clave) => {
        if (q.id && !vivo(q.id)) return null;
        const d = campo(clave, q.nombre, e0.nombre + ' › portador');
        return d.oculto ? null : {x: d.valor === q.nombre ? q : Object.assign({}, q, {nombre: d.valor, id: null}), m: d.m};
      };
      const actual = e0.portador ? persona(e0.portador, 'port~' + id) : null;
      e.portador = actual ? actual.x : null; m.portador = actual && actual.m;
      const ant = (e0.anteriores || []).map(q => persona(q, 'ant~' + id + '~' + huella(q.nombre))).filter(Boolean);
      e.anteriores = ant.map(y => y.x); m.anteriores = ant.map(y => y.m);
      e.resumen = e.portador ? 'Portador actual: ' + e.portador.nombre : 'Portador actual desconocido';
    }
    if (e0.tipo === 'grupo') {
      e.miembros = [...new Set(heredados(e0))].filter(vivo); e.subgrupos = subVisibles(e0).filter(vivo);
      e.resumen = e.resumen.replace(/\d+(?= personaje\(s\) de los apuntes)/, e.miembros.length);
    }
    ent[id] = e;
  }
  /* nombres de grupo corregidos u ocultos en las clasificaciones y rutas */
  for (const e of Object.values(ent)) {
    if (e.clasificacion) e.clasificacion = e.clasificacion.map(c => {
      const r = Object.assign({}, c);
      for (const [campoN, campoI] of [['grupo', 'grupo_id'], ['subgrupo', 'subgrupo_id']]) {
        if (!r[campoI]) continue;
        if (ocultas.has(r[campoI])) r[campoN] = r[campoI] = null; else r[campoN] = ent[r[campoI]].nombre;
      }
      return r;
    });
    if (e.tipo === 'grupo' && e.otros) e.ruta = e.ruta.slice(0, -1).concat(e.nombre);
  }

  /* 3. menú */
  const menu = [];
  const sinRepetir = l => l.filter((n, i) => !n.id || l.findIndex(x => x.id === n.id) === i);
  /* un grupo oculto deja su sitio a sus miembros; «quitar solo del menú» se lleva la rama entera */
  const nodos = l => sinRepetir([].concat(...l.map(n => {
    if (n.id && ocultas.has(n.id) && n.hijos) return nodos(n.hijos);
    const r = nodo(n);
    return r ? [r] : [];
  })));
  const nodo = n => {
    if (n.id && (ocultas.has(n.id) || (activa('menu~' + n.id) || {}).op === 'ocultar')) return null;
    const r = Object.assign({}, n);
    if (n.id && ent[n.id]) {
      r.nombre = ent[n.id].nombre; r.estado = ent[n.id].estado;
      r.m = {k: 'menu~' + n.id, h: '', e: 'Menú › ' + ent[n.id].nombre, t: 'menu', actual: ent[n.id].nombre, ficha: ent[n.id].m.ficha, nom: ent[n.id].m.nom};
    } else {
      const d = campo('menucat~' + n.nombre, n.nombre, 'Menú › ' + n.nombre);
      if (d.oculto) return null;
      r.nombre = d.valor; r.m = d.m;
    }
    if (n.hijos) r.hijos = nodos(n.hijos);
    return r;
  };
  menu.push(...nodos(crudo.menu));

  /* 4. árboles: fuera los nodos ocultos y sus líneas, nombres corregidos y muertes retiradas */
  const etiquetas = (crudo.arboles && crudo.arboles.etiquetas) || {};
  const arbol = codigo => podar(codigo, etiquetas, ocultas, renombradas, sinMuerte);
  let arboles = crudo.arboles;
  if (arboles && (ocultas.size || renombradas.size || sinMuerte.size)) {
    const etq = Object.assign({}, etiquetas);
    for (const [viejo, nuevo] of renombradas) if (etq[viejo]) etq[norm(nuevo)] = etq[viejo];
    arboles = Object.assign({}, arboles, {etiquetas: etq,
      familias: arboles.familias.map(f => Object.assign({}, f, {mermaid: arbol(f.mermaid), personajes: (f.personajes || []).filter(vivo)})),
      general: Object.assign({}, arboles.general, {mermaid: arbol(arboles.general.mermaid)})});
  }

  /* 5. por revisar */
  const items = [];
  for (const c0 of (crudo.contr && crudo.contr.items) || []) {
    const h = huella(textoRev(c0)), c = Object.assign({}, c0), k = 'rev~' + h, estado = activa(k);
    const etq = 'Por revisar › ' + c0.dato;
    if (estado && estado.op === 'ocultar') continue;
    c.m = {k, h, e: etq, t: 'rev', actual: c0.dato};
    c.campos = {};
    for (const f of ['dato', 'yo', 'amigo', 'detalle']) {
      if (!c0[f]) continue;
      const corr = activa(k + '~' + f);
      c.campos[f] = {k: k + '~' + f, h: huella(c0[f]), e: etq, t: 'parrafo', actual: c0[f]};
      if (corr && corr.op === 'corregir') { c[f] = c.campos[f].actual = corr.nuevo; }
      else if (corr && corr.op === 'ocultar') { delete c[f]; delete c.campos[f]; }
    }
    if (estado && estado.op === 'resuelto') { c.nota = estado.nuevo || ''; resueltas.push(c); } else items.push(c);
  }
  const contr = Object.assign({}, crudo.contr, {items});

  /* 6. historia y recompensas */
  let historia = crudo.historia;
  if (historia) {
    const H = historia = Object.assign({}, crudo.historia);
    H.m = {};
    if (H.introduccion) { const d = campo('hintro', H.introduccion, 'Historia › introducción'); H.introduccion = d.oculto ? '' : d.valor; H.m.intro = d.m; }
    if (H.ultimo) {
      const u = H.ultimo = Object.assign({}, H.ultimo);
      if (u.titulo) { const d = campo('hult-tit', u.titulo, 'Historia › lo último › título'); u.titulo = d.oculto ? '' : d.valor; u.m = d.m; }
      const l = parrafos('hult', u.resumen, x => x, 'Historia › lo último que ha pasado', suelto);
      u.resumen = l.map(y => y.x); u.mr = l.map(y => y.m);
    }
    H.arcos = [];
    for (const a0 of crudo.historia.arcos || []) {
      const c = activa('arco~' + a0.id);
      if (c && c.op === 'ocultar') { if (c.h === huella(firmaArco(a0))) continue; aviso(c, a0.titulo); }
      const a = Object.assign({}, a0);
      a.m = {k: 'arco~' + a.id, h: huella(firmaArco(a0)), e: 'Historia › ' + a0.titulo, t: 'arco', actual: a0.titulo};
      const t = campo('arco-tit~' + a.id, a0.titulo, 'Historia › ' + a0.titulo + ' › título');
      a.titulo = t.oculto ? '' : t.valor; a.mt = t.m;
      const l = parrafos('h~' + a.id, a0.resumen, x => x, 'Historia › ' + a0.titulo, suelto);
      a.resumen = l.map(y => y.x); a.mr = l.map(y => y.m);
      H.arcos.push(a);
    }
  }
  let meta = crudo.meta;
  if (meta && meta.recompensas) {
    const d = campo('recomp', meta.recompensas, 'Historia › recompensas');
    meta = Object.assign({}, meta, {recompensas: d.oculto ? '' : d.valor, m: d.m});
  }
  return {ent, menu, arboles, contr, historia, meta, avisos, resueltas};
}

/* quita de un árbol Mermaid los personajes ocultos (y sus líneas), renumerando los estilos de línea */
function podar(codigo, etiquetas, ocultas, renombradas, sinMuerte) {
  const lineas = codigo.split('\n'), fuera = new Set();
  const nodo = /(\w+)\["([^"]*)"\]/g;
  const baseDe = lab => norm(lab.replace(/†|\(.*?\)/g, ''));
  for (const l of lineas) {
    if (l.trim().startsWith('subgraph')) continue;
    for (const m of l.matchAll(nodo)) if (ocultas.has(etiquetas[baseDe(m[2])])) fuera.add(m[1]);
  }
  const usa = l => (l.replace(/"[^"]*"/g, '').match(/\w+/g) || []).some(t => fuera.has(t));
  const esArista = l => !/^\s*(classDef|class|style|linkStyle|subgraph)\b/.test(l) && /(~~~|-->|---|\.->|\.-|==)/.test(l.replace(/"[^"]*"/g, ''));
  const nuevoIndice = new Map(), salida = [];
  let viejo = 0, nuevo = 0;
  for (let l of lineas) {
    if (esArista(l)) {
      if (usa(l)) { viejo++; continue; }
      nuevoIndice.set(viejo++, nuevo++);
    } else if (/^\s*class\s/.test(l)) {
      const m = l.match(/^(\s*class\s+)(\S+)(\s+.*)$/);
      if (m) { const ids = m[2].split(',').filter(i => !fuera.has(i)); if (!ids.length) continue; l = m[1] + ids.join(',') + m[3]; }
    } else if (/^\s*linkStyle\s/.test(l)) { salida.push(l); continue; }
    else if (!l.trim().startsWith('subgraph') && !/^\s*(classDef)\b/.test(l) && usa(l)) continue;
    if (!l.trim().startsWith('subgraph')) l = l.replace(nodo, (todo, id, lab) => {
      const base = baseDe(lab), nombre = renombradas.get(base);
      let r = lab;
      if (nombre) r = nombre.replace(/["\[\]]/g, '') + (lab.match(/\s*\(.*$|\s*†.*$/) || [''])[0];
      if (sinMuerte.has(base)) r = r.replace(/\s*\(muert[oa]\??\)/, '').replace(/\s*†/, '');
      return id + '["' + r + '"]';
    });
    salida.push(l);
  }
  return salida.map(l => {
    const m = l.match(/^(\s*linkStyle\s+)([\d,]+)(\s+.*)$/);
    if (!m) return l;
    const ids = m[2].split(',').map(Number).filter(i => nuevoIndice.has(i)).map(i => nuevoIndice.get(i));
    return ids.length ? m[1] + ids.join(',') + m[3] : '';
  }).join('\n');
}

/* ---------- lápiz y diálogos (solo editores) ---------- */
const N = () => window.Editables.nucleo;
const esEditor = () => !!(window.Editables && N().S.editor);

function lapiz(meta) {
  if (!meta || !esEditor()) return '';
  metas.push(meta);
  return '<button type="button" class="lapiz' + (meta.corregido ? ' corregido' : '') + '" data-lapiz="' + (metas.length - 1) + '" title="' +
    (meta.corregido ? 'Corregido · ' : '') + 'Editar: ' + esc(meta.e) + '" aria-label="Editar ' + esc(meta.e) + '">✎</button>';
}
const idDe = clave => encodeURIComponent(clave).replace(/\./g, '%2E').replace(/\*/g, '%2A').slice(0, 1400);

function escribirCambio(m, op, nuevo, motivo, antes, extra, enRegistro) {
  const n = N(), F = n.F, lote = F.writeBatch(n.db);
  if (op === 'restaurar') lote.update(n.ref('correcciones', idDe(m.k)), {activa: false, fecha: Date.now()});
  else lote.set(n.ref('correcciones', idDe(m.k)), Object.assign({clave: m.k, tipo: m.t, op, h: m.h, nuevo: nuevo || '', etiqueta: m.e, activa: true, fecha: Date.now()}, extra || {}));
  lote.set(n.ref('registro', n.nuevoId()), Object.assign({fecha: Date.now(), quien: (n.S.usuario && n.S.usuario.email) || '', clave: m.k, accion: op, etiqueta: m.e,
    antes: String(antes == null ? '' : antes).slice(0, 3000), despues: String(nuevo || '').slice(0, 3000), motivo: motivo || ''}, enRegistro || {}));
  n.escribir(lote.commit());
}
const campoMotivo = '<label>Motivo (opcional)<input name="motivo" maxlength="200" autocomplete="off"></label>';

function dialogoCorregir(m) {
  N().dialogo('<h2>Corregir</h2><p class="apagado">' + esc(m.e) + '</p><label>Texto correcto<textarea name="nuevo" rows="6" maxlength="3000" required>' + esc(m.actual) + '</textarea></label>' + campoMotivo +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
      const v = f.nuevo.value.trim();
      if (!v) return false;
      if (v !== m.actual) escribirCambio(m, 'corregir', v, f.motivo.value.trim(), m.actual);
    });
}
function dialogoOcultar(m, que) {
  N().dialogo('<h2>¿Ocultar ' + esc(que) + '?</h2><p>' + esc(m.e) + '</p><p class="apagado">Desaparece de la web, pero no se borra: se puede restaurar desde la Papelera.</p>' + campoMotivo +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn peligro">Ocultar</button></div>',
    f => escribirCambio(m, 'ocultar', '', f.motivo.value.trim(), m.actual));
}
function dialogoResolver(m) {
  N().dialogo('<h2>Marcar como resuelto</h2><p>' + esc(m.actual) + '</p><label>Cómo se ha resuelto (opcional)<input name="nota" maxlength="300" autocomplete="off"></label>' +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Resuelto</button></div>',
    f => escribirCambio(m, 'resuelto', f.nota.value.trim(), '', m.actual));
}
/* menú de opciones de un lápiz */
function abrir(m) {
  const opciones = [];
  const corregir = (texto, x) => opciones.push([texto, () => dialogoCorregir(x)]);
  const ocultar = (texto, x, que) => opciones.push([texto, () => dialogoOcultar(x, que)]);
  if (m.t === 'ficha') { ocultar('🗑 Ocultar la ficha entera', m, 'la ficha entera'); }
  else if (m.t === 'arco') { ocultar('🗑 Ocultar el capítulo entero', m, 'el capítulo'); }
  else if (m.t === 'menu') {
    corregir('✎ Corregir el nombre', m.nom);
    ocultar('🗑 Quitar solo del menú', m, 'del menú');
    ocultar('🗑 Ocultar en toda la web', m.ficha, 'la ficha entera');
  } else if (m.t === 'rev') {
    opciones.push(['✔ Marcar como resuelto', () => dialogoResolver(m)]);
    ocultar('🗑 Ocultar la entrada', m, 'esta entrada');
  } else if (m.ficha) {
    corregir('✎ Corregir el nombre', m);
    ocultar('🗑 Ocultar en toda la web', m.ficha, 'la ficha entera');
  } else { corregir('✎ Corregir', m); ocultar('🗑 Ocultar', m, 'este texto'); }
  const ficha = m.t === 'ficha' ? m : m.ficha;
  if (ficha && ficha.k.startsWith('ent~')) {
    const id = ficha.k.slice(4);
    opciones.push(['⇄ Cambiar tipo', () => window.Tipos.dialogo(id)]);
    if (mapa.has('tipo~' + id)) opciones.push(['↺ Volver al tipo original', () => escribirCambio({k: 'tipo~' + id, t: 'tipo', h: '', e: 'Tipo de ' + ficha.actual}, 'restaurar', '', '', '')]);
  }
  if (ficha && ficha.k.startsWith('ent~')) {
    const id = ficha.k.slice(4), e = window.Wiki.D.ent[id];
    if (e && (e.tipo === 'personaje' || e.tipo === 'dios')) {
      opciones.push(['⚔ Cambiar clase', () => window.Clases.dialogo(id)]);
      if (mapa.has('clase~' + id)) opciones.push(['↺ Volver a la clase del documento', () => escribirCambio({k: 'clase~' + id, t: 'clase', h: '', e: 'Clase de ' + e.nombre}, 'restaurar', '', '', '')]);
      opciones.push(['👥 Cambiar pertenencia', () => window.Pertenencia.dialogo(id)]);
      if (mapa.has('pert~' + id)) opciones.push(['↺ Volver a la pertenencia original', () => escribirCambio({k: 'pert~' + id, t: 'pert', h: '', e: 'Pertenencia de ' + e.nombre}, 'restaurar', '', '', '')]);
    }
  }
  if (m.corregido) opciones.push(['↺ Volver al texto original', () => escribirCambio(m, 'restaurar', '', '', m.actual)]);
  const d = N().dialogo('<h2>Editar</h2><p class="apagado">' + esc(m.e) + '</p><div class="pie-form columna">' +
    opciones.map((o, i) => '<button type="button" class="btn sec" data-op="' + i + '">' + o[0] + '</button>').join('') + '<button data-cerrar class="btn sec">Cancelar</button></div>');
  d.querySelectorAll('[data-op]').forEach(b => { b.onclick = () => { d.close(); opciones[Number(b.dataset.op)][1](); }; });
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-lapiz]');
  if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  const m = metas[Number(b.dataset.lapiz)];
  if (m && esEditor()) abrir(m);
}, true);

/* ---------- página «Correcciones»: papelera y registro ---------- */
function vista($app, n) {
  const fecha = f => new Date(f).toLocaleString('es-ES', {day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit'});
  const lista = () => [...(n.S.datos.correcciones || new Map()).values()].filter(c => c.activa).sort((a, b) => b.fecha - a.fecha);
  const fila = c => '<li><div><b>' + esc(c.etiqueta) + '</b>' + (c.texto || c.nuevo ? '<span>' + esc(c.texto || c.nuevo) + '</span>' : '') + '<small>' + esc(fecha(c.fecha)) + '</small></div>' +
    '<button type="button" class="btn sec" data-restaurar="' + esc(c.clave) + '">' + (c.op === 'ocultar' ? 'Restaurar' : c.op === 'resuelto' ? 'Reabrir' : 'Deshacer') + '</button></li>';
  const bloque = (titulo, l) => '<div class="perg"><h2>' + titulo + ' <span class="cnt">(' + l.length + ')</span></h2>' + (l.length ? '<ul class="papelera">' + l.map(fila).join('') + '</ul>' : '<p class="apagado">Nada.</p>') + '</div>';
  function cuerpo() {
    const caja = $app.querySelector('.cuerpo-corr');
    if (!caja) return;
    if (!n.S.editor) { caja.innerHTML = '<div class="perg"><p>Inicia sesión con una cuenta de la lista de editores para ver la papelera y el registro, y para que aparezcan los lápices en la wiki.</p></div>'; return; }
    const l = lista(), registro = [...(n.S.datos.registro || new Map()).values()].sort((a, b) => b.fecha - a.fecha);
    const acciones = {ocultar: 'ocultó', corregir: 'corrigió', resuelto: 'resolvió', restaurar: 'restauró'};
    caja.innerHTML = bloque('🗑 Papelera', l.filter(c => c.op === 'ocultar')) + bloque('✎ Corregido', l.filter(c => c.op === 'corregir')) + bloque('✔ Resuelto', l.filter(c => c.op === 'resuelto')) +
      '<div class="perg"><h2>Registro de cambios</h2>' + (registro.length ? '<ul class="papelera">' + registro.map(r => '<li><div><b>' + esc(r.etiqueta) + '</b><small>' + esc(fecha(r.fecha)) + ' · ' + esc(r.quien) + ' ' + esc(acciones[r.accion] || r.accion) + '</small>' +
        (r.antes ? '<span><i>Antes:</i> ' + esc(r.antes) + '</span>' : '') + (r.despues ? '<span><i>Después:</i> ' + esc(r.despues) + '</span>' : '') + (r.motivo ? '<span><i>Motivo:</i> ' + esc(r.motivo) + '</span>' : '') + (/^data:image\//.test(r.foto || '') ? '<span><i>Retrato anterior:</i> <img class="avatar md" src="' + esc(r.foto) + '" alt=""></span>' : '') + '</div></li>').join('') + '</ul>'
        : '<p class="apagado">Todavía no hay cambios.</p>') + '</div>';
  }
  function pintar() {
    $app.innerHTML = '<h1 class="titulo-pag">Correcciones de la wiki</h1><div class="raiz">' + n.barraSesion() + '<div class="cuerpo-corr"></div></div>';
    const raiz = $app.querySelector('.raiz');
    n.accionesSesion(raiz);
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest('[data-restaurar]'); if (!b) return;
      const c = lista().find(x => x.clave === b.dataset.restaurar);
      if (c) escribirCambio({k: c.clave, e: c.etiqueta, t: c.tipo, h: c.h}, 'restaurar', '', '', c.nuevo);
    });
    cuerpo();
  }
  return {pintar, actualizar: cuerpo};
}

/* ---------- árboles genealógicos: cada edición es una corrección más (papelera, registro, caducidad) ---------- */
const claveArbol = (arbol, k) => 'arbol~' + arbol + '~' + k;
/* correcciones activas de un árbol: [{k, op, etiqueta, texto, fecha}] */
function deArbol(arbol) {
  const pre = 'arbol~' + arbol + '~', r = [];
  for (const c of mapa.values()) if (c.clave.startsWith(pre)) { try { r.push({k: c.clave.slice(pre.length), op: JSON.parse(c.nuevo), etiqueta: c.etiqueta, texto: c.texto || '', fecha: c.fecha}); } catch (e) { /* corrupta: se ignora */ } }
  return r;
}
function guardarArbol(arbol, k, op, etiqueta, texto, antes) {
  escribirCambio({k: claveArbol(arbol, k), t: 'arbol', h: '', e: etiqueta}, 'corregir', JSON.stringify(op), '', antes || '', {texto: texto || ''});
}
function quitarArbol(arbol, k, etiqueta) { if (mapa.has(claveArbol(arbol, k))) escribirCambio({k: claveArbol(arbol, k), t: 'arbol', h: '', e: etiqueta || ''}, 'restaurar', '', '', ''); }
const hayArbol = (arbol, k) => mapa.has(claveArbol(arbol, k));
/* ---------- cambios de tipo (los aplica js/tipos.js) ---------- */
function tipos() {
  const r = [];
  for (const c of mapa.values()) if (c.clave.startsWith('tipo~')) { try { r.push(Object.assign({id: c.clave.slice(5), antes: c.antes || '', fecha: c.fecha || 0}, JSON.parse(c.nuevo))); } catch (e) { /* corrupta: se ignora */ } }
  return r;
}
function guardarTipo(id, cambio, nombre, texto, antes, motivo) {
  escribirCambio({k: 'tipo~' + id, t: 'tipo', h: '', e: 'Tipo de ' + nombre}, 'corregir', JSON.stringify(cambio), motivo, texto.split(' → ')[0], {texto, antes});
}
/* ---------- clase de rol (la aplica js/clases.js) ---------- */
function clases() {
  const r = [];
  for (const c of mapa.values()) if (c.clave.startsWith('clase~')) r.push({id: c.clave.slice(6), clase: c.nuevo || '', antes: c.antes || ''});
  return r;
}
function guardarClase(id, clase, nombre, era, doc, motivo) {
  escribirCambio({k: 'clase~' + id, t: 'clase', h: '', e: 'Clase de ' + nombre}, 'corregir', clase, motivo, era, {texto: (era || 'sin clase') + ' → ' + (clase || 'sin clase'), antes: doc});
}

/* ---------- cambios de pertenencia (los aplica js/pertenencia.js) ---------- */
function pertenencias() {
  const r = [];
  for (const c of mapa.values()) if (c.clave.startsWith('pert~')) { try { r.push({id: c.clave.slice(5), lista: JSON.parse(c.nuevo), antes: c.antes}); } catch (e) { /* corrupta: se ignora */ } }
  return r;
}
function guardarPert(id, lista, nombre, era, ahora, antes, motivo) {
  escribirCambio({k: 'pert~' + id, t: 'pert', h: '', e: 'Pertenencia de ' + nombre}, 'corregir', JSON.stringify(lista), motivo, era, {texto: era + ' → ' + ahora, antes});
}
/* ---------- retratos (los aplica js/retratos.js) ---------- */
function retratos() {
  const web = new Map(), quitados = new Set(), tocadas = new Set(), cartel = [];
  for (const k of conocidas) { const m = k.match(/^retratox?~(.+)$/); if (m) tocadas.add(m[1]); }
  for (const c of mapa.values()) {
    let d = {};
    if (/^(retrato|cartel)~/.test(c.clave)) { try { d = JSON.parse(c.nuevo); } catch (e) { continue; } }
    if (c.clave.startsWith('retratox~')) quitados.add(c.clave.slice(9));
    else if (c.clave.startsWith('retrato~') && c.foto) web.set(c.clave.slice(8), {foto: c.foto, nombre: d.nombre || ''});
    else if (c.clave.startsWith('cartel~') && c.foto) cartel.push({id: c.clave.slice(7), personaje: d.personaje, nombre: d.nombre || '', foto: c.foto});
  }
  return {web, quitados, tocadas, cartel};
}
/* la foto va en el documento (y la sustituida, en el registro); en los textos solo se dice qué se hizo */
const mRet = (pre, clave, nombre) => ({k: pre + '~' + clave, t: 'retrato', h: '', e: 'Retrato de ' + nombre});
const datosRet = (nombre, texto) => ({texto, nuevo: JSON.stringify({nombre})});
function guardarRetrato(clave, nombre, foto, antes) {
  if (mapa.has('retratox~' + clave)) escribirCambio(mRet('retratox', clave, nombre), 'restaurar', '', '', '');
  escribirCambio(mRet('retrato', clave, nombre), 'corregir', '', '', antes ? 'otro retrato' : 'sin retrato', Object.assign(datosRet(nombre, 'retrato subido'), {foto}), antes && antes.startsWith('data:') ? {foto: antes} : null);
}
function quitarRetrato(clave, nombre, antes) {
  escribirCambio(mRet('retratox', clave, nombre), 'ocultar', '', '', 'con retrato', {texto: 'retrato quitado'}, antes && antes.startsWith('data:') ? {foto: antes} : null);
}
function retratoDelDrive(clave, nombre, antes, delCartel) {
  const reg = antes && antes.startsWith('data:') ? {foto: antes} : null;
  if (mapa.has('retratox~' + clave)) escribirCambio(mRet('retratox', clave, nombre), 'restaurar', '', '', '');
  if (mapa.has('retrato~' + clave)) escribirCambio(mRet('retrato', clave, nombre), 'restaurar', '', '', 'retrato subido', null, reg);
  else if (delCartel) escribirCambio(mRet('retrato', clave, nombre), 'corregir', '', '', 'foto del cartel', Object.assign(datosRet(nombre, 'vuelta al del Drive'), {activa: false}), reg);
}
/* ---------- carteles de «Se busca» (los aplica js/carteles.js) ---------- */
function carteles() {
  const editados = [], borrados = [];
  for (const c of mapa.values()) {
    if (c.clave.startsWith('cartelx~')) borrados.push(c.clave.slice(8));
    else if (c.clave.startsWith('cartel~')) { try { const datos = JSON.parse(c.nuevo); if (c.foto) datos.campos.foto = c.foto; editados.push({id: c.clave.slice(7), datos}); } catch (e) { /* corrupta: se ignora */ } }
  }
  return {editados, borrados};
}
function guardarCartel(id, datos, etiqueta, era, ahora, motivo, foto) {
  const sin = Object.assign({}, datos, {campos: Object.assign({}, datos.campos)});
  delete sin.campos.foto;                         // la foto va aparte: no se copia en el registro
  if (foto === '') sin.campos.foto = '';
  escribirCambio({k: 'cartel~' + id, t: 'cartel', h: '', e: etiqueta}, 'corregir', JSON.stringify(sin), motivo, era, {texto: era + ' → ' + ahora, foto: foto || ''});
}
function borrarCartel(id, etiqueta, era, motivo) { escribirCambio({k: 'cartelx~' + id, t: 'cartel', h: '', e: etiqueta}, 'ocultar', '', motivo, era, {texto: era + ' de oro'}); }
const fueraDelMenu = id => (mapa.get('menu~' + id) || {}).op === 'ocultar';
return {retratos, guardarRetrato, quitarRetrato, retratoDelDrive, carteles, guardarCartel, borrarCartel, clases, guardarClase, pertenencias, guardarPert, fueraDelMenu, tipos, guardarTipo, cargar, poner, aplicar, lapiz, vista, esEditor, huella, podar, deArbol, guardarArbol, quitarArbol, hayArbol, limpiarLapices: () => { metas = []; }};
})();
