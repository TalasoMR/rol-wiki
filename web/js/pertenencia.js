/* Cambiar a qué grupos pertenece cada personaje (país o reino, ciudad, tripulación, organización…), con cargo y si es
   miembro actual o antiguo. Es una capa encima de lo generado: correcciones «pert~<id>» con la lista completa de
   pertenencias. Recoloca miembros, clasificación y menú; no toca el Drive ni los inventarios.
   La primera parte no usa el DOM (se puede probar con Node). */
(function (raiz) {
'use strict';
const T = () => raiz.Tipos;
const colador = new Intl.Collator('es', {sensitivity: 'base', numeric: true});
const SUELTAS = ['Marina'];                       // categorías que son grupo sin ficha propia: se guardan como «@Marina»
const ORDEN = [['pais', 'Países'], ['reino', 'Reinos'], ['ciudad', 'Ciudades'], ['tripulacion', 'Tripulaciones'],
  ['organizacion', 'Organizaciones'], ['suborganizacion', 'Suborganizaciones'], ['grupo', 'Otros grupos']];
const esPersona = e => !!e && (e.tipo === 'personaje' || e.tipo === 'dios');
const antes = new Map();                          // id -> firma de antes de aplicar la capa

/* pertenencias que tiene ahora una ficha: [{g, cargo, antiguo}] */
function lista(e) {
  const r = [];
  for (const c of e.clasificacion || []) {
    const g = c.subgrupo_id || c.grupo_id || (SUELTAS.includes(c.categoria) ? '@' + c.categoria : '');
    if (g && !r.some(x => x.g === g)) r.push({g, cargo: c.cargo || '', antiguo: !!c.antiguo});
  }
  return r;
}
const firma = l => l.map(x => x.g).sort().join(',');
const nombreDe = (ent, g) => g[0] === '@' ? g.slice(1) : ent[g] ? ent[g].nombre : '(grupo que ya no está)';
const describe = (ent, l) => l.map(x => nombreDe(ent, x.g) + (x.cargo ? ' (' + x.cargo + ')' : '') + (x.antiguo ? ' [antiguo]' : '')).join(', ') || 'sin grupo';

/* ---------- menú ---------- */
function quitar(nodos, id) {
  let n = 0;
  for (let i = nodos.length - 1; i >= 0; i--) {
    if (nodos[i].hijos) n += quitar(nodos[i].hijos, id);
    else if (nodos[i].id === id) { nodos.splice(i, 1); n++; }
  }
  return n;
}
function buscar(nodos, id) {
  for (const n of nodos) {
    if (n.id === id && n.hijos) return n;
    const x = n.hijos && buscar(n.hijos, id);
    if (x) return x;
  }
  return null;
}
function meter(nodos, n) {
  const i = nodos.findIndex(x => x.tipo === n.tipo && colador.compare(x.nombre, n.nombre) > 0);
  nodos.splice(i < 0 ? nodos.length : i, 0, n);
}
const marca = e => ({k: 'menu~' + e.id, h: '', e: 'Menú › ' + e.nombre, t: 'menu', actual: e.nombre, ficha: (e.m || {}).ficha, nom: (e.m || {}).nom});
function categoria(menu, nombre) {
  let c = menu.find(n => !n.id && (n.nombre === nombre || (n.m && n.m.k === 'menucat~' + nombre)));
  if (!c) { c = {nombre, tipo: 'categoria', hijos: []}; menu.push(c); }
  return c;
}
/* el nodo del grupo en el menú; si no estaba (grupo sin personajes), se crea con su camino */
function nodoGrupo(C, g) {
  let n = buscar(C.menu, g.id);
  if (n) return n;
  const p = g.ruta.length > 2 && Object.values(C.ent).find(x => x.tipo === 'grupo' && (x.ruta || []).join('\x1f') === g.ruta.slice(0, -1).join('\x1f'));
  n = {id: g.id, nombre: g.nombre, tipo: 'grupo', hijos: [], m: marca(g)};
  meter((p ? nodoGrupo(C, p) : categoria(C.menu, g.ruta[0])).hijos, n);
  return n;
}

/* cambios: [{id, lista: [{g, cargo, antiguo}], antes}]; opciones.fueraDelMenu(id) respeta los quitados del menú a mano */
function aplicar(C, cambios, opciones) {
  antes.clear();
  const avisos = [], tocados = new Set(), grupos = Object.values(C.ent).filter(x => x.tipo === 'grupo');
  for (const c of cambios || []) {
    const e = c && C.ent[c.id];
    if (!esPersona(e) || !Array.isArray(c.lista)) continue;
    const ahora = lista(e);
    antes.set(c.id, firma(ahora));
    const vistas = new Set();
    const nueva = c.lista.filter(x => x && x.g && !vistas.has(x.g) && vistas.add(x.g) &&
      (x.g[0] === '@' ? SUELTAS.includes(x.g.slice(1)) : C.ent[x.g] && C.ent[x.g].tipo === 'grupo'))
      .map(x => ({g: x.g, cargo: String(x.cargo || '').slice(0, 60), antiguo: !!x.antiguo}))
      .sort((a, b) => a.antiguo - b.antiguo);
    /* los apuntes (lo generado) dicen ahora otra cosa que cuando se cambió: se respeta lo puesto y se avisa */
    if (c.antes != null && firma(ahora) !== c.antes && firma(ahora) !== firma(nueva)) {
      avisos.push({clave: 'pert~' + c.id, etiqueta: 'Pertenencia de ' + e.nombre, op: 'pert', nuevo: describe(C.ent, nueva), ahora: describe(C.ent, ahora)});
    }
    for (const g of grupos) {
      for (const k of ['miembros', 'antiguos']) if ((g[k] || []).includes(e.id)) { g[k] = g[k].filter(i => i !== e.id); tocados.add(g.id); }
    }
    for (const x of nueva) {
      if (x.g[0] === '@') continue;
      const g = C.ent[x.g], k = x.antiguo ? 'antiguos' : 'miembros';
      g[k] = (g[k] || []).concat(e.id); tocados.add(g.id);
    }
    e.clasificacion = nueva.map(x => Object.assign(x.g[0] === '@' ? {categoria: x.g.slice(1), grupo: null, grupo_id: null, subgrupo: null, subgrupo_id: null}
      : T().clasifica(C.ent, C.ent[x.g]), {cargo: x.cargo, antiguo: x.antiguo}));
    if (!e.clasificacion.length) e.clasificacion = [{categoria: e.tipo === 'dios' ? 'Dioses' : 'Otros', grupo: null, grupo_id: null, subgrupo: null, subgrupo_id: null}];
    /* menú: en cada grupo del que es miembro actual; los dioses además siguen en «Dioses» */
    quitar(C.menu, e.id);
    if (opciones && opciones.fueraDelMenu && opciones.fueraDelMenu(e.id)) continue;
    const persona = () => { const n = {id: e.id, nombre: e.nombre, tipo: 'persona', retrato: e.retrato, m: marca(e)}; if (e.estado) n.estado = e.estado; return n; };
    const actuales = nueva.filter(x => !x.antiguo);
    for (const x of actuales) meter((x.g[0] === '@' ? categoria(C.menu, x.g.slice(1)) : nodoGrupo(C, C.ent[x.g])).hijos, persona());
    if (e.tipo === 'dios') meter(categoria(C.menu, 'Dioses').hijos, persona());
    else if (!actuales.length) meter(categoria(C.menu, 'Otros').hijos, persona());
  }
  for (const id of tocados) {
    const g = C.ent[id];
    g.miembros = [...(g.miembros || [])].sort((a, b) => colador.compare(C.ent[a].nombre, C.ent[b].nombre));
    const subs = (g.subgrupos || []).length;
    const texto = String(g.resumen || '').replace(/\s*\d+ personaje\(s\) de los apuntes.*$/, '');
    g.resumen = (texto ? texto + ' ' : '') + g.miembros.length + ' personaje(s) de los apuntes en este grupo' + (subs ? ' y ' + subs + ' subgrupo(s).' : '.');
  }
  return avisos;
}

/* ---------- diálogos del lápiz (solo editores) ---------- */
const grupos = W => Object.values(W.D.ent).filter(e => e.tipo === 'grupo');
const rotulo = g => (g.ruta || []).slice(1).join(' › ') || g.nombre;
function guardar(id, nueva, motivo) {
  const W = raiz.Wiki, e = W.D.ent[id], era = lista(e);
  if (JSON.stringify(era) === JSON.stringify(nueva)) return;
  raiz.Correcciones.guardarPert(id, nueva, e.nombre, describe(W.D.ent, era), describe(W.D.ent, nueva), antes.has(id) ? antes.get(id) : firma(era), motivo);
}
/* buscador con resultados agrupados: fuentes() -> [{cabecera, items: [{id, texto}]}] */
function selector(d, fuentes, elegir) {
  const W = raiz.Wiki, q = d.querySelector('.pt-q'), caja = d.querySelector('.pt-res');
  const pintar = () => {
    const t = W.norm(q.value);
    let html = '', quedan = 60;
    for (const s of fuentes()) {
      const l = s.items.filter(x => !t || W.norm(x.texto).includes(t)).slice(0, t ? 30 : 6);
      if (!l.length || quedan <= 0) continue;
      quedan -= l.length;
      html += '<h3>' + W.esc(s.cabecera) + '</h3>' + l.map(x => '<button type="button" data-add="' + W.esc(x.id) + '">＋ ' + W.esc(x.texto) + '</button>').join('');
    }
    caja.innerHTML = html || '<p class="apagado">Nada con ese nombre.</p>';
    caja.scrollTop = 0;
  };
  q.oninput = pintar;
  q.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); const b = caja.querySelector('[data-add]'); if (b) b.click(); } };
  caja.onclick = ev => { const b = ev.target.closest('[data-add]'); if (b) { elegir(b.dataset.add); q.value = ''; pintar(); } };
  pintar();
  return pintar;
}
const pie = '<label>Motivo (opcional)<input name="motivo" maxlength="200" autocomplete="off"></label><div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>';
const fila = (W, i, titulo, sub, x) => '<li data-i="' + i + '"><div class="pt-nom"><b>' + W.esc(titulo) + '</b>' + (sub ? ' <span>' + W.esc(sub) + '</span>' : '') +
  '</div><input class="pt-cargo" aria-label="Cargo o rango" maxlength="60" placeholder="Cargo o rango (opcional)" value="' + W.esc(x.cargo) + '" autocomplete="off">' +
  '<select class="pt-estado" aria-label="Actual o antiguo"><option value="">Miembro actual</option><option value="1"' + (x.antiguo ? ' selected' : '') + '>Antiguo miembro</option></select>' +
  '<button type="button" class="pt-x" title="Quitar" aria-label="Quitar ' + W.esc(titulo) + '">✕</button></li>';
