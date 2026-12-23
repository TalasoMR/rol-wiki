/* Buscador de la página principal: búsqueda general e índice por categorías. No añade datos: ordena y agrupa los de data/. */
window.Indice = (function () {
'use strict';

const CATS = [   // [tipo, en la dirección, botón, contador]
  ['personaje', 'personajes', 'Personajes', 'personajes'], ['grupo', 'grupos', 'Grupos', 'grupos'], ['pais', 'paises', 'Países', 'países'], ['dios', 'dioses', 'Dioses', 'dioses'],
  ['lugar', 'lugares', 'Lugares', 'lugares'], ['objeto', 'objetos', 'Objetos', 'objetos'], ['arma', 'armas', 'Armas legendarias', 'armas legendarias'],
  ['suceso', 'sucesos', 'Sucesos', 'sucesos']];
const ORDENES = [['alfabetico', 'Alfabético'], ['cronologico', 'Cronológico'], ['recientes', 'Más recientes en los apuntes']];
const porDefecto = t => t === 'suceso' ? 'cronologico' : 'alfabetico';
const AGRUPABLE = new Set(['personaje', 'grupo', 'suceso']);
const TANDA = 60;
const CLASES = ['Piratas', 'Países', 'Reinos', 'Organizaciones', 'Marina', 'Dioses', 'Otros'];
const TIPOS_GRUPO = ['Tripulaciones', 'Reinos', 'Ciudades', 'Organizaciones', 'Suborganizaciones', 'Otros'];
const SIN_DATOS = /^Aparece en los apuntes \(ver apariciones\)/;
const SIN_FECHA = 'Sin fecha en los apuntes';
const colador = new Intl.Collator('es', {sensitivity: 'base', numeric: true});
let observador = null;

function salir() { if (observador) observador.disconnect(); observador = null; }

/* #/buscar/texto  ·  #/indice/<categoría>[~orden][~plano][/texto] */
function leer(r, arg) {
  if (r !== 'indice') return {cat: null, orden: null, plano: false, q: arg || ''};
  const [cab, ...resto] = String(arg || '').split('/');
  const [slug, ...op] = cab.split('~');
  const c = CATS.find(x => x[1] === slug);
  return {cat: c ? c[0] : null, orden: ORDENES.some(o => o[0] === op[0]) ? op[0] : op[1] && ORDENES.some(o => o[0] === op[1]) ? op[1] : null,
    plano: op.includes('plano'), q: resto.join('/')};
}
function direccion(e) {
  const q = e.q.trim() ? encodeURIComponent(e.q.trim()) : '';
  if (!e.cat) return q ? '#/buscar/' + q : '#/';
  const c = CATS.find(x => x[0] === e.cat);
  return '#/indice/' + c[1] + (e.orden && e.orden !== porDefecto(e.cat) ? '~' + e.orden : '') + (e.plano ? '~plano' : '') + (q ? '/' + q : '');
}

function vista($app, w, r, arg) {
  salir();
  const {D, esc, norm, nom, avatar, chipTipo, lugarTxt, PLURAL} = w;
  const est = leer(r, arg);
  const todos = Object.values(D.ent);
  const cat = Tipos.chip;               // «pais» aparte de los demás grupos
  const conteo = t => todos.filter(e => cat(e) === t).length;
  const cats = CATS.filter(c => conteo(c[0]) > 0);
  if (est.cat && !conteo(est.cat)) est.cat = null;
  const guardado = history.state || {};     // al volver atrás desde una ficha: misma cantidad cargada y misma altura

  /* orden de los capítulos de la historia, para los sucesos */
  const arcos = new Map(((w.historia && w.historia.arcos) || []).map((a, i) => [a.id, {i, grupo: a.grupo || a.titulo, titulo: a.titulo}]));
  const momento = (e, fin) => {
    if (e.tipo === 'suceso') { const a = arcos.get(e.arco); return a ? a.i * 100 + (e.arco_orden || 0) : null; }
    const v = fin ? e.ultima : e.primera; return v == null ? null : v;
  };
  const alfa = (a, b) => colador.compare(a.nombre, b.nombre);
  function ordenar(lista, orden) {
    if (orden === 'alfabetico') return lista.sort(alfa);
    const fin = orden === 'recientes', s = fin ? -1 : 1;
    return lista.sort((a, b) => {
      const x = momento(a, fin), y = momento(b, fin);
      if (x == null || y == null) return x == null && y == null ? alfa(a, b) : x == null ? 1 : -1;
      return s * (x - y) || alfa(a, b);
    });
  }

  /* a qué apartado pertenece cada elemento: {nombre, peso} (el peso solo manda en orden alfabético) */
  function apartado(e) {
    if (e.tipo === 'personaje') {
      const c = (e.clasificacion || [])[0] || {categoria: 'Otros'};
      const i = CLASES.indexOf(c.categoria);
      return {nombre: c.grupo && c.grupo !== c.categoria ? c.categoria + ' · ' + c.grupo : c.categoria || 'Otros', peso: i < 0 ? CLASES.length : i};
    }
    if (e.tipo === 'grupo') {
      const n = {tripulacion: 'Tripulaciones', reino: 'Reinos', ciudad: 'Ciudades', organizacion: 'Organizaciones', suborganizacion: 'Suborganizaciones'}[Tipos.clase(e)] || 'Otros';
      return {nombre: n, peso: TIPOS_GRUPO.indexOf(n)};
    }
    const a = arcos.get(e.arco);
    return a ? {nombre: a.grupo, peso: a.i} : {nombre: SIN_FECHA, peso: 1e6};
  }
  /* lista plana de filas: {cab, n} para los rótulos y {e} para los elementos */
  function filas(lista, orden, agrupar) {
    ordenar(lista, orden);
    const out = [];
    if (!agrupar) {
      let cortado = false;
      for (const e of lista) {
        if (!cortado && orden !== 'alfabetico' && momento(e, orden === 'recientes') == null) {
          const n = lista.filter(x => momento(x) == null).length;
          if (n < lista.length) out.push({cab: e.tipo === 'suceso' ? SIN_FECHA : 'Sin localizar en la crónica', n});
          cortado = true;
        }
        out.push({e});
      }
      return out;
    }
    const g = new Map();
    for (const e of lista) {
      const a = apartado(e);
      if (!g.has(a.nombre)) g.set(a.nombre, {nombre: a.nombre, peso: a.peso, items: []});
      const x = g.get(a.nombre); x.items.push(e); x.peso = Math.min(x.peso, a.peso);
    }
    const grupos = [...g.values()];
    // en los demás órdenes, los apartados salen en el orden de su primer elemento
    if (orden === 'alfabetico') grupos.sort((a, b) => a.peso - b.peso || colador.compare(a.nombre, b.nombre));
    for (const x of grupos) { out.push({cab: x.nombre, n: x.items.length}); for (const e of x.items) out.push({e}); }
    return out;
  }

  function linea(e) {
    if (e.tipo === 'arma') {
      const p = e.portador, f = p && p.id && D.ent[p.id];
      return p ? 'Portador actual: ' + (f ? nom(f) : p.nombre) + (p.duda ? ' (?)' : '') : 'Portador actual desconocido';
    }
    if (SIN_DATOS.test(e.resumen || '')) return 'Sin más datos en los apuntes.';
    if (e.tipo === 'grupo' && (e.ruta || []).length > 2) return e.ruta.slice(1, -1).join(' › ') + ' · ' + (e.resumen || '');
    return e.resumen || 'Sin más datos en los apuntes.';
  }
  function fila(x) {
    if (x.cab) return '<h2 class="ind-cab">' + esc(x.cab) + ' <span>(' + x.n + ')</span></h2>';
    const e = x.e, fecha = e.tipo === 'suceso' && e.fecha ? '<span class="chip">' + esc(e.fecha) + '</span>' : '';
    return '<a class="ind" href="#/ficha/' + e.id + '">' + avatar(e) + '<span class="txt"><b>' + esc(nom(e)) + '</b>' + fecha + Clases.chip(e) +
      '<small>' + esc(linea(e)) + '</small></span></a>';
  }
  function tarjeta(e) {
    return '<a class="res" href="#/ficha/' + e.id + '">' + avatar(e) + '<div class="txt"><h3>' + esc(nom(e)) + '</h3>' +
      chipTipo(Tipos.clase(e)) + Clases.chip(e) + (lugarTxt(e) ? '<span class="chip">' + esc(lugarTxt(e).split(' · ')[0]) + '</span>' : '') +
      (e.resumen ? '<p>' + esc(e.tipo === 'arma' ? linea(e) : e.resumen) + '</p>' : '') + '</div></a>';
  }

  $app.innerHTML =
    '<section class="hero"><h1>Crónicas de la partida</h1>' +
    '<p>Busca cualquier personaje, país, reino, tripulación, dios, lugar, objeto, arma o suceso de nuestros apuntes. Admite nombres a medias y faltas de ortografía.</p>' +
    '<div class="caja-busca"><input id="q" type="search" autocomplete="off"' + (est.cat ? '' : ' autofocus') + '></div>' +
    '<div class="filtros" id="filtros"><button type="button" data-t="">Todo</button>' +
    cats.map(c => '<button type="button" data-t="' + c[0] + '">' + c[2] + '</button>').join('') + '</div></section>' +
    '<div id="res"></div>';
  const inp = document.getElementById('q'); inp.value = est.q;
  const fil = document.getElementById('filtros');
  const cont = document.getElementById('res');

  /* lista larga: se pinta por tandas según se baja */
  let pendientes = [], cargadas = 0;
  function mas(n) {
    const caja = cont.querySelector('.indice'); if (!caja) return;
    caja.insertAdjacentHTML('beforeend', pendientes.slice(cargadas, cargadas + n).map(fila).join(''));
    cargadas = Math.min(pendientes.length, cargadas + n);
    const b = cont.querySelector('.ind-mas'); if (b) b.hidden = cargadas >= pendientes.length;
  }
  function lista(f, minimo) {
    pendientes = f; cargadas = 0;
    cont.insertAdjacentHTML('beforeend', '<div class="indice"></div><button type="button" class="btn ind-mas">Cargar más</button>');
    mas(Math.max(TANDA, minimo || 0));
    const b = cont.querySelector('.ind-mas');
    const seguir = () => { mas(TANDA); history.replaceState({n: cargadas, y: window.scrollY}, ''); };
    b.onclick = seguir;
    if (window.IntersectionObserver) {
      observador = new IntersectionObserver(en => {
        if (!en[0].isIntersecting || b.hidden) return;
        seguir();
        observador.unobserve(b); if (!b.hidden) observador.observe(b);   // si sigue a la vista, otra tanda
      }, {rootMargin: '600px 0px'});
      observador.observe(b);
    }
  }

  function pintar(minimo) {
    salir();
    fil.querySelectorAll('button').forEach(b => {
      const on = b.dataset.t === (est.cat || '');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    const c = est.cat && CATS.find(x => x[0] === est.cat);
    inp.placeholder = c ? 'Buscar en ' + c[2].toLowerCase() + '…' : 'Ej.: Talaso, Sierpe Negra, Octagonia…';
    const q = est.q.trim();
    cont.innerHTML = '';
    if (q) {
      let res = w.fuse.search(norm(q)).map(x => x.item).filter(e => e && (!est.cat || cat(e) === est.cat)).slice(0, 80);
      if (!res.length) {
        cont.innerHTML = '<p class="vacio">Nada con «' + esc(q) + '» en ' + (c ? esc(c[2].toLowerCase()) : 'los apuntes') +
          '. Prueba con otra grafía o con parte del nombre' + (c ? ', o quita la categoría para buscar en todo' : '') + '.</p>';
      } else if (c) {
        cont.innerHTML = '<p class="ind-barra">' + (res.length === 1 ? '1 resultado' : res.length + ' resultados') + ' en ' + esc(c[2].toLowerCase()) + '</p>';
        lista(res.map(e => ({e})), minimo);
      } else cont.innerHTML = '<div class="resultados">' + res.map(tarjeta).join('') + '</div>';
      return;
    }
    if (!c) {
      cont.innerHTML = '<div class="stats">' + cats.map(x => '<button type="button" class="stat" data-t="' + x[0] + '"><b>' + conteo(x[0]) + '</b>' + x[3] + '</button>').join('') + '</div>' +
        '<div class="perg"><h2>Por dónde empezar</h2><p><a href="#/historia">📖 La historia hasta ahora</a> · <a href="#/personajes">🧭 Menú de personajes y facciones</a> · <a href="#/mapa">🗺️ El mapa del mundo</a> · <a href="#/arboles">🌳 Árboles genealógicos</a></p></div>';
      return;
    }
    const orden = est.orden || porDefecto(est.cat);
    const elementos = todos.filter(e => cat(e) === est.cat);
    cont.innerHTML = '<div class="ind-barra"><b>' + esc(PLURAL[est.cat]) + '</b> <span>(' + elementos.length + ')</span>' +
      '<label>Orden <select id="ind-orden">' + ORDENES.map(o => '<option value="' + o[0] + '"' + (o[0] === orden ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' +
      (AGRUPABLE.has(est.cat) ? '<label><input type="checkbox" id="ind-agrupar"' + (est.plano ? '' : ' checked') + '> Agrupar</label>' : '') + '</div>';
    lista(filas(elementos, orden, AGRUPABLE.has(est.cat) && !est.plano), minimo);
  }

  function elegir(t) {
    est.cat = t && t !== est.cat ? t : null;     // pulsar la categoría marcada la desmarca
    est.orden = null; est.plano = false;
    history.pushState(null, '', direccion(est));
    pintar();
  }
  fil.onclick = ev => { const b = ev.target.closest('button'); if (b) elegir(b.dataset.t); };
  cont.onclick = ev => {
    const s = ev.target.closest('.stat');
    if (s) { elegir(s.dataset.t); fil.scrollIntoView({block: 'start'}); return; }
    if (ev.target.closest('a[href^="#/ficha/"]')) history.replaceState({n: cargadas, y: window.scrollY}, '');
  };
  cont.onchange = ev => {
    if (ev.target.id === 'ind-orden') est.orden = ev.target.value;
    else if (ev.target.id === 'ind-agrupar') est.plano = !ev.target.checked;
    else return;
    const id = ev.target.id;
    history.replaceState(null, '', direccion(est));
    pintar();
    document.getElementById(id).focus({preventScroll: true});
  };
  inp.addEventListener('input', () => { est.q = inp.value; history.replaceState(null, '', direccion(est)); pintar(); });
  pintar(guardado.n);
  if (guardado.y) window.scrollTo({top: guardado.y, behavior: 'instant'});
}
return {vista, salir};
})();
