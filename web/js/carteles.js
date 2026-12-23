/* Pestaña «Se busca»: carteles de recompensa. Lo generado está en data/carteles.json (sacado de los apuntes);
   los cambios de los editores son correcciones: «cartel~<id>» (campos cambiados, subidas y cartel nuevo) y «cartelx~<id>» (borrado, va a la papelera). */
window.Carteles = (function () {
'use strict';
const W = () => window.Wiki, esc = s => W().esc(s), norm = s => W().norm(s);
const NUESTROS = /^(talaso|dasu|dago|jassy)$/, NUESTRAS = /tripulaci[oó]n de (talaso|dasu|dago|jassy)/i;
const ESTADOS = {activa: 'Activa', cobrada: 'Cobrada', retirada: 'Retirada', fallecido: 'Fallecido'};
const cifra = n => new Intl.NumberFormat('es-ES', {useGrouping: 'always'}).format(n);
const CAMPOS = ['alias', 'recompensa', 'emisor', 'soloVivo', 'estado', 'nota', 'foto'];
let lista = [];
const vista = {orden: 'recompensa', grupo: '', emisor: '', estado: ''};

/* ---------- aplicar la capa de los editores ---------- */
function aplicar(D, generado, correcciones) {
  const avisos = [], porId = new Map(((generado && generado.carteles) || []).map(c => [c.id, Object.assign({otras: [], historial: []}, c)]));
  for (const {id, datos} of correcciones.editados) {
    let c = porId.get(id);
    if (!c) {
      if (!datos.nuevo) { avisos.push({clave: 'cartel~' + id, etiqueta: 'Cartel de ' + (datos.nombre || id), op: 'corregir', nuevo: 'un cambio en un cartel', ahora: 'el cartel ya no sale de los apuntes'}); continue; }
      c = {id, personaje: datos.personaje || null, nombre: datos.nombre, alias: '', recompensa: 0, otras: [], emisor: '', estado: 'activa', nota: '', historial: [], orden: 100, fuente: 'añadido en la web', nuevo: true};
      porId.set(id, c);
    }
    c.editado = true;
    const era = {recompensa: c.recompensa};
    for (const k of CAMPOS) {
      if (!(k in datos.campos)) continue;
      const base = datos.base && k in datos.base ? datos.base[k] : undefined;
      if (!c.nuevo && base !== undefined && String(c[k] ?? '') !== String(base)) {       // los apuntes han traído algo nuevo en ese dato: manda lo nuevo
        if (String(c[k]) !== String(datos.campos[k])) avisos.push({clave: 'cartel~' + id, etiqueta: 'Cartel de ' + c.nombre + ' › ' + k, op: 'corregir', nuevo: String(datos.campos[k]), ahora: String(c[k])});
        continue;
      }
      c[k] = datos.campos[k];
      if (k === 'recompensa') { c.otras = []; c.duda = false; }
      if (k === 'emisor') c.emisorDuda = false;
    }
    if (datos.subidas && datos.subidas.length) {
      c.historial = c.historial.concat(datos.subidas.map((s, i) => ({cantidad: s.cantidad, fecha: s.fecha || 'en la web', orden: 100 + i, fuente: 'añadido en la web'})));
      c.orden = 100 + s_orden(datos);
    } else if (c.recompensa !== era.recompensa && c.historial.length) c.historial = c.historial.slice(0, -1).concat(Object.assign({}, c.historial[c.historial.length - 1], {cantidad: c.recompensa, fuente: 'corregido en la web'}));
  }
  for (const id of correcciones.borrados) porId.delete(id);
  lista = [];
  for (const c of porId.values()) {
    const e = c.personaje && D.ent[c.personaje];
    if (c.personaje && !e) continue;                                                 // ficha oculta: su cartel tampoco se enseña
    c.e = e || null;
    if (e) c.nombre = e.nombre.replace(/\s*\(\?\)/g, '');
    c.fallecido = !!(e && e.estado && !e.estado.endsWith('?'));
    c.muerteDudosa = !!(e && e.estado && e.estado.endsWith('?'));
    c.grupos = e ? (e.clasificacion || []).filter(x => x.grupo && !x.antiguo).map(x => ({id: x.grupo_id || x.grupo, nombre: x.grupo, categoria: x.categoria})) : [];
    c.destacado = NUESTROS.test(norm(c.nombre)) || c.grupos.some(g => NUESTRAS.test(g.nombre));
    lista.push(c);
  }
  D.carteles = lista;
  return avisos;
}
const s_orden = d => d.subidas.length + (d.momento || 0) / 1e14;
const de = id => lista.find(c => c.personaje === id);

/* ---------- el cartel ---------- */
const foto = c => c.foto || (c.e && c.e.retrato) || '';
const sellos = c => [c.fallecido ? 'FALLECIDO' : '', c.estado === 'cobrada' ? 'COBRADA' : '', c.estado === 'retirada' ? 'RETIRADA' : ''].filter(Boolean);
const emisorTxt = c => c.emisor ? c.emisor + (c.emisorDuda ? ' (?)' : '') : 'autor desconocido';
function antes(c) {                                       // cifras anteriores distintas de la actual, de la más reciente a la más antigua
  const r = c.historial.map(h => h.cantidad).filter(q => q !== c.recompensa && !(c.otras || []).includes(q));
  return [...new Set(r.reverse())];
}
function papel(c, extra) {
  const a = antes(c), f = foto(c), s = sellos(c);
  return '<div class="cartel' + (c.destacado ? ' destacado' : '') + (s.length ? ' tachado' : '') + (extra ? ' ' + extra : '') + '">' +
    '<div class="c-titulo">SE BUSCA</div>' +
    '<div class="c-foto">' + (f ? '<img loading="lazy" src="' + esc(f) + '" alt="">' : '<span aria-hidden="true">?</span>') + '</div>' +
    '<div class="c-nombre">' + esc(c.nombre) + '</div>' + (c.alias ? '<div class="c-alias">«' + esc(c.alias) + '»</div>' : '') +
    '<div class="c-premio">' + cifra(c.recompensa) + (c.duda ? ' <small>(?)</small>' : '') + '<small class="c-oro">de oro</small></div>' +
    (c.otras && c.otras.length ? '<div class="c-antes">o bien ' + c.otras.map(cifra).join(' / ') + ' (?)</div>' : '') +
    (a.length ? '<div class="c-antes">antes: ' + cifra(a[0]) + '</div>' : '') +
    '<div class="c-vivo">' + (c.soloVivo ? 'SOLO VIVO' : 'VIVO O MUERTO') + '</div>' +
    '<div class="c-emisor">Orden de: ' + esc(emisorTxt(c)) + (c.muerteDudosa ? ' · ¿muerto?' : '') + '</div>' +
    (s.length ? '<div class="c-sellos">' + s.map(x => '<span>' + x + '</span>').join('') + '</div>' : '') + '</div>';
}
function mini(id) {
  const c = de(id);
  return c ? '<div class="perg cartel-ficha"><h2>Se busca</h2><a class="c-enlace" href="#/sebusca/' + encodeURIComponent(c.id) + '">' + papel(c, 'mini') + '</a></div>' : '';
}

/* ---------- descargar como imagen ---------- */
const imagen = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function descargar(c) {
  const An = 900, Al = 1280, cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = An; cv.height = Al;
  const g = x.createRadialGradient(An / 2, Al / 2, 200, An / 2, Al / 2, 850);
  g.addColorStop(0, '#f1dfb4'); g.addColorStop(.75, '#ddc18a'); g.addColorStop(1, '#a8834c');
  x.fillStyle = g; x.fillRect(0, 0, An, Al);
  let s = 7; const azar = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) { x.fillStyle = 'rgba(90,55,20,' + (azar() * .09) + ')'; x.beginPath(); x.arc(azar() * An, azar() * Al, 1 + azar() * 9, 0, 7); x.fill(); }
  x.strokeStyle = '#5a3a17'; x.lineWidth = 8; x.strokeRect(28, 28, An - 56, Al - 56); x.lineWidth = 2; x.strokeRect(44, 44, An - 88, Al - 88);
  x.textAlign = 'center'; x.fillStyle = '#2a1704';
  const texto = (t, y, tam, peso, color) => { x.fillStyle = color || '#2a1704'; let n = tam; do { x.font = (peso || '700') + ' ' + n + 'px Georgia, "Palatino Linotype", serif'; n -= 2; } while (x.measureText(t).width > An - 130 && n > 14); x.fillText(t, An / 2, y); };
  texto('SE BUSCA', 185, 138);
  const img = await imagen(foto(c)), m = {x: 170, y: 225, w: 560, h: 520};
  x.fillStyle = '#c9ab74'; x.fillRect(m.x, m.y, m.w, m.h);
  if (img) { const k = Math.max(m.w / img.width, m.h / img.height), w = m.w / k, h = m.h / k; x.filter = 'sepia(.25)'; x.drawImage(img, (img.width - w) / 2, (img.height - h) * .2, w, h, m.x, m.y, m.w, m.h); x.filter = 'none'; }
  else texto('?', 565, 260, '700', '#6b4a22');
  x.lineWidth = 7; x.strokeRect(m.x, m.y, m.w, m.h);
  texto(c.nombre.toUpperCase(), 830, 76);
  if (c.alias) texto('«' + c.alias + '»', 882, 40, 'italic 400');
  texto(cifra(c.recompensa) + (c.duda ? ' (?)' : ''), 990, 110, '700', '#6e1d10');
  texto('DE ORO', 1035, 34);
  const a = antes(c);
  if (a.length) texto('antes: ' + cifra(a[0]), 1078, 30, 'italic 400');
  texto(c.soloVivo ? 'SOLO VIVO' : 'VIVO O MUERTO', 1145, 54);
  texto('Orden de: ' + emisorTxt(c), 1205, 32, '400');
  sellos(c).forEach((t, i) => {
    x.save(); x.translate(An / 2, 480 + i * 170); x.rotate(-.3); x.font = '700 110px Georgia, serif';
    const w = x.measureText(t).width + 60; x.fillStyle = 'rgba(245,230,200,.82)'; x.fillRect(-w / 2, -95, w, 140); x.strokeStyle = '#8f1b10'; x.lineWidth = 10; x.strokeRect(-w / 2, -95, w, 140);
    x.fillStyle = '#8f1b10'; x.textAlign = 'center'; x.fillText(t, 0, 15); x.restore();
  });
  const enlace = document.createElement('a');
  enlace.download = 'se-busca-' + norm(c.nombre).replace(/ /g, '-') + '.png';
  cv.toBlob(b => { enlace.href = URL.createObjectURL(b); enlace.click(); setTimeout(() => URL.revokeObjectURL(enlace.href), 4000); }, 'image/png');
}

/* ---------- tablón, ranking y detalle ---------- */
const orden = {recompensa: (a, b) => b.recompensa - a.recompensa || a.nombre.localeCompare(b.nombre, 'es'), nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'), recientes: (a, b) => b.orden - a.orden || b.recompensa - a.recompensa};
const estadoDe = c => c.fallecido ? 'fallecido' : c.estado || 'activa';
function filtrados() {
  return lista.filter(c => (!vista.grupo || c.grupos.some(g => g.id === vista.grupo)) && (!vista.emisor || (c.emisor || '—') === vista.emisor) && (!vista.estado || estadoDe(c) === vista.estado)).sort(orden[vista.orden]);
}
const colgado = c => '<a class="c-enlace" href="#/sebusca/' + encodeURIComponent(c.id) + '" aria-label="Cartel de ' + esc(c.nombre) + ', ' + cifra(c.recompensa) + ' de oro">' + papel(c) + '</a>';
function tablon() {
  const r = filtrados(), nuestros = r.filter(c => c.destacado), resto = r.filter(c => !c.destacado);
  return (nuestros.length ? '<h2 class="c-seccion">Nuestros carteles</h2><div class="tablon nuestros">' + nuestros.map(colgado).join('') + '</div>' : '') +
    (resto.length ? '<h2 class="c-seccion">El tablón</h2><div class="tablon">' + resto.map(colgado).join('') + '</div>' : '') +
    (r.length ? '' : '<div class="perg"><p>No hay carteles con esos filtros.</p></div>');
}
function ranking() {
  const top = lista.slice().sort(orden.recompensa).slice(0, 10);
  const sumas = new Map();
  const nuestras = Object.values(W().D.ent).filter(e => e.tipo === 'grupo' && NUESTRAS.test(e.nombre));
  for (const g of nuestras) sumas.set(g.id, {nombre: g.nombre, total: 0, n: 0, nuestra: true});
  for (const c of lista) for (const g of c.grupos) {
    if (g.categoria !== 'Piratas') continue;
    const s = sumas.get(g.id) || {nombre: g.nombre, total: 0, n: 0, nuestra: NUESTRAS.test(g.nombre)};
    s.total += c.recompensa; s.n++; sumas.set(g.id, s);
  }
  return '<div class="c-ranking"><div class="perg"><h2>Las más altas</h2><ol>' + top.map(c => '<li' + (c.destacado ? ' class="nuestro"' : '') + '><a href="#/sebusca/' + encodeURIComponent(c.id) + '">' + esc(c.nombre) + '</a><b>' + cifra(c.recompensa) + (c.duda ? ' (?)' : '') + '</b></li>').join('') + '</ol></div>' +
    '<div class="perg"><h2>Total por tripulación</h2><ol>' + [...sumas.values()].sort((a, b) => b.total - a.total).map(s => '<li' + (s.nuestra ? ' class="nuestro"' : '') + '><span>' + esc(s.nombre) + ' <small>(' + s.n + ')</small></span><b>' + cifra(s.total) + '</b></li>').join('') + '</ol></div></div>';
}
const opciones = (pares, puesto) => pares.map(([v, t]) => '<option value="' + esc(v) + '"' + (v === puesto ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
function pintar($app, id) {
  const editor = window.Correcciones.esEditor();
  if (id) {
    const c = lista.find(x => x.id === id);
    if (!c) { $app.innerHTML = '<div class="perg"><p>Ese cartel no existe. <a href="#/sebusca">Volver al tablón</a></p></div>'; return; }
    $app.innerHTML = '<p class="sub"><a class="c-volver" href="#/sebusca">← Volver al tablón</a></p><div class="c-detalle">' + papel(c, 'grande') +
      '<div class="perg"><h2>' + esc(c.nombre) + '</h2>' + (c.e ? '<p><a href="#/ficha/' + c.e.id + '">Ver su ficha</a></p>' : '') +
      '<p><b>Estado:</b> ' + ESTADOS[estadoDe(c)] + (c.fallecido && c.estado !== 'activa' ? ' · ' + ESTADOS[c.estado] : '') + '</p>' + (c.nota ? '<p><b>Nota:</b> ' + esc(c.nota) + '</p>' : '') +
      '<h3>Historial de la recompensa</h3><ul class="c-historial">' + (c.historial.length ? c.historial.slice().reverse().map(h => '<li><b>' + cifra(h.cantidad) + (h.duda ? ' (?)' : '') + '</b><span>' + esc(h.fecha) + ' · ' + esc(h.fuente) + '</span></li>').join('') : '<li><span>Sin historial.</span></li>') + '</ul>' +
      '<p class="c-botones"><button type="button" class="btn" data-c="descargar">⬇ Descargar imagen</button>' +
      (editor ? '<button type="button" class="btn sec" data-c="editar">✎ Editar</button><button type="button" class="btn sec" data-c="subir">⬆ Subir recompensa</button><button type="button" class="btn peligro" data-c="borrar">🗑 Borrar</button>' : '') + '</p></div></div>';
    $app.querySelector('.c-botones').addEventListener('click', ev => {
      const b = ev.target.closest('[data-c]'); if (!b) return;
      ({descargar, editar, subir, borrar})[b.dataset.c](c);
    });
    return;
  }
  const grupos = new Map(); for (const c of lista) for (const g of c.grupos) grupos.set(g.id, g.nombre);
  const emisores = [...new Set(lista.map(c => c.emisor || '—'))].sort();
  $app.innerHTML = '<h1 class="titulo-pag">Se busca</h1><p class="sub">Los carteles de recompensa de la partida.' + (editor ? '' : ' Los editores pueden cambiarlos entrando desde <a class="c-volver" href="#/correcciones">Editar la wiki</a>.') + '</p>' +
    '<div class="c-filtros"><label>Ordenar<select data-f="orden">' + opciones([['recompensa', 'Por recompensa'], ['nombre', 'Por nombre'], ['recientes', 'Más recientes']], vista.orden) + '</select></label>' +
    '<label>Grupo<select data-f="grupo">' + opciones([['', 'Todos']].concat([...grupos].sort((a, b) => a[1].localeCompare(b[1], 'es'))), vista.grupo) + '</select></label>' +
    '<label>Emite<select data-f="emisor">' + opciones([['', 'Cualquiera']].concat(emisores.map(e => [e, e === '—' ? 'Desconocido' : e])), vista.emisor) + '</select></label>' +
    '<label>Estado<select data-f="estado">' + opciones([['', 'Todos']].concat(Object.entries(ESTADOS)), vista.estado) + '</select></label>' +
    (editor ? '<button type="button" class="btn" data-nuevo>＋ Nuevo cartel</button>' : '') + '</div><div class="c-tablon">' + tablon() + '</div>' + ranking();
  $app.querySelector('.c-filtros').addEventListener('change', ev => { const f = ev.target.dataset.f; if (!f) return; vista[f] = ev.target.value; $app.querySelector('.c-tablon').innerHTML = tablon(); });
  const nuevo = $app.querySelector('[data-nuevo]'); if (nuevo) nuevo.onclick = () => editar(null);
}

/* ---------- edición (solo editores) ---------- */
const dialogo = (h, f) => window.Editables.nucleo.dialogo(h, f);
const pie = t => '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">' + t + '</button></div>';
const motivo = '<label>Motivo (opcional)<input name="motivo" maxlength="200" autocomplete="off"></label>';
function reducir(archivo) {                                     // la foto subida se encoge para que quepa en la corrección
  return new Promise((ok, mal) => {
    const i = new Image(), url = URL.createObjectURL(archivo);
    i.onload = () => { const k = Math.min(1, 400 / Math.max(i.width, i.height)), cv = document.createElement('canvas'); cv.width = Math.round(i.width * k); cv.height = Math.round(i.height * k);
      cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', .82)); };
    i.onerror = () => mal(new Error('no es una imagen'));
    i.src = url;
  });
}
function datosDe(id) { const c = window.Correcciones.carteles().editados.find(x => x.id === id); return c ? JSON.parse(JSON.stringify(c.datos)) : {campos: {}, base: {}, subidas: []}; }
function generadoDe(id) { const g = W().generado('carteles'); return g && g.carteles.find(c => c.id === id); }
function guardar(id, datos, nombre, era, ahora, por) {
  const foto = datos.campos.foto;
  window.Correcciones.guardarCartel(id, datos, 'Cartel de ' + nombre, era, ahora, por, foto);
}
function editar(c) {
  const personas = Object.values(W().D.ent).filter(e => (e.tipo === 'personaje' || e.tipo === 'dios') && !de(e.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const v = c || {alias: '', recompensa: '', emisor: '', soloVivo: false, estado: 'activa', nota: ''};
  const d = dialogo('<h2>' + (c ? 'Editar cartel de ' + esc(c.nombre) : 'Nuevo cartel') + '</h2>' +
    (c ? '' : '<label>Personaje<input name="nombre" list="c-personas" required maxlength="60" autocomplete="off"></label><datalist id="c-personas">' + personas.map(e => '<option value="' + esc(e.nombre) + '">').join('') + '</datalist>') +
    '<label>Recompensa (oro)<input name="recompensa" type="number" min="0" step="1" required value="' + esc(v.recompensa) + '"></label>' +
    '<label>Alias o apodo<input name="alias" maxlength="60" value="' + esc(v.alias || '') + '"></label>' +
    '<label>Quién emite la orden<input name="emisor" maxlength="60" value="' + esc(v.emisor || '') + '" placeholder="La Marina, un reino…"></label>' +
    '<label>Condición<select name="vivo">' + opciones([['', 'Vivo o muerto'], ['1', 'Solo vivo']], v.soloVivo ? '1' : '') + '</select></label>' +
    '<label>Estado<select name="estado">' + opciones([['activa', 'Activa'], ['cobrada', 'Cobrada'], ['retirada', 'Retirada']], v.estado || 'activa') + '</select></label>' +
    '<label>Nota<textarea name="nota" rows="2" maxlength="300">' + esc(v.nota || '') + '</textarea></label>' +
    '<label>Retrato (opcional)<input name="foto" type="file" accept="image/*"></label>' + (c && c.foto ? '<label class="check"><input name="sinfoto" type="checkbox"> Quitar el retrato subido</label>' : '') + motivo + pie('Guardar'), f => {
      const q = Number(f.recompensa.value);
      if (!Number.isInteger(q) || q < 0) return false;
      const nuevos = {recompensa: q, alias: f.alias.value.trim(), emisor: f.emisor.value.trim(), soloVivo: !!f.vivo.value, estado: f.estado.value, nota: f.nota.value.trim()};
      let id, datos, nombre;
      if (c) { id = c.id; datos = datosDe(id); nombre = c.nombre; }
      else {
        nombre = f.nombre.value.trim();
        const e = personas.find(x => norm(x.nombre) === norm(nombre)), ya = lista.find(x => norm(x.nombre) === norm(nombre));
        if (ya) { alert('Ya hay un cartel de ' + ya.nombre + '.'); return false; }
        id = e ? e.id : 'w-' + Date.now().toString(36);
        datos = {nuevo: true, personaje: e ? e.id : null, nombre: e ? e.nombre : nombre, campos: {}, base: {}, subidas: []};
      }
      const g = generadoDe(id);
      for (const [k, x] of Object.entries(nuevos)) {
        if (String(c ? c[k] ?? '' : '') === String(x) && k in (c || {})) continue;
        datos.campos[k] = x; if (g) datos.base[k] = g[k] ?? '';
      }
      if (!c) datos.subidas = [{cantidad: q, fecha: new Date().toLocaleDateString('es-ES')}];
      else if ('recompensa' in datos.campos && datos.subidas.length) datos.subidas[datos.subidas.length - 1].cantidad = q;
      datos.nombre = datos.nombre || nombre;
      const fin = () => guardar(id, datos, nombre, c ? cifra(c.recompensa) : 'sin cartel', cifra(q), f.motivo.value.trim());
      if (f.sinfoto && f.sinfoto.checked) datos.campos.foto = '';
      const archivo = f.foto.files[0];
      if (archivo) reducir(archivo).then(u => { datos.campos.foto = u; fin(); }, e => alert(e.message));
      else fin();
    });
  return d;
}
function subir(c) {
  dialogo('<h2>Subir la recompensa de ' + esc(c.nombre) + '</h2><p class="apagado">Ahora: ' + cifra(c.recompensa) + ' de oro. La anterior queda en el historial.</p>' +
    '<label>Nueva recompensa (oro)<input name="q" type="number" min="0" step="1" required></label><label>Cuándo (fecha o sesión)<input name="fecha" maxlength="40" value="' + esc(new Date().toLocaleDateString('es-ES')) + '"></label>' + motivo + pie('Subir'), f => {
      const q = Number(f.q.value);
      if (!Number.isInteger(q) || q < 0) return false;
      const datos = datosDe(c.id), g = generadoDe(c.id);
      datos.campos.recompensa = q; if (g && !('recompensa' in datos.base)) datos.base.recompensa = g.recompensa;
      datos.subidas = (datos.subidas || []).concat({cantidad: q, fecha: f.fecha.value.trim()});
      datos.nombre = datos.nombre || c.nombre; datos.momento = Date.now();
      guardar(c.id, datos, c.nombre, cifra(c.recompensa), cifra(q), f.motivo.value.trim());
    });
}
function borrar(c) {
  dialogo('<h2>¿Borrar el cartel de ' + esc(c.nombre) + '?</h2><p class="apagado">Va a la papelera («Editar la wiki») y se puede restaurar.</p>' + motivo + '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn peligro">Borrar</button></div>',
    f => { window.Correcciones.borrarCartel(c.id, 'Cartel de ' + c.nombre, cifra(c.recompensa), f.motivo.value.trim()); location.hash = '#/sebusca'; });
}
return {aplicar, pintar, mini, de};
})();
