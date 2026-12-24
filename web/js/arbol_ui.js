/* Edición a mano de los árboles genealógicos (solo editores). Cada cambio es una corrección más (colección «correcciones», clave «arbol~…»):
   con papelera para deshacer, registro de quién cambió qué y caducidad si los apuntes cambian ese dato. La lógica del árbol está en arbol.js. */
window.ArbolUI = (function () {
'use strict';
const A = () => window.Arbol, C = () => window.Correcciones, W = () => window.Wiki;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MUERTES = [['', 'Vivo'], ['muerto', 'Fallecido'], ['muerta', 'Fallecida'], ['muerto?', 'Muerte dudosa (él)'], ['muerta?', 'Muerte dudosa (ella)']];
const REL_TXT = {hijo: ['Hijo/a de', 'Padre/madre de'], adoptado: ['Adoptado/a por', 'Padre/madre adoptivo/a de'], tutor: ['Tutelado/a por', 'Tutor/a de'], bastardo: ['Hijo/a bastardo/a de', 'Padre/madre (bastardo/a) de']};
const NUEVOS = [['pareja', 'Pareja de', 1, 0], ['hijo', 'Padre/madre de', 0, 1], ['hijo-de', 'Hijo/hija de', 1, 0], ['hermanos', 'Hermano/a de', 0, 0], ['adoptado', 'Adoptado/a por', 1, 0], ['tutor', 'Tutor/a de', 0, 1], ['bastardo', 'Hijo/a bastardo/a de', 1, 0]];

let editando = false, ctx = null, redibujar = null, panel = null, seleccion = null, recado = null, centrar = false;
const aleatorio = () => Math.random().toString(36).slice(2, 7);

/* arboles disponibles: [{id, titulo, mermaid, general}] */
function todos() {
  const D = W().D.arboles || {};
  return (D.familias || []).map(f => ({id: f.id, titulo: f.titulo, mermaid: f.mermaid})).concat(D.general ? [{id: 'general', titulo: 'Árbol general', mermaid: D.general.mermaid, general: true}] : []);
}
/* modelo base (lo generado) y modelo con las correcciones; devuelve también lo que ha caducado */
function preparar(id, titulo, mermaid, general) {
  const ops = C().deArbol(id);
  if (ctx && ctx.id !== id) cerrarPanel();
  ctx = null;
  let base, final, caducadas = [];
  try {
    base = A().parse(mermaid);
    const r = A().aplicar(base, ops.map(o => o.op));
    final = r.modelo; caducadas = r.caducadas.map(c => ({...c, etiqueta: (ops.find(o => o.op === c.op) || {}).etiqueta || ''}));
  } catch (e) { console.warn('Árbol ' + id, e); return {codigo: mermaid, caducadas: [], hayOps: false, error: e}; }
  ctx = {id, titulo, general: !!general, base, final, ops, caducadas, mermaid};
  return {codigo: ops.length ? A().emitir(final) : mermaid, caducadas, hayOps: ops.length > 0, ctx};
}
/* para «Por revisar»: lo que ha caducado en cualquier árbol */
function avisos() {
  const r = [];
  for (const t of todos()) {
    const ops = C().deArbol(t.id); if (!ops.length) continue;
    try {
      const res = A().aplicar(A().parse(t.mermaid), ops.map(o => o.op));
      for (const c of res.caducadas) { const o = ops.find(x => x.op === c.op); r.push({clave: 'arbol~' + t.id, etiqueta: 'Árbol «' + t.titulo + '» › ' + (o ? o.etiqueta.replace(/^Árbol «[^»]*» › /, '') : ''), op: 'arbol', nuevo: (o ? o.texto : '') + ' (' + c.motivo + ')', ahora: ''}); }
    } catch (e) { /* árbol raro: se ignora */ }
  }
  return r;
}

/* ---------- escritura de correcciones ---------- */
const refDe = n => ({id: n.id, nombre: n.orig || n.nombre});
const nombreCorto = n => n ? (n.nombre || n.id) : '?';
function etq(txt) { return 'Árbol «' + ctx.titulo + '» › ' + txt; }
function guardar(arbol, k, op, texto, etiqueta, antes) { C().guardarArbol(arbol, k, op, etiqueta, texto, antes); }

/* aplica una acción a este árbol y, si procede, a los demás donde estén las mismas personas */
function enOtros(fn) {
  for (const t of todos()) {
    if (t.id === ctx.id) continue;
    try { const m = A().parse(t.mermaid), ap = A().aplicar(m, C().deArbol(t.id).map(o => o.op)).modelo; fn(t, m, ap); } catch (e) { /* árbol raro */ }
  }
}
const porNombre = (m, nombre) => { if (A().esGenerico(nombre)) return null; const c = A().personas(m).filter(x => A().nombreBase(x) === A().norm(nombre) || (x.orig && A().norm(x.orig) === A().norm(nombre))); return c.length === 1 ? c[0] : null; };
const claveVinculo = (rel, a, b) => 'v~' + rel + '~' + (rel === 'pareja' || rel === 'hermanos' ? [a, b].sort().join('~') : a + '~' + b);

function guardarVinculo(arbol, base, rel, aN, bN, sn, dudoso, etiqueta, desc) {
  // aN, bN: nodos (cualquier modelo) de los que solo se toma id y nombre; antes se calcula en el árbol base de ese árbol
  // a alguien añadido a mano (N_…) no se le busca por el nombre en el árbol generado: podría ser otra persona que se quitó
  const enBase = n => base.nodos[n.id] || (/^N_/.test(n.id) ? null : porNombre(base, n.orig || n.nombre));
  const a = enBase(aN), b = enBase(bN);
  const antes = a && b ? A().estadoDe(A().leerVinculo(base, rel, a.id, b.id)) : 'no', des = sn === 'no' ? 'no' : dudoso ? 'si?' : 'si';
  const k = claveVinculo(rel, (a || aN).id, (b || bN).id);
  if (antes === des) { C().quitarArbol(arbol, k, ''); return; }
  const op = {t: 'vinculo', rel, a: refDe(a || aN), b: refDe(b || bN), sn, dudoso: !!dudoso, etiqueta: etiqueta || '', antes};
  guardar(arbol, k, op, desc, 'Árbol «' + (arbol === ctx.id ? ctx.titulo : (todos().find(t => t.id === arbol) || {}).titulo) + '» › ' + desc, antes);
}
function cambiarVinculo(rel, aId, bId, sn, dudoso, etiqueta) {
  const aN = ctx.final.nodos[aId], bN = ctx.final.nodos[bId];
  const nom = n => nombreCorto(n);
  const verbo = rel === 'pareja' ? 'pareja de' : rel === 'hermanos' ? 'hermanos' : rel === 'hijo' ? 'hijo/a de' : rel === 'adoptado' ? 'adoptado/a por' : rel === 'tutor' ? 'tutelado/a por' : 'bastardo/a de';
  const desc = (sn === 'no' ? 'quitar: ' : '') + (rel === 'pareja' || rel === 'hermanos' ? nom(aN) + ' y ' + nom(bN) + ' (' + verbo + ')' : nom(bN) + ' es ' + verbo + ' ' + nom(aN)) + (dudoso && sn !== 'no' ? ' (?)' : '');
  const no = motivoNo(rel, aId, bId, sn, dudoso);
  if (no) { decir(no, true); return false; }
  recado = {texto: 'Guardado ✔', mal: false};
  guardarVinculo(ctx.id, ctx.base, rel, aN, bN, sn, dudoso, etiqueta, desc);
  enOtros((t, m, ap) => {
    const a = porNombre(m, aN.orig || aN.nombre), b = porNombre(m, bN.orig || bN.nombre);
    if (a && b) guardarVinculo(t.id, m, rel, a, b, sn, dudoso, etiqueta, desc);
  });
  decir(recado.texto);
  return true;
}
/* por qué no se puede poner un vínculo ('' = sí se puede) */
function desciende(m, x, de, vistos) {      // ¿x es hijo, nieto… de «de»?
  vistos = vistos || new Set(); if (vistos.has(x)) return false; vistos.add(x);
  return A().padresDe(m, x).some(p => p.padres.some(y => y === de || desciende(m, y, de, vistos)));
}
function motivoNo(rel, a, b, sn, dudoso) {
  const m = ctx.final, na = nombreCorto(m.nodos[a]), nb = nombreCorto(m.nodos[b]);
  if (!m.nodos[a] || !m.nodos[b]) return 'Una de las dos personas ya no está en el árbol.';
  if (a === b) return 'No se puede vincular a alguien consigo mismo.';
  if (sn === 'no') return '';
  const hay = A().leerVinculo(m, rel, a, b);
  if (hay && !!hay.dudoso === !!dudoso) return hay.implicito ? na + ' y ' + nb + ' ya salen como hermanos porque tienen los mismos padres.' : 'Ese vínculo ya está puesto entre ' + na + ' y ' + nb + '.';
  if (hay && hay.implicito) return na + ' y ' + nb + ' son hermanos porque comparten padres: para marcarlo dudoso, marca (?) en su vínculo con los padres.';
  if (rel !== 'pareja' && rel !== 'hermanos' && (a === b || desciende(m, a, b))) return 'No se puede: ' + na + ' ya desciende de ' + nb + '. Quita antes el vínculo contrario.';
  return '';
}
function decir(texto, mal) {
  recado = {texto, mal: !!mal};
  const p = panel && panel.querySelector('.arb-msg'); if (p) { p.textContent = texto; p.className = 'arb-msg' + (mal ? ' mal' : ''); p.scrollIntoView({block: 'nearest'}); }
}
function guardarNodo(id, d) {
  const n = ctx.final.nodos[id], nuevo = C().hayArbol(ctx.id, 'nn~' + id);
  if (nuevo) {
    const op = ctx.ops.find(o => o.k === 'nn~' + id).op;
    guardar(ctx.id, 'nn~' + id, {...op, nombre: d.nombre, muerte: d.muerte, gen: d.gen, clase: d.clase}, 'añadir a ' + d.nombre, etq('añadir a ' + d.nombre), '');
    return;
  }
  const bn = ctx.base.nodos[id];
  const antes = {nombre: bn.nombre, muerte: bn.muerte, gen: bn.gen, clase: bn.clase || ''}, des = {nombre: d.nombre, muerte: d.muerte, gen: d.gen, clase: d.clase || ''};
  if (JSON.stringify(antes) === JSON.stringify(des)) C().quitarArbol(ctx.id, 'n~' + id, '');
  else guardar(ctx.id, 'n~' + id, {t: 'nodo', ref: {id, nombre: bn.nombre}, ...des, antes}, bn.nombre + ' → ' + d.nombre + (des.muerte !== antes.muerte ? ' [' + (des.muerte || 'vivo') + ']' : '') + (des.gen !== antes.gen ? ' [generación]' : '') + (des.clase !== antes.clase ? ' [familia]' : ''),
    etq(bn.nombre + (bn.nombre !== d.nombre ? ' → ' + d.nombre : '')), JSON.stringify(antes));
  // nombre y fallecimiento valen para todos los árboles donde salga
  if (d.nombre !== n.nombre || d.muerte !== n.muerte) enOtros((t, m) => {
    const p = porNombre(m, bn.nombre); if (!p) return;
    const a2 = {nombre: p.nombre, muerte: p.muerte, gen: p.gen, clase: p.clase || ''}, d2 = {...a2, nombre: d.nombre, muerte: d.muerte};
    if (JSON.stringify(a2) === JSON.stringify(d2)) C().quitarArbol(t.id, 'n~' + p.id, ''); else guardar(t.id, 'n~' + p.id, {t: 'nodo', ref: {id: p.id, nombre: p.nombre}, ...d2, antes: a2}, bn.nombre + ' → ' + d.nombre, 'Árbol «' + t.titulo + '» › ' + bn.nombre + ' → ' + d.nombre, JSON.stringify(a2));
  });
}
function quitarPersona(id) {
  const n = ctx.final.nodos[id];
  if (!confirm('¿Quitar a ' + n.nombre + ' de este árbol? Se puede deshacer desde la Papelera de «Editar la wiki».')) return;
  if (C().hayArbol(ctx.id, 'nn~' + id)) {                       // una persona añadida a mano: se borra la corrección (y sus repetidas) y las que la mencionan
    borrarAlta(id);
  } else {
    const bn = ctx.base.nodos[id];
    guardar(ctx.id, 'q~' + id, {t: 'quitar', ref: {id, nombre: bn.nombre}}, 'quitar a ' + bn.nombre, etq('quitar a ' + bn.nombre), bn.nombre);
  }
  cerrarPanel();
}
function borrarAlta(id) {
  const q = A().norm(ctx.final.nodos[id].nombre), ids = new Set([id]);
  for (const o of ctx.ops) if (o.op.t === 'nuevo' && A().norm(o.op.nombre) === q) ids.add(o.op.id);
  for (const o of ctx.ops) {
    if (o.op.t === 'vinculo' && (ids.has(o.op.a.id) || ids.has(o.op.b.id))) C().quitarArbol(ctx.id, o.k, '');
    else if (o.op.t === 'nuevo' && ids.has(o.op.id)) C().quitarArbol(ctx.id, o.k, '');
  }
}
function nuevaGen(pos) {
  const id = 'G' + aleatorio();
  guardar(ctx.id, 'g~' + id, {t: 'gen', id, pos}, 'nueva generación ' + pos, etq('nueva generación ' + pos), '');
  return id;
}
function nuevaPersona(d) {
  const id = 'N_' + aleatorio();
  let gen = d.gen;
  if (gen === '+arriba' || gen === '+abajo') gen = nuevaGen(gen === '+arriba' ? 'arriba' : 'abajo');
  guardar(ctx.id, 'nn~' + id, {t: 'nuevo', id, nombre: d.nombre, muerte: d.muerte, gen, clase: d.clase || ''}, 'añadir a ' + d.nombre, etq('añadir a ' + d.nombre), '');
  return id;
}

/* ---------- vínculos de una persona, tal y como están en el árbol ---------- */
function vinculosDe(m, id) {
  const r = [], Am = A();
  for (const u of Am.unionesDe(m, id)) for (const o of Am.socios(m, u)) if (o !== id) {
    const e = m.aristas.filter(x => x.a === u && (x.de === id || x.de === o));
    r.push({txt: 'Pareja de ' + nombreCorto(m.nodos[o]), rel: 'pareja', a: id, b: o, dudoso: e.some(x => x.dudoso)});
  }
  for (const p of Am.padresDe(m, id)) {
    const cat = Am.categoria(p.rel); if (!REL_TXT[cat]) continue;
    for (const pd of p.padres) r.push({txt: REL_TXT[cat][0] + ' ' + nombreCorto(m.nodos[pd]), rel: cat, a: pd, b: id, dudoso: p.dudoso, etiqueta: p.rel});
  }
  const hijos = (de, con) => m.aristas.filter(x => x.de === de && m.nodos[x.a] && m.nodos[x.a].tipo === 'p' && REL_TXT[Am.categoria(x.etiqueta)]).forEach(x => {
    const cat = Am.categoria(x.etiqueta);
    r.push({txt: REL_TXT[cat][1] + ' ' + nombreCorto(m.nodos[x.a]) + (con ? ' (con ' + con + ')' : ''), rel: cat, a: id, b: x.a, dudoso: x.dudoso, etiqueta: x.etiqueta});
  });
  hijos(id, '');
  for (const u of Am.unionesDe(m, id)) hijos(u, Am.socios(m, u).filter(o => o !== id).map(o => nombreCorto(m.nodos[o])).join(' y '));
  for (const x of m.aristas.filter(x => x.de === id && m.nodos[x.a] && m.nodos[x.a].tipo === 'j'))
    for (const o of m.aristas.filter(y => y.a === x.a && y.de !== id)) r.push({txt: 'Hermano/a de ' + nombreCorto(m.nodos[o.de]), rel: 'hermanos', a: id, b: o.de, dudoso: x.dudoso || o.dudoso});
  return r;
}

/* ---------- panel ---------- */
function cerrarPanel() { if (panel) { panel.remove(); panel = null; } seleccion = null; document.querySelectorAll('.arb-sel').forEach(x => x.classList.remove('arb-sel')); }
function abrirPanel(html, alCerrar) {
  const y = panel ? panel.scrollTop : 0;
  if (panel) panel.remove();
  panel = document.createElement('aside'); panel.className = 'arb-panel'; document.body.appendChild(panel);
  panel.innerHTML = '<button type="button" class="arb-x" data-x title="Cerrar">✕</button>' + html;
  panel.onclick = ev => { if (ev.target.closest('[data-x]')) cerrarPanel(); };
  panel.scrollTop = y;
  return panel;
}
const opcionesGen = (m, sel) => m.gens.map(g => '<option value="' + g.id + '"' + (g.id === sel ? ' selected' : '') + '>' + esc(g.titulo) + '</option>').join('') + '<option value="+arriba">＋ Nueva generación por encima</option><option value="+abajo">＋ Nueva generación por debajo</option>';
function familias() {   // clase de color -> nombre de la familia (leyenda del árbol general)
  const g = (W().D.arboles || {}).general, r = [];
  if (!g || !g.leyenda_mermaid) return r;
  const nombres = {}; for (const m of g.leyenda_mermaid.matchAll(/L(\d+)\["([^"]*)"\]/g)) nombres[m[1]] = m[2];
  for (const [n, t] of Object.entries(nombres)) r.push(['f' + n, t]);
  return r;
}
const claseSinP = c => (c || '').replace(/p$/, '');
function opcionesClase(clase) {
  if (ctx.general) { const fs = familias(), act = claseSinP(clase); return '<option value="">Sin familia (sin color)</option>' + fs.map(([c, t]) => '<option value="' + c + '"' + (c === act ? ' selected' : '') + '>' + esc(t) + '</option>').join(''); }
  return '';
}
function persona(id) {
  const m = ctx.final, n = m.nodos[id]; if (!n || n.tipo !== 'p') return;
  seleccion = id;
  const nuevo = C().hayArbol(ctx.id, 'nn~' + id), destacado = ctx.general ? /p$/.test(n.clase || '') : n.clase === 'player';
  const vs = vinculosDe(m, id), otros = A().personas(m).filter(x => x.id !== id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const html = '<h3>' + esc(n.nombre) + '</h3><p class="arb-nota">' + esc(ctx.titulo) + (nuevo ? ' · añadida a mano' : '') + '</p>' +
    '<label>Nombre<input name="nombre" maxlength="80" value="' + esc(n.nombre) + '"></label>' +
    '<label>Estado<select name="muerte">' + MUERTES.map(([v, t]) => '<option value="' + v + '"' + (n.muerte === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
    '<label>Generación<select name="gen">' + opcionesGen(m, n.gen) + '</select></label>' +
    (ctx.general ? '<label>Familia (color)<select name="clase">' + opcionesClase(n.clase) + '</select></label>' : '') +
    '<label class="arb-check"><input type="checkbox" name="jugador"' + (destacado ? ' checked' : '') + '> Jugador destacado</label>' +
    '<button type="button" class="btn" data-a="guardar">Guardar cambios</button>' +
    '<p class="arb-msg' + (recado && recado.mal ? ' mal' : '') + '" role="status">' + esc(recado ? recado.texto : '') + '</p>' +
    '<h4>Vínculos</h4><ul class="arb-vinc">' + (vs.map((v, i) => '<li><span>' + esc(v.txt) + '</span><label title="Parentesco dudoso"><input type="checkbox" data-d="' + i + '"' + (v.dudoso ? ' checked' : '') + '> (?)</label><button type="button" data-q="' + i + '" title="Quitar el vínculo">✕</button></li>').join('') || '<li class="arb-nota">Sin vínculos.</li>') + '</ul>' +
    '<div class="arb-nuevo"><select name="rel">' + NUEVOS.map(([k, t]) => '<option value="' + k + '">' + t + '</option>').join('') + '</select>' +
    '<select name="otra">' + otros.map(o => '<option value="' + o.id + '">' + esc(o.nombre) + '</option>').join('') + '</select>' +
    '<label class="arb-check"><input type="checkbox" name="dud"> (?)</label><button type="button" class="btn sec" data-a="vincular">Añadir vínculo</button></div>' +
    '<div class="arb-pie"><button type="button" class="btn sec" data-a="mover">Mover a otro árbol…</button><button type="button" class="btn peligro" data-a="quitar">Quitar del árbol</button></div>';
  const p = abrirPanel(html);
  const val = k => p.querySelector('[name=' + k + ']');
  p.addEventListener('click', ev => {
    const q = ev.target.closest('[data-q]'); if (q) { const v = vs[+q.dataset.q]; cambiarVinculo(v.rel, v.a, v.b, 'no', false, v.etiqueta); return; }
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'guardar') {
      let gen = val('gen').value; if (gen === '+arriba' || gen === '+abajo') gen = nuevaGen(gen === '+arriba' ? 'arriba' : 'abajo');
      let clase = n.clase || '';
      const jug = val('jugador').checked;
      if (ctx.general && jug && !val('clase').value) { decir('Para marcarlo como jugador destacado elige antes una familia.', true); return; }
      if (ctx.general) clase = val('clase').value ? val('clase').value + (jug ? 'p' : '') : ''; else clase = jug ? 'player' : '';
      const nombre = val('nombre').value.trim().replace(/"/g, '“'); if (nombre.length < 1) { decir('El nombre no puede quedar vacío.', true); return; }
      if (nombre === n.nombre && val('muerte').value === n.muerte && gen === n.gen && clase === (n.clase || '')) { decir('No has cambiado nada.', true); return; }
      if (nombre !== n.nombre && A().personas(ctx.final).some(x => x.id !== id && A().nombreBase(x) === A().norm(nombre) && !A().esGenerico(nombre))) { decir('Ya hay alguien llamado «' + nombre + '» en este árbol.', true); return; }
      recado = {texto: 'Guardado ✔', mal: false};
      guardarNodo(id, {nombre, muerte: val('muerte').value, gen, clase});
    } else if (b.dataset.a === 'vincular') {
      const [k] = [val('rel').value], o = val('otra').value; if (!o) { decir('No hay nadie más en este árbol: añade antes a la otra persona.', true); return; }
      const def = NUEVOS.find(x => x[0] === k), dud = val('dud').checked;
      const rel = k === 'hijo-de' ? 'hijo' : k;
      // «yo soy el padre/tutor» (a = yo) o «el otro es el padre/tutor» (a = el otro)
      const yoEsA = k === 'pareja' || k === 'hermanos' || k === 'hijo' || k === 'tutor';
      cambiarVinculo(rel, yoEsA ? id : o, yoEsA ? o : id, 'si', dud, '');
    } else if (b.dataset.a === 'quitar') quitarPersona(id);
    else if (b.dataset.a === 'mover') moverPersona(id);
  });
  p.addEventListener('change', ev => {
    const d = ev.target.closest('[data-d]'); if (!d) return;
    const v = vs[+d.dataset.d]; cambiarVinculo(v.rel, v.a, v.b, 'si', d.checked, v.etiqueta);
  });
}
function union(id) {
  const m = ctx.final, u = m.nodos[id]; seleccion = id;
  const so = A().socios(m, id).map(x => nombreCorto(m.nodos[x]));
  abrirPanel('<h3>' + (u.tipo === 'u' ? 'Pareja' : 'Hermanos') + '</h3><p>' + esc(so.join(u.tipo === 'u' ? ' y ' : ', ') || '—') + '</p><p class="arb-nota">Toca una de las personas para cambiar sus vínculos con otras.</p>');
}
function moverPersona(id) {
  const n = ctx.final.nodos[id];
  if (ctx.general) { decir('El árbol general incluye a todos: para cambiarlo de familia usa «Familia (color)» y «Guardar cambios».', true); return; }
  const dest = todos().filter(t => t.id !== ctx.id && !t.general);
  const d = N().dialogo('<h2>Mover a ' + esc(n.nombre) + '</h2><p class="apagado">Se quita de este árbol y se añade al que elijas (sin sus vínculos: se los pones allí).</p><label>Árbol<select name="a">' +
    dest.map(t => '<option value="' + t.id + '">' + esc(t.titulo) + '</option>').join('') + '</select></label><p class="arb-msg mal" role="alert"></p><div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Mover</button></div>', f => {
    const t = dest.find(x => x.id === f.a.value), m = A().aplicar(A().parse(t.mermaid), C().deArbol(t.id).map(o => o.op)).modelo, id2 = 'N_' + aleatorio(), gen = m.gens[m.gens.length - 1].id;
    if (A().personas(m).some(x => A().nombreBase(x) === A().norm(n.nombre))) { f.querySelector('.arb-msg').textContent = n.nombre + ' ya está en «' + t.titulo + '». Si sobra aquí, usa «Quitar del árbol».'; return false; }
    guardar(t.id, 'nn~' + id2, {t: 'nuevo', id: id2, nombre: n.nombre, muerte: n.muerte, gen, clase: ''}, 'añadir a ' + n.nombre, 'Árbol «' + t.titulo + '» › añadir a ' + n.nombre, '');
    const bn = ctx.base.nodos[id];
    if (C().hayArbol(ctx.id, 'nn~' + id)) borrarAlta(id); else guardar(ctx.id, 'q~' + id, {t: 'quitar', ref: {id, nombre: bn.nombre}}, 'quitar a ' + bn.nombre, etq('quitar a ' + bn.nombre), bn.nombre);
    cerrarPanel();
  });
  return d;
}
const N = () => window.Editables.nucleo;
function dialogoNuevo() {
  const m = ctx.final, ent = Object.values(W().D.ent || {}).filter(e => e.tipo === 'personaje' || e.tipo === 'dios'), otros = A().personas(m).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const limpia = s => String(s).replace(/\s*\((muert[oa]\??)\)\s*$/, '').replace(/\s*\(\?\)/, '').trim();
  N().dialogo('<h2>Añadir un personaje al árbol</h2><label>Personaje de la wiki, o escribe un nombre nuevo<input name="nombre" list="arb-lista" maxlength="80" required autocomplete="off"></label>' +
    '<datalist id="arb-lista">' + ent.map(e => '<option value="' + esc(limpia(e.nombre)) + '">').join('') + '</datalist>' +
    '<label>Estado<select name="muerte">' + MUERTES.map(([v, t]) => '<option value="' + v + '">' + t + '</option>').join('') + '</select></label>' +
    '<label>Generación<select name="gen"><option value="">Automática (según el vínculo)</option>' + opcionesGen(m, null) + '</select></label>' +
    (ctx.general ? '<label>Familia (color)<select name="clase">' + opcionesClase('') + '</select></label>' : '') +
    '<fieldset><legend>Vínculo (opcional)</legend><div class="arb-nuevo"><select name="rel">' + NUEVOS.map(([k, t]) => '<option value="' + k + '">' + t + '</option>').join('') + '</select><select name="otra"><option value="">(ninguno)</option>' +
    otros.map(o => '<option value="' + o.id + '">' + esc(o.nombre) + '</option>').join('') + '</select><label class="arb-check"><input type="checkbox" name="dud"> (?)</label></div></fieldset>' +
    '<p class="arb-msg mal" role="alert"></p><div class="pie-form"><button data-cerrar class="btn sec" type="button">Cancelar</button><button class="btn">Añadir</button></div>', f => {
      const nombre = limpia(f.nombre.value).replace(/"/g, '“');
      const mal = t => { f.querySelector('.arb-msg').textContent = t; return false; };
      if (!nombre) return mal('Escribe un nombre.');
      const ya = A().personas(m).find(x => A().nombreBase(x) === A().norm(nombre));
      if (ya) return mal(ya.nombre + ' ya está en este árbol (franja «' + ((m.gens.find(g => g.id === ya.gen) || {}).titulo || '?') + '»). Ciérralo y tócalo para cambiar sus vínculos.');
      const e = ent.find(x => A().norm(limpia(x.nombre)) === A().norm(nombre));
      let muerte = f.muerte.value; if (!muerte && e && /\(muert[oa]\)/.test(e.nombre)) muerte = /muerta/.test(e.nombre) ? 'muerta' : 'muerto';
      const otra = f.otra.value, k = f.rel.value, o = otra ? m.nodos[otra] : null, dud = f.dud.checked;
      let gen = f.gen.value;
      if (!gen) {                                       // automática: una por encima (padre, tutor), por debajo (hijo) o la misma
        const paso = !o ? 0 : k === 'hijo' || k === 'tutor' ? -1 : k === 'hijo-de' || k === 'adoptado' || k === 'bastardo' ? 1 : 0;
        const i = o ? m.gens.findIndex(g => g.id === o.gen) + paso : m.gens.length - 1;
        gen = i < 0 ? '+arriba' : i >= m.gens.length ? '+abajo' : m.gens[i].id;
      }
      const id = nuevaPersona({nombre, muerte, gen, clase: ctx.general ? f.clase.value : ''});
      if (o) {
        const rel = k === 'hijo-de' ? 'hijo' : k, yoEsA = k === 'pareja' || k === 'hermanos' || k === 'hijo' || k === 'tutor';
        guardarVinculoNuevo(rel, yoEsA ? {id, nombre} : o, yoEsA ? o : {id, nombre}, dud);
      }
      // se abre su ficha para seguir poniéndole vínculos
      seleccion = id; centrar = true;
      recado = {texto: nombre + ' se ha añadido' + (o ? ' con su vínculo.' : '. Ponle aquí sus vínculos.'), mal: false};
    });
}
function guardarVinculoNuevo(rel, aN, bN, dud) {      // vínculo con una persona recién añadida (no existe en el árbol base)
  const desc = nombreCorto(aN) + ' y ' + nombreCorto(bN) + ' (' + rel + ')';
  guardar(ctx.id, claveVinculo(rel, aN.id, bN.id), {t: 'vinculo', rel, a: refDe(aN), b: refDe(bN), sn: 'si', dudoso: !!dud, etiqueta: '', antes: 'no'}, desc, etq(desc), 'no');
}

/* lleva la vista hasta una persona (el árbol general es grande: recién añadida quedaría fuera de la pantalla) */
function irA(div, g) {
  if (!div._pz) { g.scrollIntoView({block: 'center', inline: 'center'}); return; }
  const cab = (document.querySelector('.cabecera') || {offsetHeight: 0}).offsetHeight;
  window.scrollTo(0, div.getBoundingClientRect().top + window.scrollY - cab - 8);
  if (div._pz.getTransform().scale < .6) div._pz.zoomAbs(0, 0, .9);
  setTimeout(() => {                                    // panzoom aplica el zoom en el fotograma siguiente: se mide después
    if (!div._pz || !g.isConnected) return;
    div.scrollTop = 0; div.scrollLeft = 0;
    const r = g.getBoundingClientRect(), c = div.getBoundingClientRect(), t = div._pz.getTransform();
    const alto = Math.min(c.height, window.innerHeight - c.top);              // solo lo que se ve del recuadro
    div._pz.moveTo(t.x + (c.left + c.width / 3 - (r.left + r.width / 2)), t.y + (c.top + alto / 3 - (r.top + r.height / 2)));
  }, 150);
}
/* ---------- barra y clics sobre el diagrama ---------- */
function idDeNodo(g) { const m = (g.id || '').match(/^flowchart-(.+)-\d+$/); return m ? m[1] : null; }
function enganchar(div, volverADibujar) {
  redibujar = volverADibujar;
  const cab = div.previousElementSibling && div.previousElementSibling.classList.contains('arb-barra') ? div.previousElementSibling : null;
  if (cab) cab.remove();
  if (div._arbClic) { div.removeEventListener('click', div._arbClic, true); div._arbClic = null; }   // un solo escuchador por diagrama
  if (!C().esEditor()) return;
  if (!ctx) { div.insertAdjacentHTML('beforebegin', '<div class="arb-barra"><span class="arb-nota">Este árbol no se puede editar desde la web porque tiene un formato que el editor no sabe leer.</span></div>'); return; }
  const barra = document.createElement('div'); barra.className = 'arb-barra';
  barra.innerHTML = '<button type="button" class="btn' + (editando ? '' : ' sec') + '" data-a="editar">' + (editando ? '✔ Terminar de editar' : '✏ Editar árbol') + '</button>' +
    (editando ? '<button type="button" class="btn sec" data-a="nuevo">＋ Añadir personaje</button><span class="arb-nota">Toca a una persona para cambiarla. Todo se puede deshacer desde «Editar la wiki».</span>' : '');
  div.before(barra);
  barra.onclick = ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'editar') { editando = !editando; cerrarPanel(); volverADibujar(); }
    else if (b.dataset.a === 'nuevo') dialogoNuevo();
  };
  div.classList.toggle('arb-editando', editando);
  if (!editando) return;
  div.addEventListener('click', div._arbClic = ev => {
    const g = ev.target.closest('g.node'); if (!g) return;
    const id = idDeNodo(g); if (!ctx || !id || !ctx.final.nodos[id]) return;
    ev.stopPropagation(); ev.preventDefault();
    recado = null;
    div.querySelectorAll('.arb-sel').forEach(x => x.classList.remove('arb-sel')); g.classList.add('arb-sel');
    if (ctx.final.nodos[id].tipo === 'p') persona(id); else union(id);
  }, true);
  if (seleccion && ctx.final.nodos[seleccion]) {
    const g = [...div.querySelectorAll('g.node')].find(x => idDeNodo(x) === seleccion); if (g) g.classList.add('arb-sel');
    if ((panel || centrar) && ctx.final.nodos[seleccion].tipo === 'p') persona(seleccion);
    if (g && centrar) { centrar = false; irA(div, g); }
  } else if (panel) cerrarPanel();
}
window.addEventListener('hashchange', () => { cerrarPanel(); recado = null; centrar = false; });
return {preparar, avisos, enganchar, activo: () => editando, redibujar: () => redibujar && redibujar(), cerrar: cerrarPanel};
})();
