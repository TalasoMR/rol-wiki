/* Un solo retrato por personaje. Manda lo subido desde la web sobre el del Drive, y vale para toda la web.
   Va en la capa de correcciones: «retrato~<clave>» (la imagen) y «retratox~<clave>» (quitado; va a la papelera).
   La clave es el id de la ficha, o «pj-<id>» para quien solo existe en «Nuestras tripulaciones».
   Las fotos que se subieron a un cartel antes de esto cuentan como retrato mientras nadie toque el retrato. */
window.Retratos = (function () {
'use strict';
const LADO = 480;                                   // píxeles del retrato guardado (cuadrado)
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const esPersona = e => e && (e.tipo === 'personaje' || e.tipo === 'dios');

let puestos = new Map(), quitados = new Set(), legado = new Set(), fichas = {};

/* pone en cada ficha de D.ent el retrato que toca; «carteles» es data/carteles.json (para saber de quién es cada cartel) */
function aplicar(D, carteles) {
  const R = window.Correcciones.retratos();
  fichas = D.ent;
  const personaDe = new Map(((carteles && carteles.carteles) || []).map(c => [c.id, c.personaje]));
  puestos = new Map(); legado = new Set(); quitados = R.quitados;
  for (const c of R.cartel) {
    const id = c.personaje || personaDe.get(c.id) || (D.ent[c.id] && c.id);
    if (!id) continue;
    legado.add(id);
    if (!R.tocadas.has(id)) puestos.set(id, {foto: c.foto, nombre: c.nombre});
  }
  for (const [k, v] of R.web) puestos.set(k, v);
  /* una ficha que ha cambiado de id (las creadas desde los apuntes) se reconoce por el nombre */
  const porNombre = new Map(Object.values(D.ent).filter(esPersona).map(e => [norm(e.nombre), e.id]));
  for (const [k, v] of [...puestos]) {
    if (D.ent[k] || k.startsWith('pj-')) continue;
    const id = porNombre.get(norm(v.nombre));
    if (id && !puestos.has(id)) puestos.set(id, v);
  }
  for (const e of Object.values(D.ent)) {
    if (!esPersona(e)) continue;
    if (!('retratoDrive' in e)) e.retratoDrive = e.retrato || null;
    const p = puestos.get(e.id);
    e.retratoQuitado = quitados.has(e.id);
    e.retratoWeb = !!p && !e.retratoQuitado;
    e.retrato = e.retratoQuitado ? null : p ? p.foto : e.retratoDrive;
  }
}
/* retrato de una clave («pj-…» o id de ficha); vacío si no tiene */
function de(clave) {
  if (quitados.has(clave)) return '';
  if (fichas[clave]) return fichas[clave].retrato || '';
  const p = puestos.get(clave);
  return p ? p.foto : '';
}

/* ---------- botón sobre la imagen (solo editores) ---------- */
function marco(clave, nombre, imagen) {
  if (!window.Correcciones.esEditor()) return imagen;
  const hay = !!de(clave);
  return '<span class="retrato-caja">' + imagen + '<button type="button" class="retrato-btn" data-retrato="' + esc(clave) + '" data-nombre="' + esc(nombre) + '" title="' + (hay ? 'Cambiar o quitar el retrato' : 'Subir retrato') + '" aria-label="' + (hay ? 'Cambiar el retrato de ' : 'Subir el retrato de ') + esc(nombre) + '">📷</button></span>';
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-retrato]');
  if (!b || !window.Correcciones.esEditor()) return;
  ev.preventDefault(); ev.stopPropagation();
  editar(b.dataset.retrato, b.dataset.nombre);
}, true);

/* ---------- menú ---------- */
const dialogo = (h, f) => window.Editables.nucleo.dialogo(h, f);

