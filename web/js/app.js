/* Crónicas de la partida — la web solo lee los JSON de data/. Nada se inventa aquí. */
(function () {
'use strict';
const $app = document.getElementById('app');
const D = {};          // datos cargados
let FUSE = null, LINKRE = null, LINKMAP = null;
let CRUDO = null;      // lo generado, sin las correcciones hechas desde la web
const lap = m => Correcciones.lapiz(m);

/* ---------- utilidades ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TIPOS = {pais:'País', personaje:'Personaje', dios:'Dios', grupo:'Grupo', lugar:'Lugar', objeto:'Objeto', suceso:'Suceso', arma:'Arma legendaria'};
const PLURAL = {pais:'Países', personaje:'Personajes', dios:'Dioses', grupo:'Grupos', lugar:'Lugares', objeto:'Objetos', suceso:'Sucesos', arma:'Armas legendarias'};
const ICONO = {pais:'🌍', personaje:'🧑', dios:'✨', grupo:'🏴‍☠️', lugar:'🏝️', objeto:'🗡️', suceso:'📜', arma:'⚔️'};

/* nombre para mostrar: los muertos llevan «(muerto)» en toda la web */
const nom = e => e.nombre + (e.estado ? ' (' + e.estado + ')' : '');

async function cargar(nombre) {
  const r = await fetch('data/' + nombre + '?v=' + (D.meta ? D.meta.actualizado : ''), {cache: 'no-cache'});
  if (!r.ok) throw new Error(nombre + ': ' + r.status);
  return r.json();
}

/* texto con enlaces a fichas: busca nombres de entidades en el texto (sin tildes ni mayúsculas) */
function prepararEnlaces() {
  const m = new Map(), dup = new Set();
  const MAL = new Set(['padre','madre','rey','reina','dios','diosa','ana','sol','luz','tala']);
  for (const e of Object.values(D.ent)) {
    if (e.tipo === 'grupo' && e.origen === 'apuntes' && e.ruta && e.ruta[0] === 'Otros' && e.nombre.length < 5) continue;
    for (const n of [e.nombre.replace(/\s*\(\?\)\s*$/, ''), ...(e.alias || []), ...(e.otros || [])]) {
      const k = norm(n);
      if (k.length < 3 || MAL.has(k)) continue;
      if (m.has(k) && m.get(k) !== e.id) dup.add(k); else m.set(k, e.id);
    }
  }
  dup.forEach(k => m.delete(k));
  LINKMAP = m;
  const claves = [...m.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  LINKRE = new RegExp('(?<= )(' + claves.join('|') + ')(?= )', 'g');
}
function normMapa(t) {
  let out = '', idx = [], prev = true;
  for (let i = 0; i < t.length; i++) {
    const d = t[i].normalize('NFD');
    for (const c0 of d) {
      if (/[\u0300-\u036f]/.test(c0)) continue;
      let c = c0.toLowerCase();
      if (!/[a-z0-9]/.test(c)) c = ' ';
      if (c === ' ') { if (prev) continue; prev = true; } else prev = false;
      out += c; idx.push(i);
    }
  }
  return [out, idx];
}
function enlazar(texto, propioId) {
  texto = String(texto == null ? '' : texto);
  if (!LINKRE || !texto) return esc(texto);
  const [n, idx] = normMapa(texto);
  const padded = ' ' + n + ' ';
  const trozos = []; let ultimo = 0;
  LINKRE.lastIndex = 0;
  let m;
  while ((m = LINKRE.exec(padded))) {
    const id = LINKMAP.get(m[1]);
    const ini = idx[m.index - 1], fin = idx[m.index - 1 + m[1].length - 1] + 1;
    if (id === propioId || ini === undefined || ini < ultimo) continue;
    trozos.push(esc(texto.slice(ultimo, ini)));
    trozos.push('<a href="#/ficha/' + id + '">' + esc(texto.slice(ini, fin)) + '</a>');
    ultimo = fin;
  }
  trozos.push(esc(texto.slice(ultimo)));
  return trozos.join('');
}
function avatar(e, clase) {
  if (e && e.tipo === 'arma') return Iconos.casilla(e.icono, null, 'avatar-ico ' + (clase || ''));
  if (e && e.retrato) return '<img class="avatar ' + (clase || '') + '" loading="lazy" src="' + esc(e.retrato) + '" alt="' + esc(nom(e)) + '">';
  return '<span class="avatar ' + (clase || '') + '">' + (ICONO[e ? Tipos.chip(e) : 'personaje'] || '•') + '</span>';
}
/* los grupos dicen qué son: país, reino, ciudad, tripulación… */
function chipTipo(t) {
  const color = ['reino', 'ciudad', 'tripulacion', 'organizacion', 'suborganizacion'].includes(t) ? 'grupo' : t;
  return '<span class="chip tipo-' + color + '">' + (Tipos.NOMBRE[t] || TIPOS[t] || t) + '</span>';
}
function lugarTxt(e) {
  if (e.tipo === 'grupo') return (e.ruta || []).join(' › ');
  return (e.clasificacion || []).map(c => [c.categoria, c.grupo, c.subgrupo].filter(Boolean).join(' › ')).join(' · ');
}

/* ---------- mini markdown (para "Cómo leer los árboles") ---------- */
function md(src) {
  const lin = src.split('\n'); let out = '', i = 0;
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  while (i < lin.length) {
    const l = lin[i];
    if (l.startsWith('```mermaid')) {
      let b = []; i++;
      while (i < lin.length && !lin[i].startsWith('```')) b.push(lin[i++]);
      i++;
      out += '<div class="diagrama mm" data-mm="' + esc(b.join('\n')) + '"></div>';
    } else if (l.startsWith('|')) {
      const filas = [];
      while (i < lin.length && lin[i].startsWith('|')) filas.push(lin[i++]);
      const celdas = f => f.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out += '<div class="tabla-scroll"><table><thead><tr>' + celdas(filas[0]).map(c => '<th>' + inl(c) + '</th>').join('') + '</tr></thead><tbody>';
      for (const f of filas.slice(2)) out += '<tr>' + celdas(f).map(c => '<td>' + inl(c) + '</td>').join('') + '</tr>';
      out += '</tbody></table></div>';
    } else if (/^[-*] /.test(l)) {
      out += '<ul>';
      while (i < lin.length && /^[-*] /.test(lin[i])) out += '<li>' + inl(lin[i++].slice(2)) + '</li>';
      out += '</ul>';
    } else if (l.trim()) {
      out += '<p>' + inl(l) + '</p>'; i++;
    } else i++;
  }
  return '<div class="md">' + out + '</div>';
}

/* ---------- mermaid ---------- */
let mmListo = false, mmN = 0;
function mmInit() {
  if (mmListo) return;
  mermaid.initialize({startOnLoad: false, securityLevel: 'loose', maxTextSize: 10000000, maxEdges: 20000,
    theme: 'default', flowchart: {useMaxWidth: false, htmlLabels: true, curve: 'basis'}});
  mmListo = true;
}
async function dibujar(div, codigo, opciones) {
  mmInit();
  try {
    const turno = div._turno = (div._turno || 0) + 1;
    const {svg} = await mermaid.render('mm' + (++mmN), codigo);
    if (turno !== div._turno) return false;                 // ya se ha pedido otro dibujo más nuevo
    const previo = div._pz ? {...div._pz.getTransform()} : null;
    if (div._pz) { div._pz.dispose(); div._pz = null; }
    div.innerHTML = svg;
    hacerClicables(div);
    if (opciones && opciones.zoom) {
      const s = div.querySelector('svg');
      s.removeAttribute('style');
      s.style.maxWidth = 'none';
      // onTouch: si el dedo toca a una persona no se anula el evento, para que el toque llegue como clic (móvil)
      const pz = panzoom(s, {maxZoom: 6, minZoom: 0.03, bounds: false, zoomDoubleClickSpeed: 1, onTouch: ev => !(ev.target.closest && ev.target.closest('g.node'))});
      const caja = div.getBoundingClientRect(), sb = s.getBoundingClientRect();
      const fit = Math.min(1, caja.width / Math.max(sb.width, 1), caja.height / Math.max(sb.height, 1));
      div._pz = pz; div._fit = fit; div._svg = s;
      if (previo) { pz.zoomAbs(0, 0, previo.scale); pz.moveTo(previo.x, previo.y); }     // al repintar tras un cambio no se pierde el sitio
      else { pz.zoomAbs(0, 0, Math.max(fit, 0.5)); pz.moveTo(10, 10); }
    }
  } catch (e) {
    div.innerHTML = '<p class="aviso">No se pudo dibujar este árbol: ' + esc(e.message || e) + '</p>';
  }
}
/* dibuja un árbol con las correcciones hechas desde la web aplicadas; los editores tienen además el botón «Editar árbol» */
async function pintarArbol(div, id, titulo, mermaid, general, opciones) {
  const pre = ArbolUI.preparar(id, titulo, mermaid, general);
  if (await dibujar(div, pre.codigo, opciones) === false) return;   // el dibujo más nuevo pondrá la barra y el panel
  const sig = div.nextElementSibling;
  if (sig && sig.classList.contains('arb-caduca')) sig.remove();
  if (pre.caducadas.length) div.insertAdjacentHTML('afterend', '<div class="aviso arb-caduca"><b>Los apuntes han cambiado ' + (pre.caducadas.length === 1 ? 'algo que se había corregido' : pre.caducadas.length + ' cosas que se habían corregido') + ' en este árbol</b> y esas correcciones ya no se aplican (salen en «Por revisar»): ' +
    pre.caducadas.map(c => esc(c.etiqueta.replace(/^Árbol «[^»]*» › /, '')) + ' (' + esc(c.motivo) + ')').join('; ') + '.</div>');
  ArbolUI.enganchar(div, () => pintarArbol(div, id, titulo, mermaid, general, opciones));
}
let _pn = null;
function porNombreWiki(t) {
  if (!_pn || _pn.n !== Object.keys(D.ent).length) { _pn = {n: Object.keys(D.ent).length, m: new Map()}; for (const e of Object.values(D.ent)) if ((e.tipo === 'personaje' || e.tipo === 'dios') && !_pn.m.has(norm(e.nombre.replace(/\s*\(.*$/, '')))) _pn.m.set(norm(e.nombre.replace(/\s*\(.*$/, '')), e.id); }
  return _pn.m.get(norm(t));
}
function hacerClicables(div) {
  const et = (D.arboles && D.arboles.etiquetas) || {};
  div.querySelectorAll('g.node').forEach(g => {
    const t = (g.textContent || '').replace(/†/g, '').replace(/\(.*?\)/g, '').trim();
    const id = et[norm(t)] || porNombreWiki(t);
    if (id && D.ent[id]) {
      g.addEventListener('click', ev => { ev.stopPropagation(); location.hash = '#/ficha/' + id; });
      g.setAttribute('title', 'Abrir la ficha de ' + nom(D.ent[id]));
    }
  });
}

/* ---------- vistas ---------- */
function vistaBuscar(r, arg) {
  Indice.vista($app, {D, esc, norm, nom, avatar, chipTipo, lugarTxt, PLURAL, fuse: FUSE, historia: CRUDO.historia}, r, arg);
}

function filaDatos(k, v, id, m) { return '<tr><th>' + esc(k) + '</th><td>' + enlazar(v, id) + ' ' + lap(m) + '</td></tr>'; }

function miembrosGrupo(g, profundidad) {
  let html = '';
  const lista = ids => '<div class="miembros">' + ids.map(i => D.ent[i]).filter(Boolean).map(m => {
    const c = (m.clasificacion || []).find(x => (x.subgrupo_id || x.grupo_id) === g.id);
    return '<a class="mbr" href="#/ficha/' + m.id + '">' + avatar(m, 'md') + esc(nom(m)) + (c && c.cargo ? '<small>' + esc(c.cargo) + '</small>' : '') + '</a>';
  }).join('') + '</div>';
  if (g.miembros && g.miembros.length) html += lista(g.miembros);
  if (g.antiguos && g.antiguos.length) html += '<h4 class="antiguos">Antiguos miembros</h4>' + lista(g.antiguos);
  for (const sid of g.subgrupos || []) {
    const s = D.ent[sid]; if (!s) continue;
    html += '<h3 style="margin-top:1rem"><a href="#/ficha/' + s.id + '">' + esc(s.nombre) + '</a></h3>' + miembrosGrupo(s, (profundidad || 0) + 1);
  }
  return html;
}

function vistaFicha(id) {
  let e = D.ent[id];
  if (!e && FN.redir[id] && D.ent[FN.redir[id]]) { location.replace('#/ficha/' + FN.redir[id]); return; }
  if (!e && /^n-/.test(id) && !FN.cargadas) { $app.innerHTML = '<p class="cargando">Buscando la ficha nueva…</p>'; cargarFichasNuevas(); return; }
  if (!e) { $app.innerHTML = '<div class="perg"><h2>Ficha no encontrada</h2><p>No hay nada con ese enlace en los apuntes. <a href="#/">Volver al buscador</a></p></div>'; return; }
  const esPers = e.tipo === 'personaje' || e.tipo === 'dios';
  let h = '<div class="perg"><div class="ficha-cab">';
  if (esPers) h += Retratos.marco(e.id, e.nombre, e.retrato ? '<img class="retrato" src="' + esc(e.retrato) + '" alt="' + esc(nom(e)) + '">' : '<div class="retrato-vacio" title="Sin retrato">' + (ICONO[e.tipo]) + '</div>');
  if (e.tipo === 'arma') h += Iconos.casilla(e.icono, null, 'ico-grande');
  h += '<div class="info"><h1>' + esc(nom(e)) + ' ' + lap(e.m.nom) + '</h1>' + (e.clase ? '<p class="clase-rol">⚔ ' + esc(Clases.texto(e)) + '</p>' : '') + chipTipo(Tipos.clase(e)) +
    (Correcciones.esEditor() ? ' <span class="quitar-ficha">Ficha entera ' + lap(e.m.ficha) + '</span>' : '');
  if (e.alias && e.alias.length) h += '<p class="migas"><b>También:</b> ' + e.alias.map(esc).join(', ') + ' ' + lap(e.m.alias) + '</p>';
  if (e.tipo === 'grupo') h += '<p class="migas">' + (e.ruta || []).map(esc).join(' › ') + '</p>';
  if (e.clasificacion && e.clasificacion.length) {
    h += '<p class="migas"><b>Clasificación:</b> ' + e.clasificacion.map(c => {
      const partes = [esc(c.categoria)];
      if (c.grupo) partes.push(c.grupo_id ? '<a href="#/ficha/' + c.grupo_id + '">' + esc(c.grupo) + '</a>' : esc(c.grupo));
      if (c.subgrupo) partes.push(c.subgrupo_id ? '<a href="#/ficha/' + c.subgrupo_id + '">' + esc(c.subgrupo) + '</a>' : esc(c.subgrupo));
      return partes.join(' › ') + (c.cargo ? ' — <i>' + esc(c.cargo) + '</i>' : '') + (c.antiguo ? ' (antiguo miembro)' : '');
    }).join(' &nbsp;|&nbsp; ') + '</p>';
  }
  if (e.provisional) h += '<div class="aviso"><b>Ficha nueva:</b> creada desde los apuntes como ' + esc(TIPOS_FICHA[e.tipoFicha] || e.tipo) + '. Todavía no se ha procesado en la wiki: aquí solo está lo que se escribió al crearla.</div>';
  if (e.fecha) h += '<p class="migas"><b>Cuándo:</b> ' + esc(e.fecha) + '</p>';
  if (e.tipo === 'arma') h += '<p>' + (e.portador ? '<b>Portador actual:</b> ' + portadorHtml(e.portador) + ' ' + lap(e.m.portador) : '<b>Portador actual desconocido</b>') + '</p>';
  else if (e.resumen) h += '<p>' + enlazar(e.resumen, id) + ' ' + lap(e.m.res) + '</p>';
  if (e.muerte) h += '<p class="migas"><b>' + (e.estado.endsWith('?') ? 'Muerte dudosa:' : 'Muerte:') + '</b> ' + enlazar(e.muerte.detalle, id) + ' ' + etqFuente(e.muerte.fuente) + ' ' + lap(e.m.muerte) + '</p>';
  if (e.armas && e.armas.length) h += '<p class="migas"><b>Armas legendarias:</b> ' + e.armas.map(i => D.ent[i]).filter(Boolean).map(a => '<a href="#/ficha/' + a.id + '">' + esc(a.nombre) + '</a>').join(', ') + '</p>';
  h += '</div></div>';
  if (e.duda && e.tipo === 'arma') h += '<div class="aviso"><b>(?)</b> Los apuntes no se ponen de acuerdo sobre este arma. Mira «Por revisar».</div>';
  else if (e.duda) h += '<div class="aviso"><b>(?)</b> Dato dudoso' + (e.duda_drive ? ': el retrato del Drive («' + esc(e.duda_drive) + '») se ha emparejado por parecido de nombre. Mira «Por revisar».' : '. Mira las etiquetas (?) de la ficha.') + '</div>';
  if (e.datos_compartidos) h += '<div class="nota">Algunos datos vienen de una fila compartida con otros personajes en los apuntes.</div>';
  const dk = Object.keys(e.datos || {});
  if (dk.length) h += '<h2>Datos</h2><table class="datos">' + dk.map(k => filaDatos(k, e.datos[k], id, e.m.datos[k])).join('') + '</table>';
  if (e.fuente) h += '<p class="migas"><b>Fuente:</b> ' + esc(e.fuente) + '</p>';
  if (e.secciones_apuntes && e.secciones_apuntes.length) h += '<p class="migas"><b>Aparece en los apartados:</b> ' + e.secciones_apuntes.map(esc).join(' · ') + '</p>';
  if (e.tipo === 'arma') h += detalleArma(e, id);
  h += '</div>';
  if (esPers) h += Carteles.mini(e.id);
  if (e.tipo === 'grupo') {
    const mh = miembrosGrupo(e);
    if (e.id === 'g-nuevo-cuernoburgo') h += '<div class="perg"><h2>Constructor del reino</h2><p>El pueblo en 3D, para verlo y hacerlo crecer.</p><p><a class="btn" href="reino/">🏰 Ver Nuevo Cuernoburgo</a></p></div>';
    h += '<div class="perg"><h2>Miembros</h2>' + (Correcciones.esEditor() ? '<p><button type="button" class="btn sec" data-miembros="' + e.id + '">👥 Añadir o quitar miembros</button></p>' : '') + (mh || '<p class="vacio">No hay personajes de los apuntes en este grupo.</p>') + '</div>';
  }
  if (e.relacionados && e.relacionados.length) {
    h += '<div class="perg"><h2>Relacionado con</h2>' + e.relacionados.map(i => D.ent[i]).filter(Boolean).map(r =>
      '<a class="chip" href="#/ficha/' + r.id + '">' + esc(nom(r)) + '</a>').join(' ') + '</div>';
  }
  if (e.arboles && e.arboles.length) {
    h += '<div class="perg"><h2>Árboles genealógicos</h2>' + e.arboles.map(a => '<a class="chip" href="#/arboles/' + a.id + '">🌳 ' + esc(a.titulo) + '</a>').join(' ') +
      ' <a class="chip" href="#/arboles/general">🌳 Árbol general</a></div>';
  }
  if (e.apariciones && e.apariciones.length) {
    const resto = e.n_apariciones - e.apariciones.length;
    h += '<div class="perg"><h2>Apariciones en los apuntes <span class="cnt">(' + e.n_apariciones + ')</span></h2><ul class="apar">' +
      e.apariciones.map((a, i) => '<li><span class="meta">' + etqFuente(a.f) + esc(a.sec) + '</span>' + enlazar(a.t, id) + ' ' + lap(e.m.apar[i]) + '</li>').join('') + '</ul>' +
      (resto > 0 ? '<p class="migas">…y ' + resto + ' aparición(es) más en los apuntes.</p>' : '') + '</div>';
  }
  $app.innerHTML = h;
  window.scrollTo(0, 0);
}

function vistaPersonajes() {
  function nodo(n, nivel) {
    if (n.tipo === 'persona') {
      return '<div class="persona"><a href="#/ficha/' + n.id + '">' + avatar(D.ent[n.id], 'sm') + '<span>' + esc(nom(n)) + (D.ent[n.id] && D.ent[n.id].clase ? '<small class="menu-clase">' + esc(Clases.texto(D.ent[n.id])) + '</small>' : '') + '</span></a>' + lap(n.m) + '</div>';
    }
    const personas = contar(n);
    const cab = n.id ? '<a class="ver" href="#/ficha/' + n.id + '">ver ficha</a>' : '';
    return '<details' + (nivel === 0 ? '' : '') + ' data-n="' + esc(norm(n.nombre)) + '"><summary>' + esc(n.nombre) + ' <span class="cnt">(' + personas + ')</span>' + cab + ' ' + lap(n.m) + '</summary>' +
      n.hijos.map(h => nodo(h, nivel + 1)).join('') + '</details>';
  }
  function contar(n) { return n.tipo === 'persona' ? 1 : n.hijos.reduce((a, h) => a + contar(h), 0); }
  $app.innerHTML = '<h1 class="titulo-pag">Personajes y facciones</h1><p class="sub">Pulsa para desplegar; cada nombre abre su ficha.</p>' +
    '<div class="perg"><input class="filtro-menu" id="fm" type="search" placeholder="Filtrar el menú por nombre…">' +
    '<div class="arbol-menu" id="am">' + D.menu.map(n => nodo(n, 0)).join('') + '</div></div>';
  const fm = document.getElementById('fm');
  fm.addEventListener('input', () => {
    const q = norm(fm.value);
    const am = document.getElementById('am');
    am.querySelectorAll('.persona').forEach(p => { p.style.display = !q || norm(p.textContent).includes(q) ? '' : 'none'; });
    am.querySelectorAll('details').forEach(d => {
      const visibles = [...d.querySelectorAll('.persona')].some(p => p.style.display !== 'none');
      const propio = d.dataset.n.includes(q);
      d.style.display = !q || visibles || propio ? '' : 'none';
      if (q && (visibles || propio)) d.open = true;
      if (q && propio && !visibles) d.querySelectorAll('.persona').forEach(p => p.style.display = '');
    });
  });
}

function vistaHistoria() {
  const H = D.historia;
  if (!H) { $app.innerHTML = '<div class="perg"><h2>Historia</h2><p class="vacio">Aún no hay historia generada.</p></div>'; return; }
  let h = '<h1 class="titulo-pag">La historia hasta ahora</h1>';
  if (H.ultimo) {
    h += '<section class="perg ultimo"><h2>⚓ Lo último que ha pasado' + (H.ultimo.fecha ? ' <span class="cnt">(' + esc(H.ultimo.fecha) + ')</span>' : '') + '</h2>' +
      (H.ultimo.titulo ? '<p><b>' + esc(H.ultimo.titulo) + '</b> ' + lap(H.ultimo.m) + '</p>' : '') +
      '<ul>' + (H.ultimo.resumen || []).map((x, i) => '<li>' + enlazar(x) + ' ' + lap(H.ultimo.mr[i]) + '</li>').join('') + '</ul></section>';
  }
  if (H.introduccion) h += '<div class="perg"><p>' + enlazar(H.introduccion) + ' ' + lap(H.m.intro) + '</p></div>';
  h += '<div class="cronologia">';
  let grupoAnt = null;
  for (const a of H.arcos || []) {
    if (a.grupo && a.grupo !== grupoAnt) { h += '</div><h2 class="arco-grupo">' + esc(a.grupo) + '</h2><div class="cronologia">'; grupoAnt = a.grupo; }
    h += '<article class="perg"><details' + (a.abierto ? ' open' : '') + '><summary><span class="fecha">' + esc(a.fecha || '—') + '</span><h3>' + esc(a.titulo) + '</h3>' +
      (a.fuente ? ' ' + etqFuente(a.fuente) : '') + '</summary>' +
      (Correcciones.esEditor() ? '<p class="editar-arco">Título ' + lap(a.mt) + ' · Capítulo entero ' + lap(a.m) + '</p>' : '') +
      '<ul>' + (a.resumen || []).map((x, i) => '<li>' + enlazar(x) + ' ' + lap(a.mr[i]) + '</li>').join('') + '</ul></details></article>';
  }
  h += '</div>';
  if (D.meta && D.meta.recompensas) h += '<div class="perg"><h2>Recompensas (evolución)</h2><p>' + enlazar(D.meta.recompensas.replace(/\*\*/g, '')) + ' ' + lap(D.meta.m) + '</p></div>';
  $app.innerHTML = h;
}

async function vistaMapa() {
  $app.innerHTML = '<p class="cargando">Desplegando el mapa…</p>';
  let zonas, mapa;
  try { [zonas, mapa] = await Promise.all([cargar('mapa_zonas.json'), cargar('mapa.json')]); }
  catch (e) { $app.innerHTML = '<div class="perg"><p class="vacio">El mapa aún no está disponible.</p></div>'; return; }
  if (!location.hash.startsWith('#/mapa')) return;
  const W = zonas.ancho, H = zonas.alto;
  const datos = Object.fromEntries(mapa.paises.map(p => [p.nombre, p]));
  $app.innerHTML = '<h1 class="titulo-pag">Mapa del mundo</h1><p class="sub">Toca un país para ver sus ciudades. Arrastra para moverte y usa la rueda, el pellizco o los botones para ampliar.</p>' +
    '<div class="mapa-zona"><div class="mapa-wrap interactivo" id="mw"><div class="mapa-ctl"><button id="zi" title="Acercar">＋</button><button id="zo" title="Alejar">－</button><button id="zr" title="Ver entero">⤢</button></div>' +
    '<div id="mc" style="width:' + W + 'px;height:' + H + 'px"><img id="mi" src="img/mapa.webp" alt="Mapa del mundo" width="' + W + '" height="' + H + '">' +
    '<svg id="ms" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' +
    zonas.zonas.map(z => '<polygon points="' + z.puntos.map(q => Number(q[0]) + ',' + Number(q[1])).join(' ') + '" data-pais="' + esc(z.nombre) + '" tabindex="0" role="button" aria-label="' + esc(z.nombre) + '"></polygon>').join('') +
    '</svg></div><div class="mapa-nombre" id="mn" hidden></div></div><aside class="perg panel-pais" id="pp"></aside></div>';
  const wrap = document.getElementById('mw'), capa = document.getElementById('mc'), svg = document.getElementById('ms');
  const etiqueta = document.getElementById('mn'), panel = document.getElementById('pp');
  let elegido = null;
  const pista = '<p class="apagado">Toca un país para ver sus ciudades.</p>';
  panel.innerHTML = pista;

  const pz = panzoom(capa, {maxZoom: 8, minZoom: 0.2, bounds: true, boundsPadding: 0.3, zoomDoubleClickSpeed: 1, smoothScroll: false, filterKey: () => true});
  const ajustar = () => {
    const k = Math.min(wrap.clientWidth / W, wrap.clientHeight / H);
    pz.zoomAbs(0, 0, k);
    pz.moveTo((wrap.clientWidth - W * k) / 2, (wrap.clientHeight - H * k) / 2);
  };
  ajustar();
  let ancho = wrap.clientWidth;      // al girar el móvil o cambiar la ventana se vuelve a encajar
  new ResizeObserver(() => { if (wrap.isConnected && Math.abs(wrap.clientWidth - ancho) > 2) { ancho = wrap.clientWidth; ajustar(); } }).observe(wrap);
  const centro = f => pz.zoomTo(wrap.clientWidth / 2, wrap.clientHeight / 2, f);
  document.getElementById('zi').onclick = () => centro(1.5);
  document.getElementById('zo').onclick = () => centro(1 / 1.5);
  document.getElementById('zr').onclick = ajustar;

  function nombrar(nombre, ev) {
    if (!nombre) { etiqueta.hidden = true; return; }
    const r = wrap.getBoundingClientRect();
    etiqueta.textContent = nombre; etiqueta.hidden = false;
    const x = Math.max(4, Math.min(ev.clientX - r.left - etiqueta.offsetWidth / 2, r.width - etiqueta.offsetWidth - 4));
    etiqueta.style.left = x + 'px';
    etiqueta.style.top = Math.max(4, ev.clientY - r.top - etiqueta.offsetHeight - 14) + 'px';
  }
  const fila = c => '<li><b>' + esc(c.nombre) + '</b>' + (c.descripcion ? '<br><span>' + esc(c.descripcion) + '</span>' : '') +
    (c.dentro ? (c.dentro.length ? '<ul>' + c.dentro.map(fila).join('') + '</ul>' : '') : '') + '</li>';
  function abrir(poligono) {
    const nombre = poligono.dataset.pais, pais = datos[nombre] || {ciudades: []};
    if (elegido) elegido.classList.remove('elegido');
    elegido = poligono; poligono.classList.add('elegido');
    panel.innerHTML = '<div class="pp-cab"><h2>' + esc(nombre) + '</h2><button type="button" aria-label="Cerrar">✕</button></div>' +
      (pais.ciudades.length ? '<ul class="ciudades">' + pais.ciudades.map(fila).join('') + '</ul>' : '<p class="apagado">El Drive no tiene ciudades de este país.</p>');
    panel.querySelector('button').onclick = () => { panel.innerHTML = pista; etiqueta.hidden = true; poligono.classList.remove('elegido'); };
    if (window.innerWidth < 900) panel.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }

  /* un toque o clic sin arrastrar elige el país; arrastrar mueve el mapa */
  let inicio = null;
  const dedos = new Set();
  wrap.addEventListener('pointerdown', ev => {
    if (ev.isPrimary) dedos.clear();
    dedos.add(ev.pointerId);
    inicio = dedos.size === 1 ? {x: ev.clientX, y: ev.clientY, z: ev.target.closest('polygon')} : null;
  }, true);
  const soltar = ev => {
    dedos.delete(ev.pointerId);
    if (inicio && ev.type === 'pointerup' && Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < 8 && inicio.z) { nombrar(inicio.z.dataset.pais, ev); abrir(inicio.z); }
    inicio = null;
  };
  wrap.addEventListener('pointerup', soltar, true);
  wrap.addEventListener('pointercancel', soltar, true);
  svg.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') { const z = ev.target.closest('polygon'); nombrar(z && z.dataset.pais, ev); } });
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') etiqueta.hidden = true; });
  svg.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('polygon')) { ev.preventDefault(); abrir(ev.target); } });
}

async function vistaArboles(sel) {
  const A = D.arboles;
  const fams = A.familias || [];
  let activa = sel || 'leer';
  $app.innerHTML = '<h1 class="titulo-pag">Árboles genealógicos</h1>' +
    '<div class="tabs" id="tabs"><button data-s="leer">📖 Cómo leer los árboles</button><button data-s="general">🌳 Árbol general</button><button data-s="familias">👪 Por familia</button></div>' +
    '<div id="av"></div>';
  const tabs = document.getElementById('tabs'), av = document.getElementById('av');
  function marcar() {
    const t = activa === 'leer' ? 'leer' : activa === 'general' ? 'general' : 'familias';
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === t));
  }
  async function mostrar() {
    marcar();
    if (activa === 'leer') {
      av.innerHTML = '<div class="perg"><h2>Cómo leer los árboles</h2>' + md(A.leer_md) + '</div>';
      for (const d of av.querySelectorAll('.mm')) await dibujar(d, d.dataset.mm);
    } else if (activa === 'general') {
      const g = A.general;
      av.innerHTML = '<div class="perg"><h2>' + esc(g.titulo) + '</h2><p>' + esc((g.intro || '').replace(/\*\*/g, '')) + '</p>' +
        '<p class="migas">Arrastra y usa la rueda o el pellizco para moverte; toca un nombre para abrir su ficha.</p>' +
        '<div class="mapa-barra"><input id="ira" list="lista-ira" placeholder="Ir a un personaje del árbol…" autocomplete="off">' +
        '<datalist id="lista-ira"></datalist><button class="btn" id="ztodo">Ver todo</button><button class="btn" id="zmas">＋</button><button class="btn" id="zmenos">－</button></div>' +
        '<div class="diagrama grande" id="dg"><p class="cargando">Dibujando el árbol general…</p></div></div>' +
        '<div class="perg"><h3>Leyenda de colores</h3><div class="diagrama" id="dl"></div></div>';
      const dg = document.getElementById('dg');
      await pintarArbol(dg, 'general', g.titulo, g.mermaid, true, {zoom: true});
      if (dg._pz) {
        const nodos = [...dg.querySelectorAll('g.node')].map(n => ({n, t: (n.textContent || '').replace(/†/g, '').trim()})).filter(x => x.t && x.t.length > 1 && x.t !== '⚭' && x.t !== '·');
        document.getElementById('lista-ira').innerHTML = [...new Set(nodos.map(x => x.t))].sort().map(t => '<option value="' + esc(t) + '">').join('');
        const cx = () => dg.clientWidth / 2, cy = () => dg.clientHeight / 2;
        document.getElementById('ira').addEventListener('change', ev => {
          const nodos = [...dg.querySelectorAll('g.node')].map(n => ({n, t: (n.textContent || '').replace(/†/g, '').trim()})).filter(x => x.t.length > 1);
          const q = norm(ev.target.value);
          const x = nodos.find(o => norm(o.t) === q) || nodos.find(o => norm(o.t).includes(q));
          if (!x) return;
          dg._pz.zoomAbs(cx(), cy(), 0.9);
          const r = x.n.getBoundingClientRect(), c = dg.getBoundingClientRect();
          const tr = dg._pz.getTransform();
          dg._pz.moveTo(tr.x + (c.left + c.width / 2 - (r.left + r.width / 2)), tr.y + (c.top + c.height / 2 - (r.top + r.height / 2)));
        });
        document.getElementById('ztodo').onclick = () => { dg._pz.zoomAbs(0, 0, dg._fit); dg._pz.moveTo(10, 10); };
        document.getElementById('zmas').onclick = () => dg._pz.zoomTo(cx(), cy(), 1.5);
        document.getElementById('zmenos').onclick = () => dg._pz.zoomTo(cx(), cy(), 1 / 1.5);
      }
      if (g.leyenda_mermaid) await dibujar(document.getElementById('dl'), g.leyenda_mermaid);
    } else {
      const f = fams.find(x => x.id === activa);
      if (!f) {
        av.innerHTML = '<div class="perg"><h2>Árboles por familia</h2><div class="lista-arboles">' +
          fams.map(x => '<a href="#/arboles/' + x.id + '">🌳 ' + esc(x.titulo) + '</a>').join('') + '</div></div>';
      } else {
        av.innerHTML = '<p><a href="#/arboles/familias">← Todas las familias</a></p><div class="perg"><h2>' + esc(f.titulo) + '</h2>' +
          '<div class="diagrama" id="df"><p class="cargando">Dibujando…</p></div>' +
          (f.personajes && f.personajes.length ? '<p style="margin-top:.8rem">' + f.personajes.map(i => D.ent[i]).filter(Boolean).map(p => '<a class="chip" href="#/ficha/' + p.id + '">' + esc(nom(p)) + '</a>').join(' ') + '</p>' : '') + '</div>';
        await pintarArbol(document.getElementById('df'), f.id, f.titulo, f.mermaid, false);
      }
    }
  }
  tabs.onclick = ev => { const b = ev.target.closest('button'); if (b) location.hash = '#/arboles/' + b.dataset.s; };
  await mostrar();
}