/* cambios en las filas: cargo, actual/antiguo y quitar */
function enFilas(ul, filas, repintar) {
  ul.oninput = ul.onchange = ev => {
    const li = ev.target.closest('li'); if (!li) return;
    const x = filas[Number(li.dataset.i)];
    if (ev.target.classList.contains('pt-cargo')) x.cargo = ev.target.value;
    if (ev.target.classList.contains('pt-estado')) x.antiguo = !!ev.target.value;
  };
  ul.onclick = ev => { const b = ev.target.closest('.pt-x'); if (b) { filas.splice(Number(b.closest('li').dataset.i), 1); repintar(); } };
}

/* desde la ficha de un personaje */
function dialogo(id) {
  const W = raiz.Wiki, N = raiz.Editables.nucleo, ent = W.D.ent, e = ent[id];
  if (!esPersona(e)) return;
  const filas = lista(e);
  const d = N.dialogo('<h2>Cambiar pertenencia</h2><p class="apagado">' + W.esc(e.nombre) + '</p><ul class="pt-filas"></ul>' +
    '<p><button type="button" class="btn sec pt-nada">Dejar sin grupo</button></p>' +
    '<label>Añadir grupo<input class="pt-q" type="search" placeholder="Buscar país, ciudad, tripulación…" autocomplete="off"></label><div class="pt-res"></div>' + pie,
    f => guardar(id, filas.map(x => ({g: x.g, cargo: x.cargo.trim(), antiguo: x.antiguo})), f.motivo.value.trim()));
  const ul = d.querySelector('.pt-filas');
  let repintaSelector = () => {};
  const pintar = () => {
    ul.innerHTML = filas.map((x, i) => {
      const g = ent[x.g];
      return fila(W, i, nombreDe(ent, x.g), g ? T().NOMBRE[T().clase(g)] + (g.ruta.length > 2 ? ' de ' + g.ruta[g.ruta.length - 2] : '') : '', x);
    }).join('') || '<li class="pt-vacio">Sin grupo.</li>';
    repintaSelector();
  };
  enFilas(ul, filas, pintar);
  d.querySelector('.pt-nada').onclick = () => { filas.length = 0; pintar(); };
  pintar();
  repintaSelector = selector(d, () => {
    const libres = grupos(W).filter(g => !filas.some(x => x.g === g.id));
    const s = ORDEN.map(([c, cabecera]) => ({cabecera, items: libres.filter(g => T().clase(g) === c).map(g => ({id: g.id, texto: rotulo(g)})).sort((a, b) => colador.compare(a.texto, b.texto))}));
    s.push({cabecera: 'Marina', items: SUELTAS.filter(n => !filas.some(x => x.g === '@' + n)).map(n => ({id: '@' + n, texto: n}))});
    return s;
  }, g => { filas.push({g, cargo: '', antiguo: false}); pintar(); });
}

