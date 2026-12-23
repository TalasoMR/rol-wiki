/* Círculo de afinidad de cada tripulación de «Nuestras tripulaciones».
   Se guarda en el documento de la tripulación (colección «tripulaciones»), así que entra en la copia de seguridad:
     afinidad          {"<a>~<b>": {mutua, ab, ba}}   ab = lo que a siente por b; si es mutua solo vale ab
                       cada sentido: {i 0-10, t tipo, n nota, d dudoso (?), neg (tipo propio que resta)} o null
     afinidadInicial   true cuando ya se han volcado los valores de partida (data/afinidad.json, una sola vez)
     afinidadHistorial [{f, q, p, na, nb, de, a}]     los últimos 150 cambios
   La clave de cada tripulante es el id de su ficha o, si solo existe aquí, el id del personaje. */
window.Afinidad = (function () {
'use strict';

const TIPOS = {
  amistad: {n: 'Amistad', ico: '🤝', color: '#2f7d4f'},
  confianza: {n: 'Confianza', ico: '🛡️', color: '#1f6fa5'},
  amor: {n: 'Amor', ico: '❤️', color: '#c2246b'},
  lealtad: {n: 'Lealtad', ico: '⚓', color: '#23408f'},
  admiracion: {n: 'Admiración', ico: '⭐', color: '#7b3fb0'},
  rivalidad: {n: 'Rivalidad', ico: '⚔️', color: '#c2620c', neg: true},
  desconfianza: {n: 'Desconfianza', ico: '👁️', color: '#75651a', neg: true},
  odio: {n: 'Odio', ico: '💀', color: '#9e1b16', neg: true}
};
const PROPIO = '#4d4d57', TOPE = 150;
const tipoDe = v => TIPOS[v.t] || {n: v.t || 'Sin tipo', ico: '◆', color: PROPIO, neg: !!v.neg};
const signo = v => tipoDe(v).neg ? -v.i : v.i;

const par = (x, y) => x < y ? x + '~' + y : y + '~' + x;
/* lo que x siente por y (o null) */
function siente(mapa, x, y) {
  const r = mapa[par(x, y)];
  if (!r) return null;
  return r.mutua || x < y ? r.ab || null : r.ba || null;
}
const estable = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);

/* valores de partida sacados de los Apuntes: {tripulación: {par: relación}} */
let partida = null, pidiendo = null;
const cargarPartida = () => pidiendo || (pidiendo = fetch('data/afinidad.json', {cache: 'no-cache'})
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(j => (partida = j.tripulaciones || {}))
  .catch(e => { pidiendo = null; throw e; }));
const mapaDe = (doc, crew) => (doc && doc.afinidadInicial ? doc.afinidad : partida && partida[crew]) || {};

const mezcla = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
const num = m => m === null ? '—' : (m > 0 ? '+' : m < 0 ? '−' : '') + Math.abs(Math.round(m * 10) / 10).toLocaleString('es-ES');
const claseMedia = m => m === null ? 'nada' : m > 0 ? 'bien' : m < 0 ? 'mal' : 'nada';

/* ---------- dibujo del círculo ---------- */
function circulo(gente, mapa, ver, elegido, n) {
  const N = gente.length, radio = 222, r = N <= 8 ? 43 : N <= 12 ? 33 : 26, fino = Math.min(1, 7 / Math.max(N, 1));
  const pos = gente.map((g, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return {x: 300 + radio * Math.cos(a), y: 300 + radio * Math.sin(a)}; });
  const lineas = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const a = gente[i], b = gente[j], rel = mapa[par(a.k, b.k)];
    if (!rel) continue;
    const sentidos = rel.mutua ? [[i, j, siente(mapa, a.k, b.k), true]] : [[i, j, siente(mapa, a.k, b.k)], [j, i, siente(mapa, b.k, a.k)]];
    for (const [de, al, v, mutua] of sentidos) if (v && ver(v)) lineas.push({de, al, v, mutua});
  }
  lineas.sort((x, y) => x.v.i - y.v.i);                       // las fuertes por encima
  const suya = l => elegido === null || gente[l.de].k === elegido || gente[l.al].k === elegido;
  const conNumero = lineas.filter(suya).length <= 18;
  const ocupado = pos.map(p => ({x: p.x, y: p.y, r: r + 14}));
  let dibujo = '', numeros = '';
  for (const l of lineas) {
    const p = pos[l.de], q = pos[l.al], t = tipoDe(l.v), dx = q.x - p.x, dy = q.y - p.y, largo = Math.hypot(dx, dy) || 1, ux = dx / largo, uy = dy / largo;
    const ancho = l.v.i ? (1.2 + l.v.i * 1.15) * (.45 + .55 * fino) : 1;
    const lado = l.mutua ? 0 : Math.max(6, ancho / 2 + 3), ox = uy * lado, oy = -ux * lado;
    const punta = l.mutua ? 0 : 10 + ancho;                   // largo de la flecha
    const x1 = p.x + ux * (r + 2) + ox, y1 = p.y + uy * (r + 2) + oy;
    const x2 = q.x - ux * (r + 3 + punta) + ox, y2 = q.y - uy * (r + 3 + punta) + oy;
    const color = mezcla('#e8d6ad', t.color, .4 + .6 * l.v.i / 10);
    const marcada = suya(l);
    const texto = gente[l.de].nombre + (l.mutua ? ' y ' : ' → ') + gente[l.al].nombre + ': ' + t.n + ' ' + l.v.i + '/10' + (l.v.d ? ' (?)' : '') + (l.v.n ? ' · ' + l.v.n : '');
    let flecha = '';
    if (punta) {
      const bx = x2 + ux * punta, by = y2 + uy * punta, medio = 4 + ancho * .7;
      flecha = '<path d="M' + bx + ' ' + by + 'L' + (x2 + uy * medio) + ' ' + (y2 - ux * medio) + 'L' + (x2 - uy * medio) + ' ' + (y2 + ux * medio) + 'Z" fill="' + color + '"/>';
    }
    const coords = 'x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"';
    dibujo += '<g class="af-linea' + (marcada ? '' : ' apagada') + '" data-a="' + n.esc(gente[l.de].k) + '" data-b="' + n.esc(gente[l.al].k) + '"><title>' + n.esc(texto) + '</title>' +
      '<line ' + coords + ' stroke="' + color + '" stroke-width="' + ancho + '"' + (l.v.i ? '' : ' stroke-dasharray="3 7" opacity=".55"') + '/>' + flecha +
      '<line ' + coords + ' class="af-toque" stroke-width="' + Math.max(l.mutua ? 20 : 11, ancho + 2) + '"/></g>';
    if (!marcada) continue;
    /* el número, donde no pise a otro ni a un retrato; si no cabe o hay demasiadas líneas, solo al pasar por encima */
    let sitio = null;
    for (const f of l.mutua ? [.5, .36, .64, .27, .73] : [.66, .57, .75, .46, .36, .27]) {
      const x = p.x + dx * f + ox * 1.3, y = p.y + dy * f + oy * 1.3;
      if (ocupado.every(o => Math.hypot(o.x - x, (o.y - y) * 1.5) > o.r + 24)) { sitio = {x, y}; break; }
    }
    if (sitio) ocupado.push({x: sitio.x, y: sitio.y, r: 24});
    numeros += '<g class="af-num' + (sitio && conNumero ? '' : ' oculto') + '" transform="translate(' + (sitio ? sitio.x : p.x + dx * .5) + ' ' + (sitio ? sitio.y : p.y + dy * .5) + ')">' +
      '<rect x="-27" y="-14" width="54" height="28" rx="14" stroke="' + t.color + '"/><text y="7" text-anchor="middle">' + t.ico + ' ' + l.v.i + '</text></g>';
  }
  const conectados = new Set();
  for (const l of lineas) if (elegido !== null && suya(l)) { conectados.add(gente[l.de].k); conectados.add(gente[l.al].k); }
  const nodos = gente.map((g, i) => '<button type="button" class="af-nodo' + (g.k === elegido ? ' on' : elegido !== null && !conectados.has(g.k) ? ' apagado-n' : '') + '" data-pj="' + n.esc(g.k) + '" aria-pressed="' + (g.k === elegido) + '" style="left:' + pos[i].x / 6 + '%;top:' + pos[i].y / 6 + '%;width:' + r / 3 + '%">' +
    g.img + '<span>' + n.esc(g.nombre) + '</span></button>').join('');
  return '<div class="af-circulo' + (N > 8 ? ' muchos' : '') + '"><svg viewBox="0 0 600 600" aria-hidden="true">' + dibujo + '<g class="af-numeros">' + numeros + '</g></svg>' + nodos + '</div>';
}