function vistaContradicciones() {
  const C = D.contr || {items: []};
  const items = C.items || [];
  const apuntes = items.filter(x => x.origen === 'apuntes'), muertes = items.filter(x => x.origen === 'muerte');
  const carteles = items.filter(x => x.origen === 'cartel'), armas = items.filter(x => x.origen === 'arma'), clases = items.filter(x => x.origen === 'clase'), drive = items.filter(x => !['apuntes', 'muerte', 'arma', 'clase', 'cartel'].includes(x.origen));
  const campoRev = (c, f) => enlazar(c[f] || '') + (c.campos[f] ? ' ' + lap(Object.assign({}, c.campos[f], {e: c.m.e + ' › ' + f})) : '');
  const listaRev = (titulo, l) => '<div class="perg"><h2>' + titulo + '</h2>' + (l.length ? '<ul>' + l.map(c => '<li>' + (c.dato ? '<b>' + enlazar(c.dato) + '.</b> ' : '') + campoRev(c, 'detalle') + ' <span class="estado-rev">' + lap(c.m) + '</span></li>').join('') + '</ul>' : '<p class="vacio">Ninguna.</p>') + '</div>';
  let h = '<h1 class="titulo-pag">Contradicciones por revisar</h1>' +
    '<p class="sub">Cuando los documentos de Apuntes (o el Drive) no coinciden, no se elige: se anotan aquí.</p>';
  h += '<div class="perg"><h2>Entre apuntes</h2>' + (apuntes.length ? '<div class="tabla-scroll"><table class="contr"><thead><tr><th>#</th><th>Dato</th><th>Apuntes Tala</th><th>Apuntes German</th></tr></thead><tbody>' +
    apuntes.map(c => '<tr><td>' + esc(c.n) + ' ' + lap(c.m) + '</td><td>' + campoRev(c, 'dato') + '</td><td>' + campoRev(c, 'yo') + '</td><td>' + campoRev(c, 'amigo') + '</td></tr>').join('') +
    '</tbody></table></div>' : '<p class="vacio">Ninguna.</p>') + (C.nota ? '<p class="migas">' + esc(C.nota.replace(/\*\*/g, '')) + '</p>' : '') + '</div>';
  h += listaRev('Muertes dudosas', muertes) + listaRev('Armas legendarias', armas) + listaRev('Carteles de recompensa', carteles) + listaRev('Clases de los personajes', clases) + listaRev('Emparejamientos y clasificación (Drive frente a apuntes)', drive);
  if (D.avisos.length) h = h.replace('</p>', '</p><div class="perg aviso-corr"><h2>Los apuntes han cambiado algo que corregisteis</h2><p>Se muestra lo nuevo. Revisadlo y, si hace falta, volved a corregirlo.</p><ul>' +
    D.avisos.map(a => '<li><b>' + esc(a.etiqueta) + '</b>: ' + (a.op === 'tipo' || a.op === 'pert' ? 'puesto a mano como «' + esc(a.nuevo) + '»; se mantiene, pero ahora: ' + esc(a.ahora) + '.</li>' : (a.op === 'ocultar' ? 'lo teníais oculto' : 'lo habíais corregido a «' + esc(a.nuevo) + '»') + (a.ahora ? '. Ahora dice: «' + esc(a.ahora) + '»' : '') + '.</li>')).join('') + '</ul></div>');
  if (D.resueltas.length) h += '<div class="perg"><details><summary><b>Resueltas (' + D.resueltas.length + ')</b></summary><ul>' + D.resueltas.map(c => '<li><b>' + esc(c.dato || '') + '</b>' + (c.nota ? ' — ' + esc(c.nota) : '') + '</li>').join('') + '</ul></details></div>';
  $app.innerHTML = h;
}