/* desde la ficha de un grupo: añadir o quitar miembros directamente (los de sus subgrupos, en la ficha de cada uno) */
function dialogoMiembros(gid) {
  const W = raiz.Wiki, N = raiz.Editables.nucleo, ent = W.D.ent, g = ent[gid];
  if (!g || g.tipo !== 'grupo') return;
  const estaban = (g.miembros || []).concat(g.antiguos || []).filter(i => esPersona(ent[i]));
  const filas = estaban.map(i => { const x = lista(ent[i]).find(y => y.g === gid) || {}; return {id: i, cargo: x.cargo || '', antiguo: (g.antiguos || []).includes(i)}; });
  const d = N.dialogo('<h2>Miembros de ' + W.esc(g.nombre) + '</h2>' + ((g.subgrupos || []).length ? '<p class="apagado">Los de sus subgrupos se cambian en la ficha de cada uno.</p>' : '') +
    '<ul class="pt-filas"></ul><label>Añadir personaje<input class="pt-q" type="search" placeholder="Buscar por nombre…" autocomplete="off"></label><div class="pt-res"></div>' + pie,
    f => {
      const motivo = f.motivo.value.trim();
      for (const i of new Set(estaban.concat(filas.map(x => x.id)))) {
        const x = filas.find(y => y.id === i), l = lista(ent[i]);
        const k = l.findIndex(y => y.g === gid), suyo = x && {g: gid, cargo: x.cargo.trim(), antiguo: x.antiguo};
        if (k >= 0) { if (suyo) l[k] = suyo; else l.splice(k, 1); } else if (suyo) l.push(suyo);
        guardar(i, l, motivo);
      }
    });
  const ul = d.querySelector('.pt-filas');
  let repintaSelector = () => {};
  const pintar = () => {
    ul.innerHTML = filas.map((x, i) => fila(W, i, W.nom(ent[x.id]), '', x)).join('') || '<li class="pt-vacio">Sin miembros.</li>';
    repintaSelector();
  };
  enFilas(ul, filas, pintar);
  pintar();
  repintaSelector = selector(d, () => [{cabecera: 'Personajes y dioses', items: Object.values(ent).filter(e => esPersona(e) && !filas.some(x => x.id === e.id))
    .map(e => ({id: e.id, texto: W.nom(e)})).sort((a, b) => colador.compare(a.texto, b.texto))}], i => { filas.push({id: i, cargo: '', antiguo: false}); pintar(); });
}
if (raiz.document) raiz.document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-miembros]');
  if (b && raiz.Correcciones.esEditor()) dialogoMiembros(b.dataset.miembros);
});

raiz.Pertenencia = {aplicar, lista, describe, dialogo, dialogoMiembros};
})(typeof window !== 'undefined' ? window : globalThis);
