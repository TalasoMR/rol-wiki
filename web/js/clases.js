/* Clase de rol de cada personaje: la del documento del Drive (data/clases.json) y, por encima, la puesta con el lápiz (correcciones «clase~»). */
(function () {
'use strict';
const W = () => window.Wiki;

/* pone e.clase (texto) y e.claseDuda en cada personaje; devuelve los avisos de clases que han cambiado desde que se corrigieron */
function aplicar(D, datos, cambios) {
  const doc = (datos && datos.clases) || {}, avisos = [], mano = new Map(cambios.map(c => [c.id, c]));
  for (const e of Object.values(D.ent)) {
    if (e.tipo !== 'personaje' && e.tipo !== 'dios') continue;
    const d = doc[e.id], c = mano.get(e.id);
    e.claseDoc = d ? d.clase : '';
    e.clase = c ? c.clase : e.claseDoc;
    e.claseDuda = c ? false : !!(d && d.duda);
    if (c && c.antes !== e.claseDoc) avisos.push({op: 'pert', etiqueta: 'Clase de ' + e.nombre, nuevo: c.clase || 'sin clase', ahora: e.claseDoc || 'sin clase'});
  }
  /* lo dudoso del documento, a «Por revisar» (salvo lo que ya se ha fijado a mano) */
  const items = ((datos && datos.revisar) || []).filter(r => D.ent[r.persona] && !mano.has(r.persona)).map((r, k) => ({
    id: 'cl' + k, origen: 'clase', dato: D.ent[r.persona].nombre, detalle: D.ent[r.persona].nombre + ': ' + r.detalle, campos: {}, m: {k: 'clase-rev~' + r.persona + '~' + k, t: 'rev', e: 'Clase de ' + D.ent[r.persona].nombre, h: '', actual: r.detalle}
  }));
  return {avisos, items};
}
const texto = e => e && e.clase ? e.clase + (e.claseDuda ? ' (?)' : '') : '';
const chip = e => texto(e) ? '<span class="chip chip-clase">⚔ ' + W().esc(texto(e)) + '</span>' : '';

function dialogo(id) {
  const e = W().D.ent[id];
  const usadas = [...new Set(Object.values(W().D.ent).flatMap(x => x.clase ? x.clase.split(/[,/]/).map(s => s.trim()) : []))].filter(s => s && s.length < 30).sort((a, b) => a.localeCompare(b, 'es'));
  const d = window.Editables.nucleo.dialogo('<h2>Clase de ' + W().esc(e.nombre) + '</h2><label>Clase (varias separadas por comas)<input name="clase" maxlength="120" autocomplete="off" value="' + W().esc(e.clase || '') + '"></label>' +
    '<p class="apagado">Déjalo vacío para quitar la clase. Toca una para añadirla:</p><div class="cl-sug">' + usadas.map(c => '<button type="button" class="btn sec" data-c="' + W().esc(c) + '">' + W().esc(c) + '</button>').join('') + '</div>' +
    '<label>Motivo (opcional)<input name="motivo" maxlength="200" autocomplete="off"></label><div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
      const v = f.clase.value.split(',').map(s => s.trim()).filter(Boolean).join(', ');
      if (v !== (e.clase || '') || e.claseDuda) window.Correcciones.guardarClase(id, v, e.nombre, e.clase || '', e.claseDoc || '', f.motivo.value.trim());
    });
  d.querySelectorAll('[data-c]').forEach(b => { b.onclick = () => {
    const i = d.querySelector('[name="clase"]'), l = i.value.split(',').map(s => s.trim()).filter(Boolean);
    if (!l.some(x => x.toLowerCase() === b.dataset.c.toLowerCase())) l.push(b.dataset.c);
    i.value = l.join(', ');
  }; });
}
window.Clases = {aplicar, chip, texto, dialogo};
})();