/* ---------- armas legendarias ---------- */
/* de qué documento de Apuntes sale el dato («Apuntes Tala y German» = los dos) */
function etqFuente(f) {
  return String(f || '').replace(/^Apuntes (\S+) y (?!Apuntes)/, 'Apuntes $1+Apuntes ').split('+').map(x => x.trim()).filter(Boolean)
    .map(x => '<span class="etq ' + (x === 'Apuntes Tala' ? 'yo' : 'amigo') + '">' + esc(x) + '</span>').join('');
}
function portadorHtml(p) {
  const e = p.id && D.ent[p.id];
  return (e ? '<a href="#/ficha/' + e.id + '">' + esc(nom(e)) + '</a>' : esc(p.nombre)) + (p.duda ? ' <span class="duda">(?)</span>' : '') + ' ' + etqFuente(p.fuente);
}
function detalleArma(a, id) {
  const lista = (titulo, l, m) => l && l.length ? '<h2>' + titulo + '</h2><ul class="apar">' + l.map((x, i) => '<li>' + enlazar(x.texto, id) + ' ' + etqFuente(x.fuente) + ' ' + lap(m[i]) + '</li>').join('') + '</ul>' : '';
  const antes = a.anteriores.length ? '<ol>' + a.anteriores.map((p, i) => '<li>' + portadorHtml(p) + ' ' + lap(a.m.anteriores[i]) + '</li>').join('') + '</ol>' : '<p>desconocido</p>';
  return '<h2>Portadores anteriores</h2>' + antes +
    (a.historia.length ? lista('Cómo cambió de manos', a.historia, a.m.historia) : '<h2>Cómo cambió de manos</h2><p>desconocido</p>') +
    lista('Poderes y datos conocidos', a.poderes, a.m.poderes);
}
function vistaArmas() {
  const armas = Object.values(D.ent).filter(e => e.tipo === 'arma');
  $app.innerHTML = '<h1 class="titulo-pag">Armas legendarias</h1><p class="sub">Lo que dicen nuestros apuntes de cada una.</p>' +
    '<div class="resultados">' + armas.map(a => '<div class="res">' + avatar(a) + '<div class="txt"><h3><a href="#/ficha/' + a.id + '">' + esc(a.nombre) + '</a>' +
      (a.duda ? ' <span class="duda">(?)</span>' : '') + '</h3><div>' + (a.portador ? 'La lleva ' + portadorHtml(a.portador) : '<i>Portador actual desconocido</i>') + '</div></div></div>').join('') + '</div>';
}

