/* Barcos de las tripulaciones: barco visto de lado y en corte, con cubiertas, huecos y salas.
   Cada barco es un documento de Firestore en «barcos»; las salas van en un mapa para que dos personas
   puedan tocar salas distintas sin pisarse. No tiene nada que ver con web/data: /actualizar-wiki no los toca. */
window.Barcos = (function () {
'use strict';
/* [tipo, nombre, icono, color] */
const CATALOGO = [
  ['camarote', 'Camarote', 'bed', '#7a6a9a'], ['capitan', 'Camarote del capitán', 'captain-hat-profile', '#a8452f'],
  ['bodega', 'Bodega', 'barrel', '#7d5a34'], ['cocina', 'Cocina', 'cooking-pot', '#c2742c'],
  ['comedor', 'Comedor', 'knife-fork', '#9a7b23'], ['armeria', 'Armería', 'crossed-swords', '#5f6b7a'],
  ['enfermeria', 'Enfermería', 'hospital-cross', '#b5334a'], ['canones', 'Cubierta de cañones', 'cannon', '#454b55'],
  ['taller', 'Taller', 'anvil', '#6e5b4b'], ['biblioteca', 'Biblioteca', 'bookshelf', '#3f6b8f'],
  ['calabozo', 'Calabozo', 'cage', '#4a4a52'], ['tesoro', 'Sala del tesoro', 'open-treasure-chest', '#a67c00'],
  ['establo', 'Establo', 'horse-head', '#76702f'], ['polvora', 'Almacén de pólvora', 'powder-bag', '#8f2f2f'],
  ['vigia', 'Puesto de vigía', 'spyglass', '#2f7f86'], ['timon', 'Puesto de mando', 'ship-wheel', '#2f6f4f']
].map(([tipo, nombre, icono, color]) => ({tipo, nombre, icono, color}));
const PROPIA = {tipo: 'propia', nombre: 'Sala personalizada', icono: 'anchor', color: '#2f5d7c'};
const ESTADOS = ['a flote', 'dañado', 'en reparación', 'hundido', 'destruido', 'perdido'];
const FORMAS = [['rect', 'Rectangular'], ['cuadrada', 'Cuadrada'], ['banderin', 'Banderín'], ['golondrina', 'Cola de golondrina'], ['estandarte', 'Estandarte'], ['redonda', 'Redonda']];
const COLORES = {casco: '#6b3f22', velas: '#efe3c2', madera: '#c69a62', detalles: '#d9a441'};
const BANDERA = {icono: 'pirate-skull', color: '#f3e6c8', fondo: '#1b1b22', forma: 'rect'};
const MAX_CUBIERTAS = 8, MAX_HUECOS = 40, MAX_ANCHO = 4;
const ALTO = 104, POPA = 74, PROA = 116, ARBOLADURA = 230;

let N = null;                       // núcleo de editables.js
const esc = s => N.esc(s);
const color = (v, def) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : def;
const coloresDe = b => Object.fromEntries(Object.entries(COLORES).map(([k, d]) => [k, color((b.colores || {})[k], d)]));
const banderaDe = b => {
  const x = b.bandera || {};
  return {icono: x.icono || BANDERA.icono, color: color(x.color, BANDERA.color), fondo: color(x.fondo, BANDERA.fondo), forma: FORMAS.some(f => f[0] === x.forma) ? x.forma : 'rect'};
};
const cubiertasDe = b => Array.isArray(b.cubiertas) && b.cubiertas.length ? b.cubiertas : [{id: 'd1'}];
const barcosDe = crew => [...(N.S.datos.barcos || new Map())].filter(([, b]) => b.crew === crew).sort((a, b) => (a[1].creado || 0) - (b[1].creado || 0));
const claseEstado = e => { const t = N.W().norm(e); return /hundid|destrui/.test(t) ? 'mal' : /dan|repara|perdid/.test(t) ? 'regular' : /flote/.test(t) ? 'bien' : ''; };
const chipEstado = e => e ? '<span class="estado-barco ' + claseEstado(e) + '">' + esc(e) + '</span>' : '';

/* salas de una cubierta, colocadas sin solaparse (dos personas pueden haber movido a la vez) */
function salasDe(b, cubierta) {
  let libre = 0;
  return Object.entries(b.salas || {}).filter(([, s]) => s && s.cubierta === cubierta).sort((a, c) => a[1].x - c[1].x || a[0].localeCompare(c[0]))
    .map(([id, s]) => {
      const w = Math.min(MAX_ANCHO, Math.max(1, s.w | 0)), x = Math.max(libre, s.x | 0);
      libre = x + w;
      return [id, Object.assign({}, s, {x, w})];
    });
}
/* el barco es tan largo como pidan sus salas; quien edita ve además un hueco libre al final */
function largoDe(b, editor) {
  let fin = 0;
  for (const c of cubiertasDe(b)) for (const [, s] of salasDe(b, c.id)) fin = Math.max(fin, s.x + s.w);
  return Math.min(MAX_HUECOS, Math.max(4, fin + (editor ? 1 : 0)));
}
/* al dejar una sala en un sitio, las que estorban se corren hacia la proa */
function acomodar(b, cubierta, id, x, w) {
  const cambios = {[id]: x};
  let libre = x + w;
  for (const [k, s] of salasDe(b, cubierta)) {
    if (k === id || s.x + s.w <= x) continue;
    const nx = Math.max(s.x, libre);
    if (nx !== s.x) cambios[k] = nx;
    libre = nx + s.w;
  }
  return cambios;
}
function huecoLibre(b, cubierta, w) {
  let x = 0;
  for (const [, s] of salasDe(b, cubierta)) { if (s.x - x >= w) break; x = s.x + s.w; }
  return x;
}

/* ---------- dibujo ---------- */
function bandera(b, clase) {
  const f = banderaDe(b);
  const simbolo = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(f.icono) ? '<img src="' + f.icono + '" alt="">'
    : /^[a-z0-9-]+$/.test(f.icono) ? '<i style="-webkit-mask-image:url(icons/' + f.icono + '.svg);mask-image:url(icons/' + f.icono + '.svg);background:' + f.color + '"></i>' : '';
  return '<span class="bandera f-' + f.forma + ' ' + (clase || '') + '" style="background:' + f.fondo + '" role="img" aria-label="Bandera">' + simbolo + '</span>';
}
/* silueta del barco; devuelve el SVG, su tamaño y dónde va la bandera */
function dibujo(b, huecos, ancho, mini) {
  const c = coloresDe(b), cub = cubiertasDe(b), x0 = POPA, x1 = POPA + huecos * ancho, y0 = ARBOLADURA, yb = y0 + cub.length * ALTO;
  const W = x1 + PROA, H = yb + 70;
  const n = Math.min(8, Math.max(1, Math.round(huecos / 3))), tramo = (x1 - x0) / n, vela = Math.min(tramo * 0.82, 190);
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + tramo * (i + 0.5));
    s += '<rect x="' + (x - 5) + '" y="8" width="10" height="' + (y0 - 16) + '" rx="3" fill="' + c.madera + '" stroke="#0005"/>';
    for (const [y, h, k] of [[88, 52, 0.72], [150, 56, 1]]) {
      const a = vela * k / 2;
      s += '<path d="M' + (x - a) + ' ' + y + ' Q' + x + ' ' + (y + 12) + ' ' + (x + a) + ' ' + y + ' L' + (x + a - 8) + ' ' + (y + h) + ' Q' + x + ' ' + (y + h + 20) + ' ' + (x - a + 8) + ' ' + (y + h) + ' Z" fill="' + c.velas + '" stroke="#0004" stroke-width="2"/>' +
        '<path d="M' + (x - a - 6) + ' ' + y + ' H' + (x + a + 6) + '" stroke="' + c.madera + '" stroke-width="7" stroke-linecap="round"/>';
    }
  }
  const casco = 'M6 ' + (y0 - 44) + ' H' + x0 + ' V' + (y0 - 12) + ' H' + x1 + ' L' + (x1 + PROA - 8) + ' ' + (y0 - 46) +
    ' Q' + (x1 + PROA * 0.72) + ' ' + yb + ' ' + (x1 - 6) + ' ' + (yb + 40) + ' H' + (x0 + 16) + ' Q12 ' + (yb + 18) + ' 6 ' + (y0 - 44) + ' Z';
  s += '<path d="M' + (x1 + PROA - 30) + ' ' + (y0 - 36) + ' L' + (W - 2) + ' ' + (y0 - 84) + '" stroke="' + c.madera + '" stroke-width="8" stroke-linecap="round"/>' +
    '<path d="' + casco + '" fill="' + c.casco + '" stroke="#0007" stroke-width="3"/>';
  for (let y = y0 + 14; y < yb + 30; y += 26) s += '<path d="M' + (x1 + 6) + ' ' + y + ' q' + (PROA * 0.3) + ' 0 ' + (PROA * (y < y0 + (yb - y0) / 2 ? 0.55 : 0.28)) + ' -6 M14 ' + y + ' H' + (x0 - 6) + '" stroke="#0004" stroke-width="2" fill="none"/>';
  /* interior en corte: la madera de las cubiertas */
  s += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (yb - y0) + '" fill="' + c.madera + '"/>' +
    '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (yb - y0) + '" fill="#0005"/>';
  for (let i = 0; i <= cub.length; i++) s += '<rect x="' + (x0 - 4) + '" y="' + (y0 + i * ALTO - 5) + '" width="' + (x1 - x0 + 8) + '" height="10" fill="' + c.madera + '" stroke="#0006"/>';
  if (mini) cub.forEach((cu, i) => {
    for (const [, sala] of salasDe(b, cu.id)) s += '<rect x="' + (x0 + sala.x * ancho + 4) + '" y="' + (y0 + i * ALTO + 9) + '" width="' + (sala.w * ancho - 8) + '" height="' + (ALTO - 18) + '" rx="8" fill="' + color(sala.color, PROPIA.color) + '"/>';
  });
  /* detalles: borda, ventanas del castillo de popa y ancla */
  s += '<path d="M6 ' + (y0 - 44) + ' H' + x0 + ' V' + (y0 - 12) + ' H' + x1 + ' L' + (x1 + PROA - 8) + ' ' + (y0 - 46) + '" fill="none" stroke="' + c.detalles + '" stroke-width="8" stroke-linejoin="round"/>' +
    '<g fill="#ffe9a8" stroke="' + c.detalles + '" stroke-width="4"><rect x="16" y="' + (y0 - 28) + '" width="18" height="18" rx="4"/><rect x="44" y="' + (y0 - 28) + '" width="18" height="18" rx="4"/></g>' +
    '<circle cx="' + (x1 + 30) + '" cy="' + (y0 + 22) + '" r="11" fill="#0008" stroke="' + c.detalles + '" stroke-width="5"/>' +
    '<path d="M' + (x0 + 20) + ' ' + (yb + 22) + ' H' + (x1 - 10) + '" stroke="' + c.detalles + '" stroke-width="5" stroke-linecap="round"/>';
  /* agua */
  let ola = 'M0 ' + (yb + 48);
  for (let x = 0; x < W; x += 80) ola += ' q20 -12 40 0 t40 0';
  s += '<path d="' + ola + ' V' + H + ' H0 Z" fill="#2b6f95" opacity=".78"/>';
  const bx = x0 + tramo * 0.5 + 5;
  return {svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' + s + '</svg>', W, H,
    bandera: {x: bx, y: 10}};
}
function miniatura(b) {
  const d = dibujo(b, largoDe(b, false), 92, true), pc = (v, t) => (v / t * 100).toFixed(2) + '%';
  return '<span class="barco-mini" style="aspect-ratio:' + d.W + '/' + d.H + '">' + d.svg +
    '<span class="en-mastil" style="left:' + pc(d.bandera.x, d.W) + ';top:' + pc(d.bandera.y, d.H) + ';width:' + pc(108, d.W) + '">' + bandera(b) + '</span></span>';
}

