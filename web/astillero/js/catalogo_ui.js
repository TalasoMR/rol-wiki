/* El catálogo en pantalla: buscador, recientes, pestañas de categorías y miniaturas.
   Es un elemento que se crea una vez y se mueve donde haga falta (así no se pierde lo escrito en el buscador al repintar el panel).
   Elegir una pieza lo resuelve quien lo usa, escuchando el clic en los botones con el atributo `atributo`. */
import {filtrar, meterReciente, limpiar} from './catalogo.js';
import {miniatura} from './miniaturas.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/* o = {clave: para guardar los recientes, atributo: 'data-…', items: [{tipo, nombre, fx, fz, pared}], categorias,
        archivo: tipo → pieza .glb, marcado: () => tipo que se está colocando} */
export function crearCatalogo(o) {
  const raiz = document.createElement('div'); raiz.className = 'cat';
  raiz.innerHTML = '<input type="text" class="cat-buscar" placeholder="Buscar por nombre…" aria-label="Buscar en el catálogo" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
    '<div class="cat-rec"></div><div class="cat-tabs" role="tablist"></div><div class="cat-rejilla"></div><div class="cat-pie"></div>';
  const [buscador, rec, tabs, rejilla, pie] = raiz.children;
  const por = new Map(o.items.map(i => [i.tipo, i])), almacen = 'ast_recientes_' + o.clave;
  let cat = 'todos', sugeridos = null, contexto = null, recientes = [];
  try { recientes = JSON.parse(localStorage.getItem(almacen) || '[]').filter(t => por.has(t)); } catch (e) { /* sin recientes */ }

  const boton = it => '<button type="button" class="cat-pieza" ' + o.atributo + '="' + it.tipo + '" title="' + esc(it.nombre) + ' (' + it.fx + '×' + it.fz + ' casillas' + (it.pared ? ', de pared' : '') + ')">' +
    '<span class="cat-mini"><img alt="" data-mini="' + o.archivo(it.tipo) + '"' + (it.pared ? ' data-pared="1"' : '') + '></span><span class="cat-nombre">' + esc(it.nombre) + '</span></button>';

  function imagenes(el) {
    el.querySelectorAll('img[data-mini]:not([src])').forEach(img => {
      miniatura(img.dataset.mini, !!img.dataset.pared).then(url => { if (url) img.src = url; });
    });
  }
  function marcar() {
    const m = o.marcado();
    raiz.querySelectorAll('[' + o.atributo + ']').forEach(b => { const on = b.getAttribute(o.atributo) === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function pintarRecientes() {
    rec.innerHTML = recientes.length ? '<span class="cat-titulo">Recientes</span><div class="cat-fila">' + recientes.map(t => boton(por.get(t))).join('') + '</div>' : '';
    imagenes(rec); marcar();
  }
  function pintarTabs() {
    const l = (sugeridos ? [['sug', '★ Sugeridos']] : []).concat([['todos', 'Todos']], o.categorias.map(c => [c[0], c[1]])), buscando = !!limpiar(buscador.value);
    tabs.innerHTML = l.map(([k, n]) => '<button type="button" role="tab" data-ct="' + k + '" aria-selected="' + (!buscando && k === cat) + '" class="' + (!buscando && k === cat ? 'on' : '') + '">' + esc(n) + '</button>').join('');
  }
  function pintarRejilla() {
    const texto = buscador.value, r = filtrar(o.items, o.categorias, {texto, cat, sugeridos});
    rejilla.innerHTML = r.map(boton).join('') || '<span class="apagado">No hay nada que se llame así.</span>';
    pie.innerHTML = !limpiar(texto) && cat === 'sug' ? '<button type="button" class="btn sec" data-ct="todos">Ver todos (' + o.items.length + ')</button>' : '';
    rejilla.scrollTop = 0;
    imagenes(rejilla); marcar();
  }
  const pintar = () => { pintarTabs(); pintarRejilla(); };

  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('[data-ct]'); if (!b) return;
    cat = b.dataset.ct; buscador.value = ''; pintar();
    const on = tabs.querySelector('.on'); if (on) tabs.scrollTo({left: on.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2});
  });
  buscador.addEventListener('input', ev => { ev.stopPropagation(); pintar(); });
  buscador.addEventListener('change', ev => ev.stopPropagation());
  buscador.addEventListener('keydown', ev => { if (ev.key === 'Enter') buscador.blur(); else if (ev.key === 'Escape') { buscador.value = ''; pintar(); } });

  pintarRecientes(); pintar();
  return {
    el: raiz,
    marcar,
    /* al cambiar de habitación (o de tipo) salen primero las piezas propias de ese tipo */
    contexto(id, lista) {
      if (id === contexto) return;
      contexto = id; sugeridos = lista && lista.length ? lista : null; cat = sugeridos ? 'sug' : 'todos'; buscador.value = '';
      pintar(); tabs.scrollLeft = 0;
    },
    usado(tipo) {
      if (!por.has(tipo)) return;
      recientes = meterReciente(recientes, tipo);
      try { localStorage.setItem(almacen, JSON.stringify(recientes)); } catch (e) { /* navegación privada */ }
      pintarRecientes();
    }
  };
}