/* ---------- créditos ---------- */
async function vistaCreditos() {
  $app.innerHTML = '<h1 class="titulo-pag">Créditos</h1><div class="perg"><h2>Iconos</h2>' +
    '<p>Los iconos son de <a href="https://game-icons.net" rel="noopener">game-icons.net</a>, con licencia ' +
    '<a href="https://creativecommons.org/licenses/by/3.0/" rel="noopener">CC BY 3.0</a> (algunos, CC0). Se les ha quitado el fondo y se colorean en la web.</p>' +
    '<div id="autores"><p>Cargando autores…</p></div><p><button class="btn" id="probar">Explorar los iconos</button> <span id="elegido"></span></p></div>' +
    '<div class="perg"><h2>Astillero 3D</h2><p>Los barcos en 3D se dibujan con <a href="https://threejs.org" rel="noopener">three.js</a> (licencia MIT). ' +
    'Los barcos (casco, aparejo y obenques), los ocho mascarones de proa, los elementos de cubierta y los muebles son modelos propios, hechos en Blender para esta web.</p></div>';
  const autores = document.getElementById('autores');
  document.getElementById('probar').onclick = async () => {
    const v = await Iconos.elegir({apartado: 'katanas'});
    const el = document.getElementById('elegido');
    if (v && el) el.innerHTML = Iconos.casilla(v, 'katanas');
  };
  try {
    const cuenta = {};
    for (const i of await Iconos.cargar()) cuenta[i.autor] = (cuenta[i.autor] || 0) + 1;
    autores.innerHTML = '<p><b>Iconos hechos por:</b> ' + Object.entries(cuenta).sort((a, b) => b[1] - a[1])
      .map(([a, n]) => esc(a.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')) + ' (' + n + ')').join(', ') + '.</p>';
  } catch (e) { autores.innerHTML = '<p>' + esc(e.message) + '</p>'; }
}

/* ---------- enrutado ---------- */
function ruta() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [r, ...resto] = h.split('/');
  const arg = resto.join('/');
  document.querySelectorAll('#menu a').forEach(a => a.classList.toggle('activo',
    a.dataset.ruta === (r === '' || r === 'buscar' || r === 'indice' ? 'buscar' : r === 'ficha' ? '' : r)));
  window.scrollTo(0, 0);
  const activo = document.querySelector('#menu a.activo');
  if (activo) activo.parentNode.scrollLeft = activo.offsetLeft - activo.parentNode.offsetLeft - 40;
  Editables.salir();
  Indice.salir();
  Correcciones.limpiarLapices();
  $app.classList.toggle('ancho', ['sebusca', 'inventarios', 'tripulaciones', 'mapa', 'casino', 'tablero', 'apuntes'].includes(r));
  switch (r) {
    case '': case 'buscar': case 'indice': return vistaBuscar(r, arg);
    case 'ficha': return vistaFicha(arg);
    case 'historia': return vistaHistoria();
    case 'personajes': return vistaPersonajes();
    case 'armas': return vistaArmas();
    case 'sebusca': return Carteles.pintar($app, arg);
    case 'inventarios': case 'tripulaciones': case 'casino': case 'tablero': case 'apuntes': case 'correcciones': return Editables.abrir(r, arg);
    case 'creditos': return vistaCreditos();
    case 'mapa': return vistaMapa();
    case 'arboles': return vistaArboles(arg);
    case 'contradicciones': return vistaContradicciones();
    default: return vistaBuscar('', '');
  }
}

/* aplica las correcciones sobre lo generado y rehace el buscador y los enlaces */
/* fichas nuevas creadas desde los apuntes (Firestore, colección fichas_wiki): se ven como provisionales hasta que /actualizar-wiki las genere */
const FN = {lista: [], cargadas: false, redir: {}};
const TIPOS_FICHA = {personaje: 'personaje', ciudad: 'ciudad', reino: 'reino', pais: 'país', tripulacion: 'tripulación', organizacion: 'organización', dios: 'dios', lugar: 'lugar', objeto: 'objeto', suceso: 'suceso'};
function anadirProvisionales() {
  FN.redir = {};
  const reales = new Map(Object.values(D.ent).filter(e => !e.provisional).map(e => [norm(e.nombre.replace(/\s*\(\?\)/g, '')), e.id]));
  for (const f of FN.lista) {
    if (!f || !f.id || !f.nombre) continue;
    const ya = reales.get(norm(f.nombre));
    if (ya) { FN.redir[f.id] = ya; continue; }              // la wiki ya la tiene: el enlace antiguo lleva a la ficha de verdad
    const g = f.grupoId && D.ent[f.grupoId], t = f.tipo;
    const tipoE = ['personaje', 'dios', 'lugar', 'objeto', 'suceso'].includes(t) ? t : 'grupo';
    const e = {id: f.id, nombre: f.nombre, tipo: tipoE, alias: [], retrato: null, resumen: f.nota || 'Ficha creada desde los apuntes. Todavía no se ha procesado en la wiki.', datos: {}, duda: false,
      relacionados: g ? [g.id] : [], arboles: [], n_apariciones: 0, provisional: true, tipoFicha: t, m: {}, fuente: '', fecha: ''};
    if (tipoE === 'grupo') {
      const cat = t === 'tripulacion' ? 'Piratas' : t === 'organizacion' ? 'Organizaciones' : t === 'pais' ? 'Países' : 'Reinos';
      Object.assign(e, {categoria: cat, ruta: g && g.ruta ? g.ruta.concat(f.nombre) : [cat, f.nombre], miembros: [], subgrupos: [], origen: 'web'});
    } else if (tipoE === 'personaje' || tipoE === 'dios') e.clasificacion = g ? [{categoria: g.categoria || (g.ruta || [''])[0], grupo: g.nombre, grupo_id: g.id}] : [];
    D.ent[f.id] = e;
  }
}
const valorFS = v => { const [t, x] = Object.entries(v)[0]; return t === 'mapValue' ? Object.fromEntries(Object.entries(x.fields || {}).map(([k, y]) => [k, valorFS(y)])) : t === 'arrayValue' ? (x.values || []).map(valorFS) : t === 'integerValue' ? +x : t === 'nullValue' ? null : x; };
/* quien no es editor no carga Firebase en la wiki: las fichas nuevas se piden (lectura pública) solo cuando un enlace las necesita */
async function cargarFichasNuevas() {
  if (FN.cargadas) return;
  FN.cargadas = true;
  try {
    const r = await fetch('https://firestore.googleapis.com/v1/projects/rol-wiki/databases/(default)/documents/fichas_wiki?pageSize=300&key=' + encodeURIComponent(window.FIREBASE_CONFIG.apiKey));
    const j = await r.json();
    FN.lista = (j.documents || []).map(d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, valorFS(v)])));
  } catch (e) { console.warn(e); }
  montar(); ruta();
}
function montar() {
  const C = Correcciones.aplicar(CRUDO);
  Object.assign(D, C);
  anadirProvisionales();
  Retratos.aplicar(D, CRUDO.carteles);       // antes que tipos y pertenencias, que copian el retrato al menú
  /* cambios de tipo: primero los fijos de data/tipos.json y por encima los hechos con el lápiz */
  /* un cambio fijado en data/tipos.json con fecha gana a las correcciones de la web anteriores a él */
  const fijado = new Map(CRUDO.tipos.map(c => [c.id, c.fecha || 0]));
  const deTipo = Tipos.aplicar(D, CRUDO.tipos.concat(Correcciones.tipos().filter(c => !(c.fecha < fijado.get(c.id)))));
  /* y después, quién pertenece a qué (correcciones «pert~») */
  const dePert = Pertenencia.aplicar(D, Correcciones.pertenencias(), {fueraDelMenu: Correcciones.fueraDelMenu});
  const deClase = Clases.aplicar(D, CRUDO.clases, Correcciones.clases());
  if (D.contr) D.contr = Object.assign({}, D.contr, {items: (D.contr.items || []).concat(deClase.items)});
  const deCartel = Carteles.aplicar(D, CRUDO.carteles, Correcciones.carteles());
  C.avisos = (C.avisos || []).concat(deTipo, dePert, deClase.avisos, deCartel); D.avisos = C.avisos;
  try { D.avisos = C.avisos.concat(ArbolUI.avisos()); } catch (e) { console.warn(e); }
  const docs = Object.values(D.ent).map(e => ({
    id: e.id, nombre: e.nombre, alias: e.alias || [], tipo: e.tipo, resumen: e.resumen, retrato: e.retrato,
    clasificacion: e.clasificacion, clase: e.clase, claseDuda: e.claseDuda, ruta: e.ruta, origen: e.origen, fecha: e.fecha,
    _n: norm(e.nombre.replace(/\(\?\)/, '')), _a: (e.alias || []).map(norm).join(' '),
    _l: norm(lugarTxt(e)), _r: norm(e.resumen || ''), _d: norm((e.clase || '') + ' ' + Object.values(e.datos || {}).join(' ')).slice(0, 1500)
  }));
  const fuse = new Fuse(docs, {keys: [{name: '_n', weight: 5}, {name: '_a', weight: 3}, {name: '_l', weight: 1.2}, {name: '_r', weight: 1}, {name: '_d', weight: 0.6}],
    threshold: 0.32, ignoreLocation: true, minMatchCharLength: 2, includeScore: true});
  // los resultados se devuelven como entidades completas
  FUSE = {search: (q, o) => fuse.search(q, o).map(r => ({item: D.ent[r.item.id], score: r.score}))};
  D.docs = docs;
  prepararEnlaces();
}
const DE_EDITABLES = /^#\/(inventarios|tripulaciones|casino|tablero|apuntes|correcciones)/;
/* tras un cambio (propio o de otra persona) o al iniciar sesión: repintar sin perder el sitio */
function refrescar() {
  if (!CRUDO) return;
  montar();
  if (DE_EDITABLES.test(location.hash)) return;
  if (/^#\/arboles/.test(location.hash) && ArbolUI.activo()) { ArbolUI.redibujar(); return; }
  const y = window.scrollY;
  const abiertos = [...document.querySelectorAll('#app details[open] > summary')].map(x => x.textContent);
  ruta();
  document.querySelectorAll('#app details > summary').forEach(x => { if (abiertos.includes(x.textContent)) x.parentNode.open = true; });
  window.scrollTo(0, y);
}
/* altura real de la cabecera (cambia con el ancho): lo usan las barras y paneles que se pegan justo debajo */
(function () {
  const cab = document.querySelector('.cabecera'); if (!cab) return;
  const medir = () => document.documentElement.style.setProperty('--cab-h', Math.round(cab.getBoundingClientRect().height) + 'px');
  medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(cab); addEventListener('resize', medir);
})();
async function inicio() {
  try {
    D.meta = await cargar('meta.json');
    const [ent, menu, arb, contr] = await Promise.all([cargar('entities.json'), cargar('menu.json'), cargar('arboles.json'), cargar('contradicciones.json'), Correcciones.cargar()]);
    let historia = null;
    try { historia = await cargar('historia.json'); } catch (e) { /* sin historia */ }
    let tipos = [];
    try { tipos = (await cargar('tipos.json')).cambios || []; } catch (e) { /* sin cambios de tipo fijos */ }
    let clases = null;
    try { clases = await cargar('clases.json'); } catch (e) { /* sin clases */ }
    let carteles = null;
    try { carteles = await cargar('carteles.json'); } catch (e) { /* sin carteles */ }
    CRUDO = {ent: ent.entidades, menu, arboles: arb, contr, historia, meta: D.meta, tipos, clases, carteles};
    const f = D.meta.actualizado ? new Date(D.meta.actualizado + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'long', year: 'numeric'}) : '—';
    document.getElementById('actualizado').innerHTML = 'Última actualización: <b>' + esc(f) + '</b>';
    document.getElementById('pie-fecha').textContent = 'Última actualización: ' + f;
    montar();
    ruta();
    // solo quien ya ha entrado como editor carga Firebase en las páginas de la wiki
    let editor = false;
    try { editor = !!localStorage.getItem('editor'); } catch (e) { /* sin almacenamiento */ }
    if (editor) Editables.conectar().catch(e => console.warn(e));
  } catch (e) {
    $app.innerHTML = '<div class="perg"><h2>No se han podido cargar los datos</h2><p>' + esc(e.message || e) + '</p><p>Si abres el archivo directamente desde el disco, el navegador lo bloquea: usa la dirección publicada de la web.</p></div>';
  }
}
function ponerFichas(lista) { FN.lista = lista || []; FN.cargadas = true; refrescar(); }
window.Wiki = {D, esc, norm, nom, avatar, refrescar, ponerFichas, generado: k => CRUDO && CRUDO[k]};
window.addEventListener('hashchange', () => { if (D.ent) ruta(); });
inicio();
})();