/* ---------- datos ---------- */
const cambiar = (id, ...campos) => N.escribir(N.F.updateDoc(N.ref('barcos', id), ...campos));
const ruta = (...p) => new N.F.FieldPath(...p);
const opcionesEstado = () => '<datalist id="estados-barco">' + ESTADOS.map(e => '<option value="' + e + '">').join('') + '</datalist>';

function dialogoBarco(crew, id) {
  const b = id ? N.S.datos.barcos.get(id) : {nombre: '', estado: 'a flote', descripcion: '', notas: ''};
  if (!b) return;
  N.dialogo('<h2>' + (id ? 'Datos del barco' : 'Nuevo barco') + '</h2><label>Nombre<input name="nombre" required maxlength="80" value="' + esc(b.nombre) + '"></label>' +
    '<label>Estado<input name="estado" list="estados-barco" maxlength="40" autocomplete="off" value="' + esc(b.estado) + '"></label>' + opcionesEstado() +
    '<label>Descripción<textarea name="descripcion" rows="3" maxlength="3000">' + esc(b.descripcion) + '</textarea></label>' +
    '<label>Notas<textarea name="notas" rows="5" maxlength="8000">' + esc(b.notas) + '</textarea></label>' +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
      const d = {nombre: f.nombre.value.trim(), estado: f.estado.value.trim(), descripcion: f.descripcion.value.trim(), notas: f.notas.value.trim()};
      if (!d.nombre) return false;
      if (id) return cambiar(id, d);
      const nuevo = N.nuevoId();
      N.escribir(N.F.setDoc(N.ref('barcos', nuevo), Object.assign(d, {crew, creado: Date.now(), cubiertas: [{id: 'd1'}, {id: 'd2'}], salas: {}, colores: COLORES, bandera: BANDERA})));
      location.hash = '#/tripulaciones/' + crew + '/barco/' + nuevo;
    });
}

