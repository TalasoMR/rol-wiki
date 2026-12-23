/* Habitantes de Nuevo Cuernoburgo: grupos, contento y su panel. Datos: documento `reino/habitantes`
   {grupos: {id: {nombre, cantidad, icono, color, aspecto, contento, nota, orden}}, historial: [{fecha, quien, id, grupo, campo, de, a}]} */

export const ASPECTOS = {humano: 'Humanos', tiefling: 'Tieflings (piel rojiza y cuernos)', elfo: 'Elfos (orejas puntiagudas)', enano: 'Enanos (bajos y con barba)', orco: 'Orcos (verdes y grandes)', goblin: 'Goblins (verdes y pequeños)'};
export const ICONOS = ['🧑', '👨‍🌾', '😈', '🧝', '🧔', '👹', '👺', '⚒', '🛡', '⚔', '📚', '🙏', '💰', '⛵', '🐾', '👑', '🧙', '👶'];
export const COLORES = ['#3d6a8c', '#b4484a', '#4f8a45', '#c99a2e', '#7a4f8f', '#2f8c84', '#b86b2b', '#8c3b5e'];
export const MAX_GRUPOS = 24, MAX_CANTIDAD = 100000, MAX_HISTORIAL = 150;

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = n => Number(n).toLocaleString('es-ES');
export const entero = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
export const lista = grupos => Object.entries(grupos).map(([id, g]) => Object.assign({id}, g)).sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.id.localeCompare(b.id));
export const total = grupos => Object.values(grupos).reduce((s, g) => s + (g.cantidad || 0), 0);
/* media ponderada por habitantes; null si no hay nadie */
export function contentoGlobal(grupos) {
  const n = total(grupos);
  return n ? Math.round(Object.values(grupos).reduce((s, g) => s + (g.contento || 0) * (g.cantidad || 0), 0) / n) : null;
}
export const cara = v => v == null ? '—' : v < 20 ? '😡' : v < 40 ? '🙁' : v < 60 ? '😐' : v < 80 ? '🙂' : '😄';
export const tono = v => v == null ? '#8a7a5a' : 'hsl(' + Math.round(v * 1.2) + ' 62% 38%)';
export const animo = v => v == null ? 'sin habitantes' : v < 20 ? 'muy descontentos' : v < 40 ? 'descontentos' : v < 60 ? 'ni bien ni mal' : v < 80 ? 'contentos' : 'muy contentos';
export const aspectoDe = nombre => Object.keys(ASPECTOS).find(a => a !== 'humano' && String(nombre).toLowerCase().includes(a.slice(0, 4))) || 'humano';

