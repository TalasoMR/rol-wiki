/* Apuntes: la barrita de buscar y reemplazar dentro del documento (Ctrl/Cmd+F y Ctrl+H), como la de Google Docs.
   El buscar en sí está en el editor (ApuntesEditor.busqueda); aquí va la pantalla y el teclado. Lo usa apuntes.js. */
window.ApuntesBuscar = (function () {
'use strict';
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const opciones = {exacto: false, palabra: false};        // se recuerdan al cambiar de documento

/* ed: editor de Tiptap; editable: si se puede reemplazar */
function crear(ed, editable) {
  const B = window.ApuntesEditor.busqueda, vv = window.visualViewport;
  let caja = null, conReemplazo = false, ancla = null, reemplazado = false, ultimoFoco = null;
  const $ = s => caja.querySelector(s);

  function montar() {
    caja = document.createElement('div'); caja.className = 'ap-bus'; caja.setAttribute('role', 'search');
    caja.innerHTML = '<div class="ap-bus-fila"><input type="text" class="ap-bus-q" placeholder="Buscar en el documento" aria-label="Buscar en el documento" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
      '<span class="ap-bus-n" aria-live="polite"></span>' +
      '<button type="button" data-b="ant" title="Anterior (Mayús+Enter)" aria-label="Anterior">↑</button><button type="button" data-b="sig" title="Siguiente (Enter)" aria-label="Siguiente">↓</button>' +
      '<button type="button" data-b="cerrar" title="Cerrar (Esc)" aria-label="Cerrar">✕</button></div>' +
      '<div class="ap-bus-fila ap-bus-ops"><label><input type="checkbox" data-o="exacto"> Mayúsculas y tildes</label><label><input type="checkbox" data-o="palabra"> Palabra completa</label>' +
      (editable ? '<button type="button" data-b="mas" class="ap-bus-mas"></button>' : '') + '</div>' +
      (editable ? '<div class="ap-bus-fila ap-bus-rep"><input type="text" class="ap-bus-r" placeholder="Reemplazar por" aria-label="Reemplazar por" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<button type="button" data-b="uno">Reemplazar</button><button type="button" data-b="todos">Todas</button></div><p class="ap-bus-aviso"></p>' : '');
    caja.querySelectorAll('[data-o]').forEach(c => { c.checked = opciones[c.dataset.o]; });
    document.body.appendChild(caja);
    caja.addEventListener('input', ev => {
      reemplazado = false; decir('');
      if (ev.target.classList.contains('ap-bus-q')) buscar(ancla);
    });
    caja.addEventListener('change', ev => { const o = ev.target.dataset.o; if (o) { opciones[o] = ev.target.checked; buscar(ancla); } });
    caja.addEventListener('click', ev => {
      const b = ev.target.closest('[data-b]'); if (!b) return;
      const k = b.dataset.b;
      if (k === 'ant') ir(-1); else if (k === 'sig') ir(1); else if (k === 'cerrar') cerrar();
      else if (k === 'mas') { verReemplazo(!conReemplazo); if (conReemplazo) $('.ap-bus-r').focus(); }
      else if (k === 'uno') reemplazar(); else if (k === 'todos') reemplazarTodas();
    });
    /* los botones no quitan el foco del campo (en el móvil el teclado no parpadea) */
    caja.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) ev.preventDefault(); });
    caja.addEventListener('focusin', ev => { if (ev.target.matches('input[type=text]')) ultimoFoco = ev.target; });
  }
  function verReemplazo(si) {
    conReemplazo = editable && si;
    if (!editable) return;
    caja.classList.toggle('con-rep', conReemplazo);
    $('.ap-bus-mas').textContent = conReemplazo ? 'Reemplazar ▴' : 'Reemplazar ▾';
    colocar();
  }
  const decir = t => { const p = caja && $('.ap-bus-aviso'); if (p) p.textContent = t; };

  /* sitio encima del texto mientras está abierta, para que no tape las primeras líneas */
  let margen = 0;
  function hueco(px) {
    if (ed.isDestroyed || px === margen) return;
    const zona = ed.view.dom.parentElement, bajado = zona.getBoundingClientRect().top < 0, antes = ed.view.dom.getBoundingClientRect().top;
    margen = px; zona.style.paddingTop = px ? px + 'px' : '';
    if (bajado) window.scrollBy({top: ed.view.dom.getBoundingClientRect().top - antes, behavior: 'instant'});      // lo que se estaba leyendo no se mueve
  }
  /* arriba a la derecha del editor, bajo la cabecera y la barra de formato */
  function colocar() {
    if (!caja) return;
    const zona = ed.view.dom.closest('.ap-doc'); if (!zona) return;
    const r = zona.getBoundingClientRect(), cab = document.querySelector('.cabecera'), barra = document.getElementById('ap-herr');
    let arriba = Math.max(cab ? cab.getBoundingClientRect().bottom : 0, vv ? vv.offsetTop : 0);
    if (barra && !barra.hidden && !barra.classList.contains('ap-flotante')) arriba = Math.max(arriba, barra.getBoundingClientRect().bottom);
    const movil = matchMedia('(max-width:820px)').matches;
    caja.style.top = (arriba + 6) + 'px';
    caja.style.right = movil ? '6px' : Math.max(6, innerWidth - r.right + 10) + 'px';
    caja.style.left = movil ? '6px' : 'auto';
    hueco(caja.offsetHeight + 8);
  }
  /* lleva la coincidencia actual a la parte visible (debajo de la barrita y por encima del teclado) */
  function mostrar() {
    const el = ed.view.dom.querySelector('.ap-hit-actual'); if (!el || !caja) return;
    colocar();
    const r = el.getBoundingClientRect(), tope = caja.getBoundingClientRect().bottom + 8, fondo = (vv ? vv.offsetTop + vv.height : innerHeight) - 24;
    if (r.top < tope || r.bottom > fondo) window.scrollBy({top: r.top - tope - Math.max(0, (fondo - tope) * 0.3), behavior: 'instant'});
  }
  function contar() {
    if (!caja) return;
    const q = $('.ap-bus-q').value, s = B.estado(ed), n = $('.ap-bus-n');
    n.textContent = !q ? '' : s.total ? (s.actual + 1) + ' de ' + s.total : '0 de 0';
    n.classList.toggle('nada', !!q && !s.total);
    caja.querySelectorAll('[data-b=ant],[data-b=sig]').forEach(b => { b.disabled = !s.total; });
    if (editable) { $('[data-b=uno]').disabled = !s.total || s.mencion; $('[data-b=todos]').disabled = !s.reemplazables; }
  }
  function buscar(desde) { B.buscar(ed, $('.ap-bus-q').value, opciones, desde); contar(); mostrar(); }
  function ir(salto) { B.ir(ed, salto); ancla = B.posicionActual(ed); contar(); mostrar(); }
  function reemplazar() {
    const s = B.estado(ed);
    if (s.mencion) return decir('Las menciones (@) no se reemplazan.');
    if (B.reemplazar(ed, $('.ap-bus-r').value)) { reemplazado = true; ancla = B.posicionActual(ed); contar(); decir('Reemplazada. Ctrl+Z la deshace.'); mostrar(); }   // el aviso primero: hace la barrita más alta
  }
  function reemplazarTodas() {
    const s = B.estado(ed), fuera = s.total - s.reemplazables, n = B.reemplazarTodas(ed, $('.ap-bus-r').value);
    if (!n) return;
    reemplazado = true; contar();
    decir((n === 1 ? '1 reemplazada' : n + ' reemplazadas') + (fuera ? ' (' + fuera + (fuera === 1 ? ' mención se deja' : ' menciones se dejan') + ' igual)' : '') + '. Ctrl+Z las deshace.');
  }

  function abrir(reemplazo) {
    const sel = ed.state.selection;
    let elegido = sel.empty ? '' : ed.state.doc.textBetween(sel.from, sel.to, '\n');
    if (elegido.includes('\n') || elegido.length > 100) elegido = '';
    const nueva = !caja;
    if (nueva) { montar(); ancla = sel.from; ultimoFoco = null; reemplazado = false; }
    const q = $('.ap-bus-q');
    if (elegido && document.activeElement !== q) { q.value = elegido; ancla = sel.from; }
    if (nueva || reemplazo) verReemplazo(!!reemplazo);
    colocar();
    const campo = reemplazo && editable && q.value ? $('.ap-bus-r') : q;
    campo.focus(); campo.select();
    if (q.value) buscar(ancla); else contar();
  }
  function cerrar() {
    if (!caja) return;
    const dentro = caja.contains(document.activeElement);
    caja.remove(); caja = null; hueco(0);
    if (!ed.isDestroyed) { B.cerrar(ed); if (dentro && !matchMedia('(pointer:coarse)').matches) ed.view.dom.focus({preventScroll: true}); }
  }

  /* ---- teclado (en la fase de captura, para llegar antes que el navegador y que el editor) ---- */
  const visible = () => !ed.isDestroyed && ed.view.dom.offsetParent !== null && !document.querySelector('dialog[open]');
  function tecla(ev) {
    if (!visible()) return;
    const k = ev.key.toLowerCase(), mod = MAC ? ev.metaKey : ev.ctrlKey;
    const parar = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (mod && !ev.altKey && !ev.shiftKey && k === 'f') { parar(); abrir(false); return; }
    if (editable && !ev.altKey && ((ev.ctrlKey && !ev.shiftKey && k === 'h') || (MAC && ev.metaKey && ev.shiftKey && k === 'h'))) { parar(); abrir(true); return; }
    if (!caja) return;
    const enCaja = caja.contains(ev.target), enEditor = ed.view.dom.contains(ev.target);
    if (ev.key === 'Escape' && (enCaja || (enEditor && !document.querySelector('.ap-menciones')))) { parar(); cerrar(); return; }
    if (!enCaja) return;
    const campo = ev.target.matches('input[type=text]');
    if (ev.key === 'Enter' && campo && !ev.isComposing) { parar(); if (ev.target.classList.contains('ap-bus-r')) reemplazar(); else ir(ev.shiftKey ? -1 : 1); }
    else if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && campo) { parar(); ir(ev.key === 'ArrowUp' ? -1 : 1); }
    else if (mod && reemplazado && (k === 'z' || k === 'y')) {       // justo después de reemplazar, deshace en el documento y no en el campo
      parar(); if (k === 'y' || ev.shiftKey) ed.commands.redo(); else ed.commands.undo(); contar(); decir('');
    }
  }
  addEventListener('keydown', tecla, true);
  const alMover = () => colocar();
  addEventListener('scroll', alMover, true); addEventListener('resize', alMover);
  if (vv) { vv.addEventListener('resize', alMover); vv.addEventListener('scroll', alMover); }
  ed.on('transaction', contar);                            // el texto puede cambiar mientras está abierta (tú o los demás)

  return {
    abrir, cerrar,
    destruir() {
      cerrar();
      removeEventListener('keydown', tecla, true); removeEventListener('scroll', alMover, true); removeEventListener('resize', alMover);
      if (vv) { vv.removeEventListener('resize', alMover); vv.removeEventListener('scroll', alMover); }
    }
  };
}
return {crear};
})();