/* apartado «Barcos» de la página de cada tripulación; devuelve la función que lo refresca */
function seccion(caja, nucleo, crew) {
  N = nucleo;
  caja.addEventListener('click', ev => { if (ev.target.closest('.nuevo-barco') && N.S.editor) dialogoBarco(crew); });
  function pintar() {
    if (!N.S.listas.has('barcos')) { caja.innerHTML = '<h2>⛵ Barcos</h2><p class="apagado">Cargando…</p>'; return; }
    const l = barcosDe(crew);
    caja.innerHTML = '<div class="cab-barcos"><h2>⛵ Barcos</h2><span class="tiene-barco ' + (l.length ? 'si' : 'no') + '">' +
      (l.length ? '✔ Tiene ' + l.length + (l.length > 1 ? ' barcos' : ' barco') : '✖ Sin barco') + '</span>' +
      (l.length && N.S.editor ? '<button type="button" class="btn sec nuevo-barco">＋ Añadir barco</button>' : '') +
      '<a class="btn" href="astillero/#' + crew + '">🛠 Astillero 3D</a></div>' +
      (l.length ? '<div class="lista-barcos">' + l.map(([id, b]) => '<a class="tarjeta-barco" href="#/tripulaciones/' + crew + '/barco/' + esc(id) + '">' + miniatura(b) +
        '<span class="tb-pie">' + bandera(b, 'chica') + '<b>' + esc(b.nombre) + '</b>' + chipEstado(b.estado) + '</span></a>').join('') + '</div>'
        : '<p>Esta tripulación no tiene barco</p>' + (N.S.editor ? '<p><button type="button" class="btn nuevo-barco">Añadir barco</button></p>' : ''));
  }
  pintar();
  return pintar;
}