/* ---------- panel ---------- */
const opciones = (l, v) => l.map(([k, t]) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
export function cabeceraHab(grupos, capacidad) {
  const n = total(grupos), v = contentoGlobal(grupos);
  return '<div class="hab-resumen"><div><span>Habitantes / Capacidad</span><b>' + num(n) + ' / ' + num(capacidad) + '</b></div>' +
    '<div><span>Contento global</span><b style="color:' + tono(v) + '">' + cara(v) + (v == null ? '' : ' ' + v) + '</b><small>' + animo(v) + '</small></div></div>' +
    (n > capacidad ? '<p class="chico aviso">⚠ Hay ' + num(n - capacidad) + ' habitantes más de los que caben en las viviendas.</p>' : '');
}
const barra = v => '<div class="hab-barra"><i style="width:' + v + '%;background:' + tono(v) + '"></i></div>';
export function tarjetaGrupo(g, editor) {
  if (!editor) return '<li class="hab" data-g="' + esc(g.id) + '" style="border-left-color:' + esc(g.color) + '">' +
    '<div class="hab-fila"><span class="hab-ico">' + esc(g.icono) + '</span><b class="hab-nombre">' + esc(g.nombre) + '</b><b>' + num(g.cantidad) + '</b></div>' +
    '<div class="hab-fila"><span class="hab-cara">' + cara(g.contento) + '</span>' + barra(g.contento) + '<b style="color:' + tono(g.contento) + '">' + g.contento + '</b></div>' +
    (g.nota ? '<p class="chico">' + esc(g.nota) + '</p>' : '') + '</li>';
  return '<li class="hab" data-g="' + esc(g.id) + '" style="border-left-color:' + esc(g.color) + '">' +
    '<div class="hab-fila"><select data-c="icono" aria-label="Icono">' + opciones((ICONOS.includes(g.icono) ? ICONOS : [g.icono, ...ICONOS]).map(i => [i, i]), g.icono) + '</select>' +
    '<input class="hab-nombre" data-c="nombre" maxlength="40" value="' + esc(g.nombre) + '" aria-label="Nombre del grupo">' +
    '<input type="color" data-c="color" value="' + esc(g.color) + '" aria-label="Color"><button type="button" class="rojo" data-h="quitar" title="Quitar grupo" aria-label="Quitar grupo">🗑</button></div>' +
    '<div class="hab-fila"><button type="button" data-h="menos" aria-label="Uno menos">−</button><input type="number" data-c="cantidad" min="0" max="' + MAX_CANTIDAD + '" value="' + g.cantidad + '" aria-label="Cantidad">' +
    '<button type="button" data-h="mas" aria-label="Uno más">+</button><select data-c="aspecto" aria-label="Aspecto en el pueblo">' + opciones(Object.entries(ASPECTOS), g.aspecto) + '</select></div>' +
    '<div class="hab-fila"><span class="hab-cara">' + cara(g.contento) + '</span><input type="range" data-c="contento" min="0" max="100" value="' + g.contento + '" aria-label="Contento" style="accent-color:' + tono(g.contento) + '">' +
    '<b class="hab-valor" style="color:' + tono(g.contento) + '">' + g.contento + '</b></div>' +
    '<input class="hab-nota" data-c="nota" maxlength="300" value="' + esc(g.nota) + '" placeholder="Nota: el motivo (opcional)" aria-label="Nota"></li>';
}
const CAMPOS = {cantidad: 'la cantidad', contento: 'el contento', nombre: 'el nombre', nota: 'la nota', icono: 'el icono', color: 'el color', aspecto: 'el aspecto'};
function linea(h) {
  const quien = '<b>' + esc(h.quien || 'Alguien') + '</b> ', grupo = '«' + esc(h.grupo) + '»';
  if (h.campo === 'alta') return quien + 'creó el grupo ' + grupo;
  if (h.campo === 'baja') return quien + 'quitó el grupo ' + grupo + (h.de != null ? ' (' + num(h.de) + ')' : '');
  const valores = ['cantidad', 'contento', 'nombre'].includes(h.campo) ? ': ' + esc(h.de) + ' → ' + esc(h.a) : h.campo === 'nota' ? ': ' + (h.a ? esc(h.a) : 'vacía') : '';
  return quien + 'cambió ' + (CAMPOS[h.campo] || esc(h.campo)) + ' de ' + grupo + valores;
}
export function panelHabitantes(doc, capacidad, editor, verHist) {
  const l = lista(doc.grupos);
  const hist = verHist ? (doc.historial || []).slice().reverse() : [];
  return '<div class="cab"><h2>👥 Habitantes</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<div id="hab-cab">' + cabeceraHab(doc.grupos, capacidad) + '</div>' +
    '<ul class="habs">' + (l.map(g => tarjetaGrupo(g, editor)).join('') || '<li class="chico">Todavía no hay grupos.</li>') + '</ul>' +
    '<div class="fila">' + (editor && l.length < MAX_GRUPOS ? '<button type="button" data-h="nuevo">＋ Añadir grupo</button>' : '') +
    '<button type="button" data-h="historial" class="' + (verHist ? 'on' : '') + '">📜 Historial</button></div>' +
    (verHist ? (hist.length ? '<ul class="hist">' + hist.map(h => '<li><span>' + linea(h) + '<small>' + new Date(h.fecha).toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) + '</small></span></li>').join('') + '</ul>'
      : '<p class="chico">Todavía no hay cambios apuntados.</p>') : '');
}

/* ---------- cambios ---------- */
/* un cambio es {id, antes, despues}: sin `antes` se crea el grupo, sin `despues` se quita; si no, solo los campos que cambian */
export function aplicar(grupos, c) {
  if (!c.despues) delete grupos[c.id];
  else if (!c.antes) grupos[c.id] = Object.assign({}, c.despues);
  else if (grupos[c.id]) Object.assign(grupos[c.id], c.despues);
}
export const inverso = c => ({id: c.id, antes: c.despues, despues: c.antes});
/* ¿sigue el grupo como estaba cuando se hizo el cambio? */
export function cuadra(grupos, c) {
  const g = grupos[c.id];
  if (!c.antes) return !g;
  return !!g && Object.entries(c.despues ? c.antes : {}).every(([k, v]) => g[k] === v);
}
/* apunta el cambio; seguidos de la misma persona sobre el mismo dato (2 min) se juntan en una línea */
export function apuntar(historial, c, grupos, quien, fecha) {
  const h = historial.slice();
  if (!c.antes || !c.despues) h.push({fecha, quien, id: c.id, grupo: (c.despues || c.antes).nombre, campo: c.antes ? 'baja' : 'alta', de: c.antes ? c.antes.cantidad : null, a: null});
  else for (const campo of Object.keys(c.despues)) {
    const u = h[h.length - 1], grupo = c.despues.nombre || (grupos[c.id] || {}).nombre || '';
    if (u && u.id === c.id && u.campo === campo && u.quien === quien && fecha - u.fecha < 120000) {
      h.pop();
      if (u.de !== c.despues[campo]) h.push({...u, fecha, a: c.despues[campo], grupo});
    } else h.push({fecha, quien, id: c.id, grupo, campo, de: c.antes[campo], a: c.despues[campo]});
  }
  return h.slice(-MAX_HISTORIAL);
}
