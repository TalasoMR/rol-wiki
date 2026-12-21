/* Dado d20: botón flotante y panel. Disponible en todas las pestañas.
   Dado.tirar({titulo, mod}) abre el panel y tira con ese modificador (lo usan las hojas de stats). */
window.Dado = (function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GUARDADO = 'historialDado';
const DIBUJO = '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon class="cara" points="50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5"/>' +
  '<path class="arista" d="M50,3 L50,26 M9,26.5 L50,26 L91,26.5 M50,26 L23,66 L77,66 Z M9,26.5 L23,66 L9,73.5 M91,26.5 L77,66 L91,73.5 M23,66 L50,97 L77,66"/></svg>';

/* entero del 1 al 20 sin sesgo, con el generador criptográfico del navegador */
function d20() {
  const limite = Math.floor(4294967296 / 20) * 20, b = new Uint32Array(1);
  do { crypto.getRandomValues(b); } while (b[0] >= limite);
  return b[0] % 20 + 1;
}
const entero = (v, defecto) => { const n = Math.trunc(Number(v)); return v !== '' && isFinite(n) ? n : defecto; };

let historial = [];
try { const h = JSON.parse(localStorage.getItem(GUARDADO)); if (Array.isArray(h)) historial = h.filter(x => x && Array.isArray(x.tiradas)).slice(0, 10); } catch (e) { /* sin historial */ }

const raiz = document.createElement('div');
raiz.innerHTML =
  '<button type="button" class="dado-boton" aria-label="Tirar el dado d20" aria-expanded="false">' + DIBUJO + '<b>20</b></button>' +
  '<section class="dado-panel" role="dialog" aria-label="Dado d20" hidden>' +
  '<div class="dado-cab"><h2>Dado d20</h2><button type="button" class="dado-cerrar" aria-label="Cerrar">✕</button></div>' +
  '<p class="dado-contexto" hidden><span></span> <button type="button" title="Tirar sin esta stat">✕</button></p>' +
  '<div class="dado-escena"><div class="dado-figura">' + DIBUJO + '<b>20</b></div></div>' +
  '<div class="dado-resultado" aria-live="polite"></div>' +
  '<div class="dado-opciones"><label>Modificador<input type="number" step="1" class="d-mod" value="0"></label>' +
  '<label>Dados<input type="number" min="1" max="20" step="1" class="d-num" value="1"></label>' +
  '<label>Modo<select class="d-modo"><option value="normal">Normal</option><option value="ventaja">Ventaja</option><option value="desventaja">Desventaja</option></select></label></div>' +
  '<button type="button" class="btn dado-tirar">Tirar</button>' +
  '<h3>Últimas tiradas</h3><ol class="dado-historial"></ol></section>';
document.body.append(...raiz.children);

const $ = s => document.querySelector(s);
const boton = $('.dado-boton'), panel = $('.dado-panel'), figura = $('.dado-figura'), numero = $('.dado-figura b');
const salida = $('.dado-resultado'), mod = $('.d-mod'), num = $('.d-num'), modo = $('.d-modo'), tirarBtn = $('.dado-tirar'), contexto = $('.dado-contexto');
let titulo = '', animando = null;

/* «14 + 3 = 17»; sin modificador, solo el número */
const cuenta = (t, m) => m ? t.dado + (m < 0 ? ' − ' : ' + ') + Math.abs(m) + ' = ' + (t.dado + m) : String(t.dado);
const clase = t => t.dado === 20 ? 'critico' : t.dado === 1 ? 'pifia' : '';
const descartado = t => t.otro === undefined ? '' : ' <s title="Dado descartado">' + t.otro + '</s>';

function pintarResultado(r) {
  if (r.tiradas.length === 1) {
    const t = r.tiradas[0];
    salida.innerHTML = '<div class="grande ' + clase(t) + '">' + esc(cuenta(t, r.mod)) + '</div>' +
      (t.otro === undefined ? '' : '<p>Dados: <b>' + t.dado + '</b>' + descartado(t) + ' · ' + esc(r.modo) + '</p>') +
      (t.dado === 20 ? '<p class="aviso-d critico">¡Crítico!</p>' : t.dado === 1 ? '<p class="aviso-d pifia">¡Pifia!</p>' : '');
  } else {
    salida.innerHTML = '<div class="varios">' + r.tiradas.map(t => '<span class="' + clase(t) + '">' + esc(cuenta(t, r.mod)) + descartado(t) + '</span>').join('') + '</div>';
  }
  numero.textContent = r.tiradas.length === 1 ? r.tiradas[0].dado : '×' + r.tiradas.length;
  figura.className = 'dado-figura ' + (r.tiradas.length === 1 ? clase(r.tiradas[0]) : '');
}
function pintarHistorial() {
  $('.dado-historial').innerHTML = historial.map(r => '<li>' + (r.titulo ? '<b>' + esc(r.titulo) + '</b> ' : '') +
    r.tiradas.map(t => '<span class="' + clase(t) + '">' + esc(cuenta(t, r.mod)) + descartado(t) + '</span>').join(', ') +
    (r.modo !== 'Normal' ? ' <small>(' + esc(r.modo.toLowerCase()) + ')</small>' : '') + '</li>').join('') || '<li class="apagado">Todavía no hay tiradas.</li>';
}

function lanzar() {
  const m = entero(mod.value, 0), n = Math.min(20, Math.max(1, entero(num.value, 1)));
  mod.value = m; num.value = n;
  const tiradas = Array.from({length: n}, () => {
    const a = d20();
    if (modo.value === 'normal') return {dado: a};
    const b = d20(), mejor = modo.value === 'ventaja' ? Math.max(a, b) : Math.min(a, b);
    return {dado: mejor, otro: mejor === a ? b : a};
  });
  const r = {titulo, mod: m, modo: modo.options[modo.selectedIndex].text, tiradas};
  historial = [r, ...historial].slice(0, 10);
  try { localStorage.setItem(GUARDADO, JSON.stringify(historial)); } catch (e) { /* sin guardar */ }

  clearInterval(animando);
  const terminar = () => { clearInterval(animando); animando = null; figura.classList.remove('girando'); tirarBtn.disabled = false; pintarResultado(r); pintarHistorial(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return terminar();
  tirarBtn.disabled = true; salida.innerHTML = '';
  figura.className = 'dado-figura girando';
  let pasos = 0;
  animando = setInterval(() => { numero.textContent = d20(); if (++pasos >= 10) terminar(); }, 75);
}

function ponerContexto(t) {
  titulo = t;
  contexto.hidden = !t;
  contexto.firstElementChild.textContent = t;
}
function abrir() { panel.hidden = false; boton.setAttribute('aria-expanded', 'true'); pintarHistorial(); }
function cerrar() {
  panel.hidden = true; boton.setAttribute('aria-expanded', 'false');
  if (titulo) { ponerContexto(''); mod.value = 0; }
}
boton.onclick = () => (panel.hidden ? abrir() : cerrar());
$('.dado-cerrar').onclick = cerrar;
contexto.querySelector('button').onclick = () => { ponerContexto(''); mod.value = 0; };
mod.oninput = () => ponerContexto('');          // si se cambia a mano, deja de ser la tirada de esa stat
tirarBtn.onclick = lanzar;
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !panel.hidden && !document.querySelector('dialog[open]')) cerrar(); });
pintarHistorial();

return {
  d20,
  tirar(opciones) {
    abrir(); panel.scrollTop = 0;
    ponerContexto(opciones.titulo || '');
    mod.value = entero(opciones.mod, 0); num.value = 1;
    lanzar();
  }
};
})();