/* ---------- editor del barco ---------- */
function vista($app, nucleo, crew, id) {
  N = nucleo;
  const nombreCrew = N.TRIPULACIONES.find(x => x[0] === crew)[1];
  const volver = '#/tripulaciones/' + crew;
  let arrastre = null, ancho = 94, estaba = false;
  const cargado = () => ['barcos', 'personajes', 'objetos'].every(c => N.S.listas.has(c));
  const barco = () => { const b = N.S.datos.barcos.get(id); return b && b.crew === crew ? b : null; };
  const personas = s => N.miembros(crew).filter(([pid]) => (s.pjs || {})[pid]);
  const tropasCrew = () => [...N.S.datos.objetos].filter(([, o]) => o.inv === crew && o.apartado === 'tropas').sort((a, b) => String(a[1].nombre).localeCompare(b[1].nombre, 'es'));
  const tropas = s => tropasCrew().filter(([oid]) => oid in (s.tropas || {}));
  const cuantas = (s, oid, o) => s.tropas[oid] > 0 ? s.tropas[oid] : o.infinito ? '∞' : o.cantidad == null ? 1 : o.cantidad;

  function pintar() {
    estaba = cargado();
    const b = estaba && barco();
    $app.innerHTML = '<h1 class="titulo-pag">' + (b ? esc(b.nombre) : 'Barco') + '</h1><div class="raiz">' + N.barraSesion() +
      '<p><a class="volver" href="' + volver + '">← ' + esc(nombreCrew) + '</a></p>' +
      (!estaba ? '<p class="vacio">Cargando…</p>' : !b ? '<p class="vacio">Ese barco ya no está.</p>'
        : '<div class="perg datos-barco"></div><div class="perg caja-barco"><div class="escenario"></div><div class="mandos"></div></div>' +
          '<div class="dos-mitades"><div class="perg notas-barco"></div>' + (N.S.editor ? '<div class="perg aspecto"></div>' : '') + '</div>') + '</div>';
    const raiz = $app.querySelector('.raiz');
    N.accionesSesion(raiz);
    if (!b) return;
    raiz.addEventListener('click', alPulsar);
    raiz.addEventListener('change', alCambiar);
    const esc_ = raiz.querySelector('.escenario');
    esc_.addEventListener('pointerdown', alBajar);
    esc_.addEventListener('touchmove', ev => { if (arrastre && arrastre.activo) ev.preventDefault(); }, {passive: false});
    esc_.addEventListener('contextmenu', ev => { if (ev.target.closest('.sala')) ev.preventDefault(); });
    repintar();
  }
  function repintar() {
    const b = barco();
    if (!b || !$app.querySelector('.escenario')) return;
    $app.querySelector('.titulo-pag').textContent = b.nombre;
    datos(b); barcoGrande(b); notas(b); aspecto(b);
  }
  function datos(b) {
    $app.querySelector('.datos-barco').innerHTML = '<div class="pj-cab">' + bandera(b) + '<div><h2>' + esc(b.nombre) + ' ' + chipEstado(b.estado) + '</h2>' +
      '<p class="desc">' + esc(b.descripcion || 'Sin descripción.') + '</p>' +
      (N.S.editor ? '<div class="pj-ctl"><button type="button" data-datos>✎ Editar</button><button type="button" data-borrar-barco>✕ Eliminar barco</button></div>' : '') + '</div></div>';
  }
  function notas(b) {
    $app.querySelector('.notas-barco').innerHTML = '<h2>Notas</h2><p class="desc">' + esc(b.notas || 'Sin notas.') + '</p>' +
      (N.S.editor ? '<button type="button" class="btn sec" data-datos>✎ Editar notas</button>' : '');
  }
  function sala(b, sid, s, fila) {
    const p = personas(s), t = tropas(s);
    return '<button type="button" class="sala" data-sala="' + esc(sid) + '" style="left:' + (s.x * ancho) + 'px;top:' + (fila * ALTO) + 'px;width:' + (s.w * ancho) + 'px;--s:' + color(s.color, PROPIA.color) + '" title="' + esc(s.nombre) + '">' +
      window.Iconos.casilla(s.icono, null, 'ico-sala') + '<span class="nom">' + esc(s.nombre) + '</span><span class="dentro">' +
      p.slice(0, s.w * 3).map(([, x]) => N.retratoDe(x, 'mini')).join('') + (p.length > s.w * 3 ? '<em>+' + (p.length - s.w * 3) + '</em>' : '') +
      t.slice(0, s.w).map(([oid, o]) => '<span class="tropa">' + window.Iconos.casilla(o.icono, 'tropas') + esc(cuantas(s, oid, o)) + '</span>').join('') + (t.length > s.w ? '<em>+' + (t.length - s.w) + ' tropas</em>' : '') +
      '</span></button>';
  }
  function barcoGrande(b) {
    const caja = $app.querySelector('.escenario'), y = caja.scrollLeft;
    ancho = window.innerWidth < 640 ? 82 : 96;
    const cub = cubiertasDe(b), L = largoDe(b, N.S.editor), d = dibujo(b, L, ancho, false);
    let h = '';
    cub.forEach((c, i) => {
      const salas = salasDe(b, c.id), ocupado = new Set();
      salas.forEach(([, s]) => { for (let x = s.x; x < s.x + s.w; x++) ocupado.add(x); });
      for (let x = 0; x < L; x++) if (!ocupado.has(x)) h += (N.S.editor
        ? '<button type="button" class="hueco-sala" data-hueco="' + esc(c.id) + '|' + x + '" style="left:' + (x * ancho) + 'px;top:' + (i * ALTO) + 'px;width:' + ancho + 'px" aria-label="Añadir sala en la cubierta ' + (i + 1) + ', hueco ' + (x + 1) + '">＋</button>' : '');
      h += salas.map(([sid, s]) => sala(b, sid, s, i)).join('');
    });
    const quitar = N.S.editor && cub.length > 1 ? cub.map((c, i) => '<button type="button" class="quitar-cubierta" data-quitar="' + esc(c.id) + '" style="top:' + (ARBOLADURA + i * ALTO + ALTO / 2 - 17) + 'px" title="Quitar la cubierta ' + (i + 1) + '" aria-label="Quitar la cubierta ' + (i + 1) + '">✕</button>').join('') : '';
    caja.innerHTML = '<div class="barco" style="width:' + d.W + 'px;height:' + d.H + 'px">' + d.svg +
      '<span class="en-mastil" style="left:' + d.bandera.x + 'px;top:' + d.bandera.y + 'px;width:108px">' + bandera(b) + '</span>' +
      '<div class="rejilla-barco" style="left:' + POPA + 'px;top:' + ARBOLADURA + 'px;width:' + (L * ancho) + 'px;height:' + (cub.length * ALTO) + 'px">' + h + '<div class="destino" hidden></div></div>' + quitar + '</div>';
    caja.scrollLeft = y;
    $app.querySelector('.mandos').innerHTML = N.S.editor
      ? '<button type="button" class="btn" data-nueva-sala>＋ Sala</button><button type="button" class="btn sec" data-nueva-cubierta' + (cub.length >= MAX_CUBIERTAS ? ' disabled' : '') + '>＋ Cubierta</button>' +
        '<span class="apagado">Arrastra una sala para moverla (en el móvil, mantenla pulsada). Tócala para editarla.</span>'
      : '<span class="apagado">Toca una sala para ver quién hay.</span>';
  }
  function aspecto(b) {
    const caja = $app.querySelector('.aspecto');
    if (!caja || (caja.contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON')) return;
    const c = coloresDe(b), f = banderaDe(b);
    const campo = (ruta_, texto, valor) => '<label>' + texto + '<input type="color" data-color="' + ruta_ + '" value="' + valor + '"></label>';
    caja.innerHTML = '<h2>Aspecto</h2><div class="rejilla-aspecto">' + campo('colores.casco', 'Casco', c.casco) + campo('colores.velas', 'Velas', c.velas) +
      campo('colores.madera', 'Madera', c.madera) + campo('colores.detalles', 'Detalles', c.detalles) + '</div><h3>Bandera</h3><div class="pj-cab">' + bandera(b) +
      '<button type="button" class="btn sec" data-simbolo>Elegir símbolo o subir imagen</button></div><div class="rejilla-aspecto">' +
      campo('bandera.color', 'Color del símbolo', f.color) + campo('bandera.fondo', 'Color de fondo', f.fondo) +
      '<label>Forma<select data-forma>' + FORMAS.map(([k, n]) => '<option value="' + k + '"' + (k === f.forma ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div>' +
      '<p class="apagado">Si subes una imagen propia, se ve con sus colores.</p>';
  }

  /* elegir qué sala añadir */
  function catalogo(cubierta, x) {
    const b = barco(); if (!b || !N.S.editor) return;
    const todas = CATALOGO.concat(PROPIA), cub = cubiertasDe(b);
    const d = N.dialogo('<h2>Añadir sala</h2>' + (cubierta ? '' : '<label>Cubierta<select name="cubierta">' + cub.map((c, i) => '<option value="' + esc(c.id) + '">Cubierta ' + (i + 1) + '</option>').join('') + '</select></label>') +
      '<div class="catalogo">' + todas.map((t, i) => '<button type="button" data-t="' + i + '" style="--s:' + t.color + '">' + window.Iconos.casilla(t.icono, null, 'ico-sala') + '<span>' + esc(t.tipo === 'propia' ? '＋ Personalizada' : t.nombre) + '</span></button>').join('') + '</div>' +
      '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button></div>');
    d.querySelectorAll('[data-t]').forEach(boton => { boton.onclick = () => {
      const t = todas[Number(boton.dataset.t)], ahora = barco();
      const c = cubierta || d.querySelector('select').value;
      d.close();
      if (!ahora) return;
      const sid = 's' + N.nuevoId(), px = x == null ? huecoLibre(ahora, c, 1) : x;
      if (px >= MAX_HUECOS) return N.aviso('Esa cubierta está llena.');
      const nueva = {tipo: t.tipo, nombre: t.nombre, icono: t.icono, color: t.color, descripcion: '', cubierta: c, x: px, w: 1, pjs: {}, tropas: {}};
      cambiar(id, ruta('salas', sid), nueva);
      if (t.tipo === 'propia') editarSala(sid, nueva);     // la escritura tarda un instante en verse
    }; });
  }
  function moverSala(sid, cubierta, x, w) {
    const b = barco(); if (!b || !(b.salas || {})[sid]) return;
    const cambios = acomodar(b, cubierta, sid, x, w), campos = [ruta('salas', sid, 'cubierta'), cubierta, ruta('salas', sid, 'w'), w];
    for (const [k, v] of Object.entries(cambios)) campos.push(ruta('salas', k, 'x'), v);
    cambiar(id, ...campos);
  }
  function editarSala(sid, recien) {
    const b = barco(), s = b && (recien || (b.salas || {})[sid]);
    if (!s) return;
    const cub = cubiertasDe(b), fila = cub.findIndex(c => c.id === s.cubierta);
    const colocada = salasDe(b, s.cubierta).find(([k]) => k === sid), pos = colocada ? colocada[1] : s;
    if (!N.S.editor) {
      const p = personas(s), t = tropas(s);
      N.dialogo('<div class="ver-obj">' + window.Iconos.casilla(s.icono, null, 'ico-grande') + '<h2>' + esc(s.nombre) + '</h2><p class="desc">' + esc(s.descripcion || 'Sin descripción.') + '</p></div>' +
        '<h3>Personajes</h3>' + (p.length ? '<div class="miembros">' + p.map(([, x]) => '<span class="mbr">' + N.retratoDe(x, 'md') + esc(N.nombreDe(x)) + '</span>').join('') + '</div>' : '<p class="apagado">Nadie.</p>') +
        '<h3>Tropas</h3>' + (t.length ? '<ul>' + t.map(([oid, o]) => '<li>' + esc(o.nombre) + ' × ' + esc(cuantas(s, oid, o)) + '</li>').join('') + '</ul>' : '<p class="apagado">Ninguna.</p>') +
        '<div class="pie-form"><button data-cerrar class="btn">Cerrar</button></div>');
      return;
    }
    let icono = s.icono;
    const gente = N.miembros(crew), ejercito = tropasCrew();
    const d = N.dialogo('<h2>Editar sala</h2><div class="fila-icono"><button type="button" class="elegir-icono" title="Cambiar icono"></button><span>Toca el icono para cambiarlo</span></div>' +
      '<label>Nombre<input name="nombre" required maxlength="60" value="' + esc(s.nombre) + '"></label>' +
      '<div class="dos"><label>Color<input name="color" type="color" value="' + color(s.color, PROPIA.color) + '"></label>' +
      '<label>Tamaño<select name="w">' + [1, 2, 3, 4].map(n => '<option value="' + n + '"' + (n === pos.w ? ' selected' : '') + '>' + n + (n > 1 ? ' huecos' : ' hueco') + '</option>').join('') + '</select></label></div>' +
      '<div class="dos"><label>Cubierta<select name="cubierta">' + cub.map((c, i) => '<option value="' + esc(c.id) + '"' + (i === fila ? ' selected' : '') + '>Cubierta ' + (i + 1) + '</option>').join('') + '</select></label>' +
      '<label>Hueco (desde popa)<input name="x" type="number" min="1" max="' + MAX_HUECOS + '" step="1" value="' + (pos.x + 1) + '"></label></div>' +
      '<label>Descripción<textarea name="descripcion" rows="3" maxlength="2000">' + esc(s.descripcion) + '</textarea></label>' +
      '<fieldset><legend>Personajes</legend>' + (gente.map(([pid, p]) => '<label class="asignar"><input type="checkbox" data-pj="' + esc(pid) + '"' + ((s.pjs || {})[pid] ? ' checked' : '') + '> ' + N.retratoDe(p, 'sm') + '<span>' + esc(N.nombreDe(p)) + '</span></label>').join('') || '<p class="apagado">La tripulación no tiene personajes.</p>') + '</fieldset>' +
      '<fieldset><legend>Tropas</legend>' + (ejercito.map(([oid, o]) => '<div class="asignar-tropa"><label class="asignar"><input type="checkbox" data-tropa="' + esc(oid) + '"' + (oid in (s.tropas || {}) ? ' checked' : '') + '> ' + window.Iconos.casilla(o.icono, 'tropas', 'sm') +
        '<span>' + esc(o.nombre) + ' <small>(' + esc(o.infinito ? '∞' : o.cantidad == null ? 1 : o.cantidad) + (o.pj && N.S.datos.personajes.has(o.pj) ? ', de ' + esc(N.nombreDe(N.S.datos.personajes.get(o.pj))) : '') + ')</small></span></label>' +
        '<input type="number" min="1" step="1" data-n="' + esc(oid) + '" placeholder="todas" aria-label="Cuántas de ' + esc(o.nombre) + '" value="' + ((s.tropas || {})[oid] > 0 ? esc(s.tropas[oid]) : '') + '"></div>').join('') ||
        '<p class="apagado">No hay tropas en los inventarios de esta tripulación.</p>') + '</fieldset>' +
      '<div class="pie-form"><button type="button" class="btn peligro" data-quitar-sala>Quitar sala</button><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>',
      f => {
        const ahora = barco(), nombre = f.nombre.value.trim();
        if (!nombre) return false;
        if (!ahora || !(ahora.salas || {})[sid]) return N.aviso('Esa sala ya no está.');
        const w = Number(f.w.value), x = Math.min(MAX_HUECOS - w, Math.max(0, (parseInt(f.x.value, 10) || 1) - 1));
        const pjs = {}, tr = {};
        f.querySelectorAll('[data-pj]:checked').forEach(i => { pjs[i.dataset.pj] = true; });
        f.querySelectorAll('[data-tropa]:checked').forEach(i => {
          const n = parseInt(f.querySelector('[data-n="' + CSS.escape(i.dataset.tropa) + '"]').value, 10);
          tr[i.dataset.tropa] = n > 0 ? n : 0;
        });
        const campos = [ruta('salas', sid, 'nombre'), nombre, ruta('salas', sid, 'icono'), icono, ruta('salas', sid, 'color'), f.color.value,
          ruta('salas', sid, 'descripcion'), f.descripcion.value.trim(), ruta('salas', sid, 'pjs'), pjs, ruta('salas', sid, 'tropas'), tr];
        const cubierta = f.cubierta.value;
        cambiar(id, ...campos);
        if (cubierta !== s.cubierta || w !== pos.w || x !== pos.x) moverSala(sid, cubierta, x, w);
      });
    const f = d.querySelector('form'), boton = d.querySelector('.elegir-icono');
    const verIcono = () => { boton.innerHTML = window.Iconos.casilla(icono, null, 'ico-sala'); boton.style.setProperty('--s', f.color.value); };
    verIcono();
    f.color.oninput = verIcono;
    boton.onclick = async () => {
      try { const v = await window.Iconos.elegir({actual: icono}); if (v) { icono = v; verIcono(); } } catch (e) { N.aviso(e.message); }
    };
    d.querySelector('[data-quitar-sala]').onclick = () => {
      if (confirm('¿Quitar la sala «' + s.nombre + '»? Los personajes y las tropas no se borran.')) { cambiar(id, ruta('salas', sid), N.F.deleteField()); d.close(); }
    };
  }

  function alPulsar(ev) {
    const t = x => ev.target.closest(x), b = barco();
    if (!b) return;
    const s = t('[data-sala]');
    if (s) { if (!s.dataset.arrastrada) editarSala(s.dataset.sala); return; }
    if (!N.S.editor) return;
    const hueco = t('[data-hueco]'), quitar = t('[data-quitar]');
    if (hueco) { const [c, x] = hueco.dataset.hueco.split('|'); catalogo(c, Number(x)); }
    else if (t('[data-nueva-sala]')) catalogo();
    else if (t('[data-nueva-cubierta]')) {
      if (cubiertasDe(b).length < MAX_CUBIERTAS) cambiar(id, {cubiertas: cubiertasDe(b).concat({id: 'd' + N.nuevoId()})});
    } else if (quitar) {
      const cub = cubiertasDe(b), i = cub.findIndex(c => c.id === quitar.dataset.quitar), salas = salasDe(b, quitar.dataset.quitar);
      if (i < 0 || cub.length < 2 || !confirm('¿Quitar la cubierta ' + (i + 1) + (salas.length ? ' y sus ' + salas.length + ' sala(s)' : '') + '?')) return;
      const campos = [ruta('cubiertas'), cub.filter((c, j) => j !== i)];
      for (const [sid] of salas) campos.push(ruta('salas', sid), N.F.deleteField());
      cambiar(id, ...campos);
    } else if (t('[data-datos]')) dialogoBarco(crew, id);
    else if (t('[data-borrar-barco]')) {
      if (confirm('¿Eliminar el barco «' + b.nombre + '» con todas sus salas? No se puede deshacer.')) { N.escribir(N.F.deleteDoc(N.ref('barcos', id))); location.hash = volver; }
    } else if (t('[data-simbolo]')) {
      window.Iconos.elegir({actual: banderaDe(b).icono}).then(v => { if (v) cambiar(id, ruta('bandera', 'icono'), v); }, e => N.aviso(e.message));
    }
  }
  function alCambiar(ev) {
    if (!N.S.editor || !barco()) return;
    const c = ev.target.dataset.color;
    if (c) { cambiar(id, ruta(...c.split('.')), ev.target.value); ev.target.blur(); }
    else if (ev.target.matches('[data-forma]')) { cambiar(id, ruta('bandera', 'forma'), ev.target.value); ev.target.blur(); }
  }

  /* ---------- arrastrar salas: ratón al mover, dedo tras mantener pulsado (así se puede deslizar el barco) ---------- */
  function alBajar(ev) {
    const el = ev.target.closest('.sala');
    if (!el || !N.S.editor || arrastre || ev.button > 0) return;
    delete el.dataset.arrastrada;
    const r = el.getBoundingClientRect();
    arrastre = {el, sid: el.dataset.sala, x: ev.clientX, y: ev.clientY, dx: ev.clientX - r.left, puntero: ev.pointerId, dedo: ev.pointerType !== 'mouse', activo: false, destino: null};
    if (arrastre.dedo) arrastre.espera = setTimeout(activar, 300);
    window.addEventListener('pointermove', alMover);
    window.addEventListener('pointerup', alSoltar);
    window.addEventListener('pointercancel', alSoltar);
  }
  function activar() {
    const a = arrastre; if (!a) return;
    a.activo = true; a.el.dataset.arrastrada = '1';
    a.fantasma = a.el.cloneNode(true);
    a.fantasma.classList.add('fantasma');
    a.fantasma.style.height = a.el.offsetHeight + 'px';
    document.body.appendChild(a.fantasma);
    a.el.classList.add('levantada');
    if (a.dedo && navigator.vibrate) navigator.vibrate(30);
    situar(a.x, a.y);
  }
  function situar(cx, cy) {
    const a = arrastre, b = barco(), caja = $app.querySelector('.escenario'), rej = caja && caja.querySelector('.rejilla-barco');
    if (!b || !rej) return;
    a.fantasma.style.left = (cx - a.dx) + 'px';
    a.fantasma.style.top = (cy - ALTO / 2) + 'px';
    const borde = caja.getBoundingClientRect();
    if (cx > borde.right - 36) caja.scrollLeft += 14; else if (cx < borde.left + 36) caja.scrollLeft -= 14;
    const r = rej.getBoundingClientRect(), cub = cubiertasDe(b), s = (b.salas || {})[a.sid];
    const marca = rej.querySelector('.destino');
    if (!s || cx < r.left - ancho || cx > r.right + ancho || cy < r.top - ALTO / 2 || cy > r.bottom + ALTO / 2) { a.destino = null; marca.hidden = true; return; }
    const w = Math.min(MAX_ANCHO, Math.max(1, s.w | 0));
    const fila = Math.max(0, Math.min(cub.length - 1, Math.floor((cy - r.top) / ALTO)));
    const x = Math.max(0, Math.min(MAX_HUECOS - w, Math.round((cx - a.dx - r.left) / ancho)));
    a.destino = {cubierta: cub[fila].id, x, w};
    marca.hidden = false;
    Object.assign(marca.style, {left: x * ancho + 'px', top: fila * ALTO + 'px', width: w * ancho + 'px'});
  }
  function alMover(ev) {
    const a = arrastre; if (!a || ev.pointerId !== a.puntero) return;
    if (!a.activo) {
      const lejos = Math.hypot(ev.clientX - a.x, ev.clientY - a.y);
      if (a.dedo) { if (lejos > 10) terminar(); return; }       // es un deslizamiento, no un arrastre
      if (lejos < 6) return;
      activar();
    }
    ev.preventDefault();
    situar(ev.clientX, ev.clientY);
  }
  function alSoltar(ev) {
    const a = arrastre; if (!a || ev.pointerId !== a.puntero) return;
    const destino = a.activo && ev.type === 'pointerup' && a.destino, sid = a.sid, movida = a.activo;
    terminar();
    if (destino) {
      const b = barco(), antes = b && salasDe(b, destino.cubierta).find(([k]) => k === sid);
      if (!antes || antes[1].x !== destino.x) moverSala(sid, destino.cubierta, destino.x, destino.w);
    }
    if (movida) repintar();
  }
  function terminar() {
    const a = arrastre; if (!a) return;
    arrastre = null;
    clearTimeout(a.espera);
    if (a.fantasma) a.fantasma.remove();
    a.el.classList.remove('levantada');
    const marca = $app.querySelector('.destino'); if (marca) marca.hidden = true;
    window.removeEventListener('pointermove', alMover);
    window.removeEventListener('pointerup', alSoltar);
    window.removeEventListener('pointercancel', alSoltar);
  }

  function actualizar() {
    if (arrastre && arrastre.activo) return;
    if (cargado() !== estaba || (estaba && !!barco() !== !!$app.querySelector('.escenario'))) return pintar();
    repintar();
  }
  return {pintar, actualizar, salir: terminar};
}

return {seccion, vista, CATALOGO};
})();