function editar(clave, nombre) {
  const e = fichas[clave], actual = de(clave), C = window.Correcciones;
  const drive = e && e.retratoDrive, cambiado = !!e && (e.retratoWeb || e.retratoQuitado);
  const d = dialogo('<h2>Retrato de ' + esc(nombre) + '</h2>' +
    (actual ? '<img class="retrato-previa" src="' + esc(actual) + '" alt="">' : '<p class="apagado">Todavía no tiene retrato.</p>') +
    '<p class="apagado">Es el mismo en toda la web: ficha, buscador, menú, cartel, inventario y tablero.</p><div class="pie-form columna">' +
    '<label class="btn">⬆ ' + (actual ? 'Cambiar por otra imagen' : 'Subir imagen') + '<input type="file" accept="image/*" hidden></label>' +
    (actual ? '<button type="button" class="btn sec" data-op="encuadrar">✂ Volver a encuadrar</button>' : '') +
    (drive && cambiado ? '<button type="button" class="btn sec" data-op="drive">↺ Volver al del Drive</button>' : '') +
    (actual ? '<button type="button" class="btn peligro" data-op="quitar">🗑 Quitar el retrato</button>' : '') +
    '<button data-cerrar class="btn sec">Cancelar</button></div>');
  const nuevo = origen => recortar(origen).then(foto => { if (foto) C.guardarRetrato(clave, nombre, foto, actual); }, err => alert(err.message));
  d.querySelector('input[type=file]').onchange = ev => { const a = ev.target.files[0]; if (a) { d.close(); nuevo(a); } };
  d.querySelectorAll('[data-op]').forEach(b => { b.onclick = () => {
    d.close();
    if (b.dataset.op === 'encuadrar') nuevo(actual);
    else if (b.dataset.op === 'drive') C.retratoDelDrive(clave, nombre, actual, legado.has(clave));
    else C.quitarRetrato(clave, nombre, actual);
  }; });
}

/* ---------- recorte cuadrado: arrastrar para mover; deslizador, rueda o pellizco para acercar ---------- */
function cargarImagen(origen) {
  return new Promise((ok, mal) => {
    const url = typeof origen === 'string' ? origen : URL.createObjectURL(origen), i = new Image();
    i.onload = () => { if (url !== origen) URL.revokeObjectURL(url); ok(i); };
    i.onerror = () => { if (url !== origen) URL.revokeObjectURL(url); mal(new Error('Ese archivo no es una imagen.')); };
    i.src = url;
  });
}
/* devuelve la imagen recortada (data URL) o null si se cancela */
async function recortar(origen) {
  const img = await cargarImagen(origen);
  return new Promise(ok => {
    let hecho = null;
    const d = dialogo('<h2>Encuadrar el retrato</h2><p class="apagado">Arrastra la imagen y acerca hasta que quede bien. El círculo es lo que se ve en los iconos pequeños.</p>' +
      '<div class="recorte"><canvas width="' + LADO + '" height="' + LADO + '"></canvas><span></span></div>' +
      '<label>Acercar<input type="range" min="1" max="6" step="0.01" value="1"></label>' +
      '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Usar este recorte</button></div>',
      () => { hecho = cv.toDataURL('image/jpeg', .84); });
    const cv = d.querySelector('canvas'), x = cv.getContext('2d'), rango = d.querySelector('input[type=range]');
    const base = Math.max(LADO / img.width, LADO / img.height);       // con zoom 1 la imagen cubre el cuadrado
    let zoom = 1, cx = img.width / 2, cy = img.height * .4;            // las caras suelen estar algo por encima del centro
    function pintar() {
      const lado = LADO / (base * zoom);
      cx = Math.min(img.width - lado / 2, Math.max(lado / 2, cx)); cy = Math.min(img.height - lado / 2, Math.max(lado / 2, cy));
      x.fillStyle = '#e8d6a8'; x.fillRect(0, 0, LADO, LADO);
      x.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, LADO, LADO);
    }
    const acercar = z => { zoom = Math.min(6, Math.max(1, z)); rango.value = zoom; pintar(); };
    rango.oninput = () => acercar(Number(rango.value));
    cv.addEventListener('wheel', ev => { ev.preventDefault(); acercar(zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1)); }, {passive: false});
    const dedos = new Map();
    const separacion = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    cv.addEventListener('pointerdown', ev => { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* puntero sintético */ } dedos.set(ev.pointerId, {x: ev.clientX, y: ev.clientY}); });
    cv.addEventListener('pointermove', ev => {
      const antes = dedos.get(ev.pointerId); if (!antes) return;
      const d0 = dedos.size === 2 ? separacion() : 0;
      dedos.set(ev.pointerId, {x: ev.clientX, y: ev.clientY});
      if (d0) return acercar(zoom * separacion() / d0);
      const k = LADO / cv.getBoundingClientRect().width / (base * zoom);
      cx -= (ev.clientX - antes.x) * k; cy -= (ev.clientY - antes.y) * k; pintar();
    });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, ev => dedos.delete(ev.pointerId));
    d.addEventListener('close', () => ok(hecho));
    pintar();
  });
}
return {aplicar, de, marco, editar, recortar};
})();
