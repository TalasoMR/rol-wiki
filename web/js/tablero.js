/* Tablero de casillas compartido en tiempo real. Documentos: tablero/config, tablero/fondo y fichas/{id}.
   Lo abre editables.js, que le pasa la conexión en «N». */
window.Tablero = (function () {
'use strict';
const C = 48;                       // lado de una casilla, en píxeles del tablero
const MIN = 5, MAX = 50, MAX_FONDO = 900000;
const acotar = (n, a, b) => Math.min(b, Math.max(a, n));
const colorValido = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#a23b2a';
const imagenValida = s => /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s || '');
const textoSobre = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#1c1206' : '#fff'; };

/* casilla libre más cercana a (f, c) */
function libreCercana(f, c, filas, columnas, ocupadas) {
  let mejor = null, d = Infinity;
  for (let i = 0; i < filas; i++) for (let j = 0; j < columnas; j++) {
    if (ocupadas.has(i + ',' + j)) continue;
    const x = (i - f) * (i - f) + (j - c) * (j - c);
    if (x < d) { d = x; mejor = [i, j]; }
  }
  return mejor || [acotar(f, 0, filas - 1), acotar(c, 0, columnas - 1)];
}
/* la imagen de fondo se reduce hasta que cabe en un documento de la base de datos */
function reducir(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const [lado, q] of [[2400, .85], [2048, .8], [1600, .75], [1280, .7], [1024, .65], [800, .6]]) {
        const k = Math.min(1, lado / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const s = c.toDataURL('image/webp', q);
        if (s.length <= MAX_FONDO) return ok(s);
      }
      mal(new Error('La imagen es demasiado grande'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('Ese archivo no es una imagen')); };
    img.src = url;
  });
}