/* ---------- tabla de todos contra todos ---------- */
function tabla(gente, mapa, ver, n) {
  const celda = (a, b) => {
    if (a === b) return '<td class="yo"></td>';
    const v = siente(mapa, a.k, b.k);
    const rotulo = a.nombre + ' → ' + b.nombre;
    if (!v) return '<td class="vacia"><button type="button" data-a="' + n.esc(a.k) + '" data-b="' + n.esc(b.k) + '" aria-label="' + n.esc(rotulo + ': sin definir') + '">·</button></td>';
    const t = tipoDe(v), fondo = mezcla('#f6ecd2', '#14404f', v.i / 10);
    return '<td' + (ver(v) ? '' : ' class="fuera"') + '><button type="button" data-a="' + n.esc(a.k) + '" data-b="' + n.esc(b.k) + '" style="background:' + fondo + ';color:' + (v.i >= 5 ? '#fff' : '#2a1d10') + '" title="' + n.esc(rotulo + ': ' + t.n + ' ' + v.i + '/10' + (v.d ? ' (?)' : '') + (v.n ? ' · ' + v.n : '')) + '">' +
      '<b>' + v.i + (v.d ? '<small>?</small>' : '') + '</b><span aria-hidden="true">' + t.ico + '</span></button></td>';
  };
  const dada = a => media(gente.map(b => b !== a && siente(mapa, a.k, b.k)).filter(Boolean).map(signo));
  const recibida = b => media(gente.map(a => a !== b && siente(mapa, a.k, b.k)).filter(Boolean).map(signo));
  return '<p class="apagado">Cada fila es lo que esa persona siente; cada columna, lo que recibe. El color más oscuro es más intensidad.</p>' +
    '<div class="tabla-scroll"><table class="af-tabla"><thead><tr><th>siente ↓ por →</th>' + gente.map(g => '<th scope="col">' + g.img + '<span>' + n.esc(g.nombre) + '</span></th>').join('') + '<th scope="col">Media que da</th></tr></thead><tbody>' +
    gente.map(a => '<tr><th scope="row">' + n.esc(a.nombre) + '</th>' + gente.map(b => celda(a, b)).join('') + '<td class="af-media ' + claseMedia(dada(a)) + '">' + num(dada(a)) + '</td></tr>').join('') +
    '<tr><th scope="row">Media que recibe</th>' + gente.map(b => '<td class="af-media ' + claseMedia(recibida(b)) + '">' + num(recibida(b)) + '</td>').join('') + '<td></td></tr></tbody></table></div>';
}

/* ---------- la sección entera; devuelve la función que la refresca ---------- */
function seccion(caja, n, crew) {
  let vista = 'circulo', elegido = null, minimo = 0, tipo = '', firma = '', verHistorial = false, sembrando = false;
  caja.innerHTML = '<h2>Círculo de afinidad</h2><div class="af-barra"><span class="af-vistas">' +
    '<button type="button" class="btn sec" data-vista="circulo">⭕ Círculo</button><button type="button" class="btn sec" data-vista="tabla">▦ Tabla</button></span>' +
    '<label class="af-min">Desde <input type="range" min="0" max="10" step="1" value="0" aria-label="Intensidad mínima"><output>0</output></label>' +
    '<select class="af-tipo" aria-label="Tipo de relación"></select><button type="button" class="btn af-nueva" hidden>✎ Relación entre dos</button></div>' +
    '<div class="af-cuerpo"><p class="apagado">Cargando…</p></div>';

  const doc = () => n.S.datos.tripulaciones.get(crew);
  const gente = () => {
    const usadas = new Set();                                    // dos con la misma ficha: el segundo va por su id
    return n.miembros(crew).map(([id, p]) => {
      const k = n.fichaWiki(p) && !usadas.has(p.wikiId) ? p.wikiId : id;
      usadas.add(k);
      return {k, nombre: n.nombreDe(p), img: n.retratoDe(p, 'md')};
    });
  };

  /* vuelca los valores de partida la primera vez que entra un editor */
  function sembrar() {
    if (sembrando || !n.S.editor || !partida || !n.S.listas.has('tripulaciones') || (doc() || {}).afinidadInicial) return;
    sembrando = true;
    n.F.runTransaction(n.db, async t => {
      const r = n.ref('tripulaciones', crew), d = (await t.get(r)).data() || {};
      if (!d.afinidadInicial) t.set(r, {afinidad: partida[crew] || {}, afinidadInicial: true}, {mergeFields: ['afinidad', 'afinidadInicial']});
    }).catch(e => console.warn(e));
  }

  /* cambia una pareja y lo apunta en el historial, todo en la misma transacción */
  function guardar(clave, valor, nombres) {
    const quien = (n.S.usuario && n.S.usuario.displayName) || 'Editor';       // nunca el correo: el documento es público
    return n.F.runTransaction(n.db, async t => {
      const r = n.ref('tripulaciones', crew), d = (await t.get(r)).data() || {};
      const mapa = Object.assign({}, mapaDe(d, crew)), antes = mapa[clave] || null;
      if (estable(antes) === estable(valor)) return;
      if (valor) mapa[clave] = valor; else delete mapa[clave];
      const historial = (d.afinidadHistorial || []).concat({f: Date.now(), q: quien, p: clave, na: nombres[0], nb: nombres[1], de: antes, a: valor}).slice(-TOPE);
      t.set(r, {afinidad: mapa, afinidadInicial: true, afinidadHistorial: historial}, {mergeFields: ['afinidad', 'afinidadInicial', 'afinidadHistorial']});
    }).then(() => n.aviso('Guardado.'), e => n.aviso('No se ha guardado: ' + (e.code || e.message)));
  }

  /* ---- ficha de una pareja: editable para editores, de lectura para el resto ---- */
  function abrirPar(x, y) {
    const g = gente(), ga = g.find(p => p.k === (x < y ? x : y)), gb = g.find(p => p.k === (x < y ? y : x));
    if (!ga || !gb) return;
    const clave = par(x, y), rel = mapaDe(doc(), crew)[clave] || {mutua: true, ab: null, ba: null};
    const cab = '<div class="af-pareja">' + ga.img + '<span aria-hidden="true">⇄</span>' + gb.img + '</div><h2>' + n.esc(ga.nombre) + ' y ' + n.esc(gb.nombre) + '</h2>';
    if (!n.S.editor) {
      const linea = (titulo, v) => '<h3>' + n.esc(titulo) + '</h3>' + (v ? '<p><b>' + tipoDe(v).ico + ' ' + n.esc(tipoDe(v).n) + ' · ' + v.i + '/10</b>' + (v.d ? ' <span class="duda">(?)</span>' : '') + '</p>' + (v.n ? '<p class="apagado">' + n.esc(v.n) + '</p>' : '') : '<p class="apagado">Sin definir.</p>');
      n.dialogo(cab + (rel.mutua ? linea('Relación mutua', rel.ab) : linea(ga.nombre + ' por ' + gb.nombre, rel.ab) + linea(gb.nombre + ' por ' + ga.nombre, rel.ba)) +
        '<div class="pie-form"><button data-cerrar class="btn">Cerrar</button></div>');
      return;
    }
    const bloque = (s, titulo, v) => {
      const propio = v && !TIPOS[v.t];
      return '<fieldset class="af-sentido" data-s="' + s + '"><legend data-titulo="' + n.esc(titulo) + '">' + n.esc(titulo) + '</legend>' +
        '<label class="check"><input type="checkbox" name="' + s + 'hay"' + (v ? ' checked' : '') + '> Definida</label>' +
        '<label>Intensidad: <output>' + (v ? v.i : 5) + '</output>/10<input type="range" name="' + s + 'i" min="0" max="10" step="1" value="' + (v ? v.i : 5) + '"></label>' +
        '<label>Tipo<select name="' + s + 't">' + Object.entries(TIPOS).map(([k, t]) => '<option value="' + k + '"' + (v && v.t === k ? ' selected' : '') + '>' + t.ico + ' ' + t.n + '</option>').join('') +
        '<option value="*"' + (propio ? ' selected' : '') + '>◆ Otro (escribirlo)…</option></select></label>' +
        '<div class="af-propio"><label>Tipo propio<input name="' + s + 'propio" maxlength="30" value="' + n.esc(propio ? v.t : '') + '"></label>' +
        '<label class="check"><input type="checkbox" name="' + s + 'neg"' + (propio && v.neg ? ' checked' : '') + '> Es negativa (resta afinidad)</label></div>' +
        '<label>Motivo<textarea name="' + s + 'n" rows="2" maxlength="300">' + n.esc(v ? v.n || '' : '') + '</textarea></label>' +
        '<label class="check"><input type="checkbox" name="' + s + 'd"' + (v && v.d ? ' checked' : '') + '> Dudoso (?)</label></fieldset>';
    };
    const d = n.dialogo(cab + '<label class="check"><input type="checkbox" name="mutua"' + (rel.mutua ? ' checked' : '') + '> La misma en los dos sentidos (mutua)</label>' +
      bloque('ab', ga.nombre + ' siente por ' + gb.nombre, rel.ab) + bloque('ba', gb.nombre + ' siente por ' + ga.nombre, rel.mutua ? rel.ab : rel.ba) +
      '<div class="pie-form">' + (mapaDe(doc(), crew)[clave] ? '<button type="button" class="btn peligro" data-borrar>Borrar</button>' : '') +
      '<button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
        const leer = s => {
          const e = k => f.elements[s + k];
          if (!e('hay').checked) return null;
          let t = e('t').value, neg = false;
          if (t === '*') {
            t = e('propio').value.trim();
            if (!t) { n.aviso('Escribe el nombre del tipo.'); return false; }
            const conocido = Object.keys(TIPOS).find(k => TIPOS[k].n.toLowerCase() === t.toLowerCase());
            if (conocido) t = conocido; else neg = e('neg').checked;
          }
          return Object.assign({i: Number(e('i').value), t, n: e('n').value.trim(), d: e('d').checked}, neg ? {neg} : {});
        };
        const mutua = f.elements.mutua.checked, ab = leer('ab'), ba = mutua ? null : leer('ba');
        if (ab === false || ba === false) return false;
        guardar(clave, ab || ba ? {mutua, ab, ba} : null, [ga.nombre, gb.nombre]);
      });
    const form = d.querySelector('form'), bloques = [...d.querySelectorAll('.af-sentido')];
    const ajustar = () => {
      const mutua = form.elements.mutua.checked;
      bloques[1].hidden = mutua;
      const titulo = bloques[0].querySelector('legend');
      titulo.textContent = mutua ? 'Entre los dos' : titulo.dataset.titulo;
      for (const b of bloques) b.querySelector('.af-propio').hidden = b.querySelector('select').value !== '*';
    };
    for (const b of bloques) {
      const s = b.dataset.s;
      /* al tocar cualquier cosa queda definida, y lo que ponéis a mano deja de ser dudoso */
      b.addEventListener('input', ev => {
        if (ev.target.name === s + 'hay' || ev.target.name === s + 'd') return;
        form.elements[s + 'hay'].checked = true;
        if (ev.target.name !== s + 'n') form.elements[s + 'd'].checked = false;
        b.querySelector('output').textContent = form.elements[s + 'i'].value;
      });
    }
    form.addEventListener('change', ajustar);
    ajustar();
    const borrar = d.querySelector('[data-borrar]');
    if (borrar) borrar.onclick = () => { if (confirm('¿Borrar la relación entre ' + ga.nombre + ' y ' + gb.nombre + '? Se puede deshacer desde el historial.')) { d.close(); guardar(clave, null, [ga.nombre, gb.nombre]); } };
  }

  function elegirDos() {
    const g = gente();
    if (g.length < 2) return n.aviso('Hacen falta al menos dos tripulantes.');
    const opciones = sel => g.map(p => '<option value="' + n.esc(p.k) + '"' + (p.k === sel ? ' selected' : '') + '>' + n.esc(p.nombre) + '</option>').join('');
    const primero = elegido || g[0].k, segundo = g.find(p => p.k !== primero).k;
    let pareja = null;
    const d = n.dialogo('<h2>Relación entre dos</h2><label>Tripulante<select name="a">' + opciones(primero) + '</select></label><label>Con<select name="b">' + opciones(segundo) + '</select></label>' +
      '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Continuar</button></div>', f => {
        if (f.a.value === f.b.value) { n.aviso('Elige dos distintos.'); return false; }
        pareja = [f.a.value, f.b.value];
      });
    d.addEventListener('close', () => { if (pareja) abrirPar(...pareja); });
  }

  /* ---- paneles bajo el dibujo ---- */
  function listaElegido(g, mapa, ver) {
    const yo = g.find(p => p.k === elegido);
    const filas = g.filter(p => p !== yo).map(p => {
      const rel = mapa[par(yo.k, p.k)];
      const ida = siente(mapa, yo.k, p.k), vuelta = siente(mapa, p.k, yo.k);
      return {p, rel, ida, vuelta, orden: Math.max(ida && ver(ida) ? ida.i : -1, vuelta && ver(vuelta) ? vuelta.i : -1)};
    }).sort((a, b) => b.orden - a.orden);
    const filtrando = minimo > 0 || tipo !== '';
    const dato = (flecha, v) => v ? '<span class="af-dato' + (ver(v) ? '' : ' fuera') + '"><i style="background:' + tipoDe(v).color + '"></i>' + flecha + ' ' + tipoDe(v).ico + ' ' + n.esc(tipoDe(v).n) + ' <b>' + v.i + '</b>' + (v.d ? ' <span class="duda">(?)</span>' : '') + '</span>' : '<span class="af-dato nada">' + flecha + ' sin definir</span>';
    return '<div class="af-panel"><h3>Relaciones de ' + n.esc(yo.nombre) + ' <button type="button" class="btn sec" data-todos>Ver a todos</button></h3><ul class="af-lista">' +
      filas.filter(f => !filtrando || f.orden >= 0).map(f => '<li><button type="button" data-a="' + n.esc(yo.k) + '" data-b="' + n.esc(f.p.k) + '">' + f.p.img.replace('avatar md', 'avatar sm') + '<span class="af-nombre">' + n.esc(f.p.nombre) + '</span>' +
        (f.rel && f.rel.mutua ? dato('⇄', f.ida) : dato('→', f.ida) + dato('←', f.vuelta)) + '</button></li>').join('') + '</ul></div>';
  }
  function medias(g, mapa) {
    const dadas = a => g.map(b => b !== a && siente(mapa, a.k, b.k)).filter(Boolean).map(signo);
    const recibidas = b => g.map(a => a !== b && siente(mapa, a.k, b.k)).filter(Boolean).map(signo);
    const todas = g.flatMap(dadas), total = media(todas);
    const huecos = g.length * (g.length - 1);
    return '<div class="af-panel"><h3>Afinidad media</h3><p class="af-total">Toda la tripulación: <b class="af-media ' + claseMedia(total) + '">' + num(total) + '</b> <small>(' + todas.length + ' de ' + huecos + ' sentidos definidos)</small></p>' +
      '<ul class="af-medias">' + g.map(a => ({a, d: media(dadas(a)), r: media(recibidas(a))})).sort((x, y) => (y.d === null ? -99 : y.d) - (x.d === null ? -99 : x.d))
        .map(x => '<li><span class="af-nombre">' + n.esc(x.a.nombre) + '</span><span>da <b class="af-media ' + claseMedia(x.d) + '">' + num(x.d) + '</b></span><span>recibe <b class="af-media ' + claseMedia(x.r) + '">' + num(x.r) + '</b></span></li>').join('') + '</ul>' +
      '<p class="apagado ayuda">De −10 a +10: amistad, confianza, amor, lealtad y admiración suman; rivalidad, desconfianza y odio restan. Lo que está sin definir no cuenta.</p></div>';
  }
  const frase = v => v ? tipoDe(v).ico + ' ' + n.esc(tipoDe(v).n) + ' ' + v.i + (v.d ? ' (?)' : '') : 'sin definir';
  function cambiosDe(h) {
    const partes = [], antes = h.de || {mutua: true}, ahora = h.a || {mutua: true};
    const lado = (r, s) => r.mutua ? r.ab || null : r[s] || null;
    const sentidos = antes.mutua && ahora.mutua ? [['ab', '⇄']] : [['ab', '→'], ['ba', '←']];
    for (const [s, flecha] of sentidos) {
      const x = lado(antes, s), y = lado(ahora, s);
      if (estable(x) === estable(y)) continue;
      const soloNota = x && y && x.i === y.i && x.t === y.t && !!x.d === !!y.d;
      partes.push(flecha + ' ' + (soloNota ? frase(y) + ': cambió el motivo' : 'de ' + frase(x) + ' a ' + frase(y)));
    }
    if (!!antes.mutua !== !!ahora.mutua && h.de && h.a) partes.push(ahora.mutua ? 'pasa a ser mutua' : 'pasa a tener dos sentidos');
    return partes.join(' · ');
  }
  function historial() {
    const l = (doc() || {}).afinidadHistorial || [];
    return '<details class="af-historial"' + (verHistorial ? ' open' : '') + '><summary>Historial de cambios (' + l.length + ')</summary>' + (l.length ? '<ul class="papelera">' + l.map((h, i) => ({h, i})).reverse().slice(0, 60).map(({h, i}) =>
      '<li><div><b>' + n.esc(h.na) + ' y ' + n.esc(h.nb) + '</b><small>' + new Date(h.f).toLocaleString('es-ES', {dateStyle: 'medium', timeStyle: 'short'}) + ' · ' + n.esc(h.q) + '</small><span>' + cambiosDe(h) + '</span></div>' +
      (n.S.editor ? '<button type="button" class="btn sec" data-deshacer="' + i + '">↩ Deshacer</button>' : '') + '</li>').join('') + '</ul>' : '<p class="apagado">Todavía no hay cambios.</p>') + '</details>';
  }
  function deshacer(i) {
    const h = ((doc() || {}).afinidadHistorial || [])[i];
    if (!h) return;
    const actual = mapaDe(doc(), crew)[h.p] || null;
    if (estable(actual) === estable(h.de)) return n.aviso('Ya está como antes de ese cambio.');
    if (estable(actual) !== estable(h.a) && !confirm('Esa relación ha vuelto a cambiar después. ¿Dejarla como estaba antes de este cambio?')) return;
    guardar(h.p, h.de, [h.na, h.nb]);
  }

  /* ---- pintar ---- */
  function pintar() {
    if (!partida || !n.S.listas.has('tripulaciones')) return;
    sembrar();
    const g = gente(), mapa = mapaDe(doc(), crew);
    if (elegido !== null && !g.some(p => p.k === elegido)) elegido = null;
    const nueva = estable([g, mapa, (doc() || {}).afinidadHistorial || [], n.S.editor, vista, elegido, minimo, tipo]);
    if (nueva === firma) return;
    firma = nueva;
    caja.querySelector('.af-nueva').hidden = !n.S.editor;
    caja.querySelectorAll('[data-vista]').forEach(b => { b.classList.toggle('on', b.dataset.vista === vista); b.setAttribute('aria-pressed', b.dataset.vista === vista); });
    /* tipos que se usan en esta tripulación, además de los fijos */
    const usados = new Map(Object.entries(TIPOS).map(([k, t]) => [k, t]));
    const presentes = new Set(g.map(p => p.k));                  // los de quien no está no salen en la leyenda
    for (const [k, rel] of Object.entries(mapa)) if (k.split('~').every(x => presentes.has(x))) for (const v of [rel.ab, rel.ba]) if (v && !usados.has(v.t)) usados.set(v.t, tipoDe(v));
    if (tipo && !usados.has(tipo)) tipo = '';
    caja.querySelector('.af-tipo').innerHTML = '<option value="">Todos los tipos</option>' + [...usados].map(([k, t]) => '<option value="' + n.esc(k) + '"' + (k === tipo ? ' selected' : '') + '>' + t.ico + ' ' + n.esc(t.n) + '</option>').join('');
    const cuerpo = caja.querySelector('.af-cuerpo');
    if (g.length < 2) { cuerpo.innerHTML = '<p class="apagado">Hacen falta al menos dos tripulantes.</p>'; return; }
    const ver = v => v.i >= minimo && (!tipo || v.t === tipo);
    const leyenda = '<ul class="af-leyenda">' + [...usados].map(([k, t]) => '<li><button type="button" data-tipo="' + n.esc(k) + '" aria-pressed="' + (k === tipo) + '"' + (k === tipo ? ' class="on"' : '') + '><i style="background:' + t.color + '"></i>' + t.ico + ' ' + n.esc(t.n) + '</button></li>').join('') + '</ul>' +
      '<p class="apagado ayuda">' + (vista === 'tabla' ? 'Un punto: sin definir. ' : 'Cuanto más gruesa y viva la línea, más intensa (0 a 10). Línea sola: mutua. Dos líneas con flecha: cada sentido por separado. Sin línea: sin definir. ') + '(?) = dato dudoso o deducido de los Apuntes.</p>';
    cuerpo.innerHTML = (vista === 'tabla' ? tabla(g, mapa, ver, n) + leyenda + medias(g, mapa)
      : '<div class="af-doble"><div>' + circulo(g, mapa, ver, elegido, n) + leyenda + '</div><div>' +
        (elegido !== null ? listaElegido(g, mapa, ver) : '<p class="apagado af-pista">Toca a un tripulante para ver solo sus relaciones.</p>') + medias(g, mapa) + '</div></div>') + historial();
    cuerpo.querySelector('details').addEventListener('toggle', ev => { verHistorial = ev.target.open; });
  }

  caja.addEventListener('click', ev => {
    const b = ev.target.closest('button'), linea = ev.target.closest('.af-linea');
    if (linea && !linea.classList.contains('apagada')) return abrirPar(linea.dataset.a, linea.dataset.b);
    if (!b) { if (elegido !== null && ev.target.closest('.af-circulo')) { elegido = null; pintar(); } return; }
    if (b.dataset.vista) vista = b.dataset.vista;
    else if (b.dataset.pj !== undefined) elegido = elegido === b.dataset.pj ? null : b.dataset.pj;
    else if (b.hasAttribute('data-todos')) elegido = null;
    else if (b.dataset.tipo !== undefined) tipo = tipo === b.dataset.tipo ? '' : b.dataset.tipo;
    else if (b.dataset.deshacer !== undefined) return deshacer(Number(b.dataset.deshacer));
    else if (b.classList.contains('af-nueva')) return elegirDos();
    else if (b.dataset.a !== undefined) return abrirPar(b.dataset.a, b.dataset.b);
    else return;
    pintar();
  });
  caja.querySelector('.af-min input').addEventListener('input', ev => { minimo = Number(ev.target.value); caja.querySelector('.af-min output').textContent = minimo; pintar(); });
  caja.querySelector('.af-tipo').addEventListener('change', ev => { tipo = ev.target.value; pintar(); });

  cargarPartida().then(pintar, () => { caja.querySelector('.af-cuerpo').innerHTML = '<p class="apagado">No se han podido cargar los datos del círculo. Recarga la página.</p>'; });
  return pintar;
}

return {seccion, siente, TIPOS};
})();