function vista($app, N) {
  const esc = N.esc;
  let vivo = false, raiz = null, visor = null, mundo = null;
  let esc_ = 1, ox = 0, oy = 0, medidas = '', encajado = false, resaltada = null, fondoPuesto = null;
  const punteros = new Map();
  let arrastre = null, pellizco = null;
  const $ = s => raiz.querySelector(s);

  const config = () => {
    const d = N.S.datos.tablero.get('config') || {};
    return {filas: acotar(Math.round(d.filas) || 15, MIN, MAX), columnas: acotar(Math.round(d.columnas) || 20, MIN, MAX), cuadricula: d.cuadricula !== false};
  };
  const fichas = () => [...N.S.datos.fichas].sort((a, b) => String(a[1].nombre).localeCompare(b[1].nombre, 'es'));
  /* por si alguien reduce el tablero mientras otro mueve: nunca se dibuja fuera */
  const casilla = (p, cf) => [acotar(Math.round(p.fila) || 0, 0, cf.filas - 1), acotar(Math.round(p.col) || 0, 0, cf.columnas - 1)];
  const guardarConfig = cambios => N.escribir(N.F.setDoc(N.ref('tablero', 'config'), Object.assign(config(), cambios)));

  /* retrato de la ficha: personaje de la wiki o de nuestras tripulaciones */
  function vinculado(v) {
    const [tipo, id] = String(v || '').split(':');
    if (tipo === 'wiki') { const e = N.W().D.ent[id]; return e ? {nombre: N.W().nom(e), retrato: e.retrato} : null; }
    const p = tipo === 'pj' && N.S.datos.personajes.get(id);
    if (!p) return null;
    const e = N.fichaWiki(p);
    return {nombre: N.nombreDe(p), retrato: e ? e.retrato : window.Retratos.de('pj-' + id)};
  }
  function disco(f, clase) {
    const v = vinculado(f.vinculo), color = colorValido(f.color);
    const dentro = v && v.retrato ? '<img src="' + esc(v.retrato) + '" alt="" draggable="false">' : esc(String(f.nombre || '?').trim().slice(0, 2).toUpperCase());
    return '<span class="disco ' + (clase || '') + '" style="border-color:' + color + ';background:' + color + ';color:' + textoSobre(color) + '">' + dentro + '</span>';
  }

  /* ---------- zoom y desplazamiento ---------- */
  const aplicar = () => { mundo.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + esc_ + ')'; };
  function zoom(f, x, y) {
    const nueva = acotar(esc_ * f, .1, 4);
    ox = x - (x - ox) * nueva / esc_; oy = y - (y - oy) * nueva / esc_; esc_ = nueva; aplicar();
  }
  function encajar() {
    const cf = config(), w = cf.columnas * C, h = cf.filas * C;
    esc_ = acotar(Math.min(visor.clientWidth / w, visor.clientHeight / h) * .97, .1, 1.5);
    ox = (visor.clientWidth - w * esc_) / 2; oy = (visor.clientHeight - h * esc_) / 2; aplicar();
  }
  function centrarEn(id) {
    const p = N.S.datos.fichas.get(id); if (!p) return;
    const [f, c] = casilla(p, config());
    esc_ = Math.max(esc_, .9);
    ox = visor.clientWidth / 2 - (c + .5) * C * esc_; oy = visor.clientHeight / 2 - (f + .5) * C * esc_; aplicar();
    resaltada = id; pintarFichas();
    visor.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    setTimeout(() => { if (resaltada === id && vivo) { resaltada = null; pintarFichas(); } }, 2500);
  }

  /* ---------- pintado ---------- */
  function pintarTablero() {
    const cf = config(), m = cf.filas + 'x' + cf.columnas;
    mundo.style.width = cf.columnas * C + 'px'; mundo.style.height = cf.filas * C + 'px';
    $('.rejilla-t').hidden = !cf.cuadricula;
    const img = (N.S.datos.tablero.get('fondo') || {}).img || '';
    if (img !== fondoPuesto) {
      fondoPuesto = img;
      const el = $('.fondo-t');
      el.hidden = !imagenValida(img);
      if (imagenValida(img)) el.src = img; else el.removeAttribute('src');
    }
    const fila = $('[name=filas]'), col = $('[name=columnas]');
    if (document.activeElement !== fila) fila.value = cf.filas;
    if (document.activeElement !== col) col.value = cf.columnas;
    $('[name=cuadricula]').checked = cf.cuadricula;
    $('.quitar-fondo').hidden = !(N.S.editor && img);
    if (m !== medidas) { medidas = m; if (!encajado || !N.S.editor) { encajado = true; encajar(); } }
  }
  function pintarFichas() {
    const cf = config(), capa = $('.capa-fichas'), porCasilla = new Map();
    const moviendo = arrastre && arrastre.id;
    const html = fichas().map(([id, p]) => {
      const [f, c] = casilla(p, cf), k = f + ',' + c, n = porCasilla.get(k) || 0;
      porCasilla.set(k, n + 1);
      if (id === moviendo) return '';
      return '<div class="ficha' + (id === resaltada ? ' resaltada' : '') + '" data-f="' + esc(id) + '" style="left:' + (c * C + n * 7) + 'px;top:' + (f * C + n * 7) + 'px">' +
        disco(p) + '<span class="rotulo">' + esc(p.nombre) + '</span></div>';
    }).join('');
    const quieta = moviendo && capa.querySelector('.arrastrando');
    capa.innerHTML = html;
    if (quieta) capa.appendChild(quieta);
    $('.lista-fichas').innerHTML = N.S.datos.fichas.size ? fichas().map(([id, p]) => {
      const v = vinculado(p.vinculo), [f, c] = casilla(p, cf);
      return '<li><button type="button" class="ir" data-ir="' + esc(id) + '">' + disco(p, 'sm') + '<span><b>' + esc(p.nombre) + '</b><small>fila ' + (f + 1) + ', columna ' + (c + 1) + (v ? ' · ' + esc(v.nombre) : '') + '</small></span></button>' +
        (N.S.editor ? '<button type="button" class="ed" data-ed="' + esc(id) + '" title="Editar">✎</button><button type="button" class="ed" data-del="' + esc(id) + '" title="Eliminar">✕</button>' : '') + '</li>';
    }).join('') : '<li class="apagado">Todavía no hay fichas.</li>';
  }

  /* ---------- fichas ---------- */
  function borrar(id) {
    const p = N.S.datos.fichas.get(id);
    if (p && confirm('¿Eliminar la ficha «' + p.nombre + '»?')) { N.escribir(N.F.deleteDoc(N.ref('fichas', id))); return true; }
    return false;
  }
  function editar(id) {
    const p = id ? N.S.datos.fichas.get(id) : {nombre: '', color: '#a23b2a', vinculo: ''};
    if (!p) return;
    const nuestros = N.TRIPULACIONES.map(([k, n]) => '<optgroup label="' + esc(n) + '">' + N.miembros(k).map(([i, m]) => '<option value="pj:' + esc(i) + '">' + esc(N.nombreDe(m)) + '</option>').join('') + '</optgroup>').join('');
    const wiki = Object.values(N.W().D.ent).filter(e => e.tipo === 'personaje' || e.tipo === 'dios').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const d = N.dialogo('<h2>' + (id ? 'Editar ficha' : 'Nueva ficha') + '</h2>' +
      '<label>Vincular a un personaje (opcional)<select name="vinculo"><option value="">Sin vincular</option>' + nuestros +
      '<optgroup label="Personajes de la wiki">' + wiki.map(e => '<option value="wiki:' + esc(e.id) + '">' + esc(N.W().nom(e)) + '</option>').join('') + '</optgroup></select></label>' +
      '<label>Nombre<input name="nombre" required maxlength="30" autocomplete="off" value="' + esc(p.nombre) + '"></label>' +
      '<label>Color<input name="color" type="color" value="' + colorValido(p.color) + '"></label>' +
      '<p><button type="button" class="btn sec" data-ret hidden>📷 Retrato del personaje</button></p>' +
      '<div class="pie-form">' + (id ? '<button type="button" class="btn peligro" data-borrar>Eliminar</button>' : '') + '<button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>',
      f => {
        const nombre = f.nombre.value.trim();
        if (!nombre) return false;
        const datos = {nombre, color: colorValido(f.color.value), vinculo: f.vinculo.value};
        if (id) return void N.escribir(N.F.updateDoc(N.ref('fichas', id), datos));
        const cf = config(), ocupadas = new Set(fichas().map(([, x]) => casilla(x, cf).join(',')));
        // nace en la casilla libre más cercana al centro de lo que se está viendo
        const c = acotar(Math.floor((visor.clientWidth / 2 - ox) / esc_ / C), 0, cf.columnas - 1), fi = acotar(Math.floor((visor.clientHeight / 2 - oy) / esc_ / C), 0, cf.filas - 1);
        const [fila, col] = libreCercana(fi, c, cf.filas, cf.columnas, ocupadas);
        N.escribir(N.F.setDoc(N.ref('fichas', N.nuevoId()), Object.assign(datos, {fila, col, creado: Date.now()})));
      });
    const f = d.querySelector('form');
    f.vinculo.value = p.vinculo || '';
    const ret = d.querySelector('[data-ret]');
    /* a quién pertenece el retrato del vínculo elegido */
    const duenio = () => {
      const [tipo, i] = String(f.vinculo.value).split(':');
      const q = tipo === 'pj' && N.S.datos.personajes.get(i), e = tipo === 'wiki' ? N.W().D.ent[i] : q && N.fichaWiki(q);
      return e ? [e.id, e.nombre] : q ? ['pj-' + i, q.nombre] : null;
    };
    ret.hidden = !duenio();
    ret.onclick = () => { const q = duenio(); if (q) { d.close(); window.Retratos.editar(q[0], q[1]); } };
    f.vinculo.onchange = () => { const v = vinculado(f.vinculo.value); if (v) f.nombre.value = v.nombre.slice(0, 30); ret.hidden = !duenio(); };
    const b = d.querySelector('[data-borrar]');
    if (b) b.onclick = () => { if (borrar(id)) d.close(); };
  }

  /* ---------- tamaño ---------- */
  function redimensionar() {
    const antes = config();
    const filas = acotar(Math.round(Number($('[name=filas]').value)) || antes.filas, MIN, MAX);
    const columnas = acotar(Math.round(Number($('[name=columnas]').value)) || antes.columnas, MIN, MAX);
    document.activeElement.blur();
    if (filas === antes.filas && columnas === antes.columnas) return pintarTablero();
    const l = fichas(), dentro = l.filter(([, p]) => p.fila < filas && p.col < columnas), fuera = l.filter(([, p]) => !(p.fila < filas && p.col < columnas));
    if (fuera.length && !confirm(fuera.length + ' ficha(s) quedan fuera del nuevo tamaño: ' + fuera.map(([, p]) => p.nombre).join(', ') + '. Se recolocarán en la casilla libre más cercana, sin borrarse. ¿Seguir?')) return pintarTablero();
    const ocupadas = new Set(dentro.map(([, p]) => p.fila + ',' + p.col));
    const lote = N.F.writeBatch(N.db);
    lote.set(N.ref('tablero', 'config'), {filas, columnas, cuadricula: antes.cuadricula});
    for (const [id, p] of fuera) {
      const [f, c] = libreCercana(Math.min(p.fila, filas - 1), Math.min(p.col, columnas - 1), filas, columnas, ocupadas);
      ocupadas.add(f + ',' + c);
      lote.update(N.ref('fichas', id), {fila: f, col: c});
    }
    encajado = false;
    N.escribir(lote.commit());
  }

  /* ---------- puntero: arrastrar ficha, mover el tablero y pellizco ---------- */
  const enVisor = ev => { const r = visor.getBoundingClientRect(); return {x: ev.clientX - r.left, y: ev.clientY - r.top}; };
  function abajo(ev) {
    if (ev.button > 0 || ev.target.closest('.zoom-t')) return;
    ev.preventDefault();
    try { visor.setPointerCapture(ev.pointerId); } catch (e) { /* puntero sintético */ }
    punteros.set(ev.pointerId, enVisor(ev));
    if (punteros.size === 2) {               // pellizco: se abandona lo que se estuviera arrastrando
      const [a, b] = [...punteros.values()];
      pellizco = {d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
      if (arrastre) { arrastre = null; pintarFichas(); }
      return;
    }
    const el = ev.target.closest('.ficha'), q = enVisor(ev);
    arrastre = {x0: q.x, y0: q.y, x: q.x, y: q.y, movido: false, el: el && N.S.editor ? el : null, id: el && N.S.editor ? el.dataset.f : null, toca: el ? el.dataset.f : null};
    if (arrastre.el) { arrastre.left = parseFloat(el.style.left); arrastre.top = parseFloat(el.style.top); el.classList.add('arrastrando'); }
  }
  function mueve(ev) {
    if (!punteros.has(ev.pointerId)) return;
    const q = enVisor(ev);
    punteros.set(ev.pointerId, q);
    if (pellizco && punteros.size >= 2) {
      const [a, b] = [...punteros.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      ox += x - pellizco.x; oy += y - pellizco.y;
      zoom(d / (pellizco.d || d || 1), x, y);
      pellizco = {d, x, y};
      return;
    }
    if (!arrastre) return;
    if (!arrastre.movido && Math.hypot(q.x - arrastre.x0, q.y - arrastre.y0) < 6) return;
    arrastre.movido = true;
    if (arrastre.el) {
      arrastre.el.style.left = arrastre.left + (q.x - arrastre.x0) / esc_ + 'px';
      arrastre.el.style.top = arrastre.top + (q.y - arrastre.y0) / esc_ + 'px';
    } else { ox += q.x - arrastre.x; oy += q.y - arrastre.y; aplicar(); }
    arrastre.x = q.x; arrastre.y = q.y;
  }
  function arriba(ev) {
    if (!punteros.delete(ev.pointerId)) return;
    if (punteros.size < 2) pellizco = null;
    const a = arrastre;
    if (!a || punteros.size) return;
    arrastre = null;
    if (ev.type === 'pointercancel') return pintarFichas();
    if (a.el && a.movido) {
      const cf = config(), q = enVisor(ev);
      const x = a.left + (q.x - a.x0) / esc_ + C / 2, y = a.top + (q.y - a.y0) / esc_ + C / 2;
      const col = acotar(Math.floor(x / C), 0, cf.columnas - 1), fila = acotar(Math.floor(y / C), 0, cf.filas - 1);
      if (N.S.datos.fichas.has(a.id)) N.escribir(N.F.updateDoc(N.ref('fichas', a.id), {fila, col}));
    } else if (a.toca && !a.movido) {
      if (N.S.editor) editar(a.toca);
      else { const p = N.S.datos.fichas.get(a.toca), v = p && vinculado(p.vinculo); if (p) N.aviso(p.nombre + (v && v.nombre !== p.nombre ? ' · ' + v.nombre : '')); }
    }
    pintarFichas();
  }

  function pintar() {
    vivo = false; punteros.clear(); arrastre = pellizco = null; encajado = false; medidas = ''; fondoPuesto = null;
    if (!['tablero', 'fichas', 'personajes'].every(c => N.S.listas.has(c))) { $app.innerHTML = '<h1 class="titulo-pag">Tablero</h1><p class="vacio">Cargando…</p>'; return; }
    const ed = N.S.editor, dis = ed ? '' : ' disabled';
    $app.innerHTML = '<h1 class="titulo-pag">Tablero</h1><div class="raiz">' + N.barraSesion() +
      '<div class="perg barra-t"><label>Filas <input type="number" name="filas" min="' + MIN + '" max="' + MAX + '"' + dis + '></label><label>Columnas <input type="number" name="columnas" min="' + MIN + '" max="' + MAX + '"' + dis + '></label>' +
      '<label class="check"><input type="checkbox" name="cuadricula"' + dis + '> Cuadrícula</label>' +
      (ed ? '<button type="button" class="btn nueva-ficha">＋ Ficha</button><label class="btn sec">🖼 Imagen de fondo<input type="file" name="fondo" accept="image/*" hidden></label><button type="button" class="btn sec quitar-fondo">Quitar fondo</button><button type="button" class="btn peligro vaciar">Vaciar tablero</button>'
        : '<span class="apagado">Solo lectura: inicia sesión para mover fichas.</span><span class="quitar-fondo" hidden></span>') + '</div>' +
      '<div class="panel-tablero"><div class="visor"><div class="mundo"><img class="fondo-t" alt="" draggable="false" hidden><div class="rejilla-t"></div><div class="capa-fichas"></div></div>' +
      '<div class="zoom-t mapa-ctl"><button type="button" data-z="mas" title="Acercar">＋</button><button type="button" data-z="menos" title="Alejar">－</button><button type="button" data-z="todo" title="Ver entero">⤢</button></div></div>' +
      '<aside class="perg lat-t"><h2>Fichas</h2><ul class="lista-fichas"></ul></aside></div></div>';
    raiz = $app.querySelector('.raiz'); visor = $('.visor'); mundo = $('.mundo'); vivo = true;
    N.accionesSesion(raiz);

    visor.addEventListener('pointerdown', abajo);
    visor.addEventListener('pointermove', mueve);
    visor.addEventListener('pointerup', arriba);
    visor.addEventListener('pointercancel', arriba);
    visor.addEventListener('wheel', ev => { ev.preventDefault(); const q = enVisor(ev); zoom(ev.deltaY < 0 ? 1.15 : 1 / 1.15, q.x, q.y); }, {passive: false});
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const cx = visor.clientWidth / 2, cy = visor.clientHeight / 2;
      if (b.dataset.z === 'mas') zoom(1.4, cx, cy);
      else if (b.dataset.z === 'menos') zoom(1 / 1.4, cx, cy);
      else if (b.dataset.z === 'todo') encajar();
      else if (b.dataset.ir) centrarEn(b.dataset.ir);
      else if (b.dataset.ed) editar(b.dataset.ed);
      else if (b.dataset.del) borrar(b.dataset.del);
      else if (b.classList.contains('nueva-ficha')) editar(null);
      else if (b.classList.contains('quitar-fondo')) { if (confirm('¿Quitar la imagen de fondo?')) N.escribir(N.F.deleteDoc(N.ref('tablero', 'fondo'))); }
      else if (b.classList.contains('vaciar')) {
        const n = N.S.datos.fichas.size;
        if (!n) return N.aviso('El tablero ya está vacío.');
        if (!confirm('¿Vaciar el tablero? Se eliminan las ' + n + ' fichas (el fondo y el tamaño se quedan).')) return;
        const lote = N.F.writeBatch(N.db);
        for (const id of N.S.datos.fichas.keys()) lote.delete(N.ref('fichas', id));
        N.escribir(lote.commit());
      }
    });
    raiz.addEventListener('change', async ev => {
      const t = ev.target;
      if (t.name === 'filas' || t.name === 'columnas') redimensionar();
      else if (t.name === 'cuadricula') guardarConfig({cuadricula: t.checked});
      else if (t.name === 'fondo' && t.files[0]) {
        try { N.escribir(N.F.setDoc(N.ref('tablero', 'fondo'), {img: await reducir(t.files[0])})); }
        catch (e) { N.aviso(e.message); }
        t.value = '';
      }
    });
    pintarTablero(); pintarFichas();
  }
  function actualizar() {
    if (!vivo) { if (['tablero', 'fichas', 'personajes'].every(c => N.S.listas.has(c))) pintar(); return; }
    pintarTablero(); pintarFichas();
  }
  return {pintar, actualizar, salir: () => { vivo = false; punteros.clear(); arrastre = null; }};
}

return {vista, libreCercana};
})();
