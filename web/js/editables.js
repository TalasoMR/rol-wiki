/* Inventarios y tripulaciones: datos editables compartidos en Firestore, en tiempo real.
   No tienen nada que ver con web/data: /actualizar-wiki no los toca. */
window.Editables = (function () {
'use strict';
const VER = '13.5.1', CDN = 'https://www.gstatic.com/firebasejs/' + VER + '/';
const INVENTARIOS = [['talaso', 'Talaso'], ['dasu', 'Dasu'], ['dago', 'Dago'], ['jassy', 'Jassy']];
const TRIPULACIONES = [['talaso', 'Revolucionarios de las Sombras'], ['dasu', 'Reino de Cuernoburgo'],
  ['dago', 'Sonrisa Dorada'], ['jassy', 'Tripulación del Sol']];
const COLECCIONES = ['inventarios', 'objetos', 'tripulaciones', 'personajes'];
const PLANTILLA = () => ({
  cols: [{id: 'c1', n: 'Valor'}, {id: 'c2', n: 'Bonus'}, {id: 'c3', n: 'Total'}],
  filas: ['Vida', 'Daño', 'Evasión', 'Iniciativa'].map((n, i) => ({id: 'f' + (i + 1), n})),
  celdas: {}
});

let F = null, db = null, auth = null, conectando = null;
const S = {usuario: null, editor: false, datos: {}, listas: new Set(), error: ''};
let vista = null;                 // {pintar, actualizar, salir}
let pendientes = [];              // guardados de notas aún sin enviar

const W = () => window.Wiki;
const esc = s => W().esc(s);
const norm = s => W().norm(s);
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const $ = (sel, raiz) => (raiz || document).querySelector(sel);

/* ================= conexión ================= */
function conectar() {
  if (conectando) return conectando;
  conectando = (async () => {
    const [a, au, fs] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
    F = Object.assign({}, au, fs);
    const app = a.initializeApp(window.FIREBASE_CONFIG);
    db = F.getFirestore(app); auth = F.getAuth(app);
    // solo para pruebas en este ordenador, con el emulador de Firebase
    if (location.hostname === '127.0.0.1' && localStorage.getItem('emulador')) {
      F.connectFirestoreEmulator(db, '127.0.0.1', 8089);
      F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
      window.__emu = {F, auth};
    }
    for (const c of COLECCIONES) {
      S.datos[c] = new Map();
      F.onSnapshot(F.collection(db, c), snap => {
        S.datos[c] = new Map(snap.docs.map(d => [d.id, d.data()]));
        S.listas.add(c);
        if (vista) vista.actualizar();
      }, e => fallo(e));
    }
    F.onAuthStateChanged(auth, async u => {
      S.usuario = u; S.editor = false;
      if (u) {
        try { await F.getDocFromServer(F.doc(db, 'permisos', 'yo')); S.editor = true; }
        catch (e) { if (e.code !== 'permission-denied') fallo(e); }
      }
      if (S.editor) cargaInicial().then(repartoInicial).catch(fallo);
      if (vista) vista.pintar();
    });
  })().catch(e => { conectando = null; throw e; });
  return conectando;
}
function fallo(e) {
  console.warn(e);
  aviso(e && e.code === 'permission-denied' ? 'Tu cuenta no tiene permiso para cambiar esto.' : 'No se ha podido guardar o leer: ' + (e.code || e.message));
}
function aviso(texto) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = texto; t.className = 'on';
  clearTimeout(t._t); t._t = setTimeout(() => { t.className = ''; }, 4000);
}
/* las escrituras no se esperan: la pantalla se actualiza al momento y se sincroniza sola */
const escribir = p => p.catch(fallo);
const ref = (c, id) => F.doc(db, c, id);

/* carga de los datos de los apuntes: una única vez, la primera vez que entra un editor */
async function cargaInicial() {
  const marca = ref('meta', 'carga');
  if ((await F.getDocFromServer(marca)).exists()) return;
  const r = await fetch('data/semilla.json', {cache: 'no-cache'});
  if (!r.ok) return;
  const semilla = await r.json();
  const hecho = await F.runTransaction(db, async t => {
    if ((await t.get(marca)).exists()) return false;
    for (const c of COLECCIONES) for (const [id, d] of Object.entries(semilla[c] || {})) t.set(ref(c, id), d);
    t.set(marca, {hecha: new Date().toISOString()});
    return true;
  });
  if (hecho) aviso('Datos iniciales cargados desde los apuntes.');
}

/* reparto de objetos a cada personaje según los apuntes: también una única vez, sin pisar lo ya movido a mano */
async function repartoInicial() {
  const marca = ref('meta', 'reparto');
  if ((await F.getDocFromServer(marca)).exists()) return;
  const r = await fetch('data/reparto.json', {cache: 'no-cache'});
  if (!r.ok) return;
  const plan = await r.json();
  const hecho = await F.runTransaction(db, async t => {
    if ((await t.get(marca)).exists() || !(await t.get(ref('meta', 'carga'))).exists()) return false;
    const pjs = {}, mov = [], nuevos = [];
    for (const id of new Set(plan.mover.map(m => m.pj).concat(plan.crear.map(c => c.datos.pj)))) pjs[id] = (await t.get(ref('personajes', id))).data();
    for (const m of plan.mover) mov.push([m, await t.get(ref('objetos', m.id))]);
    for (const c of plan.crear) nuevos.push([c, await t.get(ref('objetos', c.id))]);
    for (const [m, snap] of mov) {
      const o = snap.data(), pj = pjs[m.pj];
      if (o && pj && !o.pj && o.inv === pj.crew) t.update(ref('objetos', m.id), {pj: m.pj, equipado: m.equipado, descripcion: (o.descripcion || '') + m.nota});
    }
    for (const [c, snap] of nuevos) if (!snap.exists() && pjs[c.datos.pj]) t.set(ref('objetos', c.id), c.datos);
    t.set(marca, {hecha: new Date().toISOString()});
    return true;
  });
  if (hecho) aviso('Objetos repartidos entre los personajes según los apuntes.');
}

/* ================= piezas comunes ================= */
function barraSesion() {
  let h = '<div class="sesion">';
  if (!S.usuario) h += '<span>Solo lectura.</span> <button class="btn" data-a="entrar">Iniciar sesión con Google</button>';
  else h += '<span>' + esc(S.usuario.email || '') + (S.editor ? ' · <b>puedes editar</b>' : ' · <b>esta cuenta no está en la lista</b>, solo lectura') + '</span> <button class="btn sec" data-a="salir">Salir</button>';
  h += '<span class="copia"><button class="btn sec" data-a="exportar">⬇ Copia de seguridad</button>' +
    (S.editor ? '<label class="btn sec">⬆ Importar<input type="file" accept="application/json,.json" data-a="importar" hidden></label>' : '') + '</span></div>';
  return h;
}
function accionesSesion(raiz) {
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'entrar') F.signInWithPopup(auth, new F.GoogleAuthProvider()).catch(e => {
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') aviso('No se pudo iniciar sesión: ' + e.code);
    });
    if (b.dataset.a === 'salir') F.signOut(auth);
    if (b.dataset.a === 'exportar') exportar();
  });
  raiz.addEventListener('change', ev => {
    if (ev.target.dataset.a === 'importar' && ev.target.files[0]) { importar(ev.target.files[0]); ev.target.value = ''; }
  });
}

function exportar() {
  if (S.listas.size < COLECCIONES.length) return aviso('Aún se están cargando los datos.');
  const copia = {version: 1, fecha: new Date().toISOString()};
  for (const c of COLECCIONES) copia[c] = Object.fromEntries(S.datos[c]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(copia, null, 1)], {type: 'application/json'}));
  a.download = 'copia-rol-' + copia.fecha.slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importar(archivo) {
  try {
    const copia = JSON.parse(await archivo.text());
    const esObjeto = x => x && typeof x === 'object' && !Array.isArray(x);
    if (copia.version !== 1 || !COLECCIONES.every(c => esObjeto(copia[c]) && Object.entries(copia[c]).every(([id, d]) => esObjeto(d) && !id.includes('/'))))
      return aviso('Ese archivo no es una copia de seguridad de esta web.');
    if (!confirm('Importar la copia del ' + String(copia.fecha || '?').slice(0, 10) + ' SUSTITUYE todos los inventarios y tripulaciones actuales, también para los demás. ¿Seguro?')) return;
    const ops = [];
    for (const c of COLECCIONES) {
      for (const [id, d] of Object.entries(copia[c])) ops.push(b => b.set(ref(c, id), d));
      for (const id of S.datos[c].keys()) if (!(id in copia[c])) ops.push(b => b.delete(ref(c, id)));
    }
    for (let i = 0; i < ops.length; i += 400) {
      const lote = F.writeBatch(db);
      ops.slice(i, i + 400).forEach(f => f(lote));
      await lote.commit();
    }
    aviso('Copia importada.');
  } catch (e) { fallo(e); }
}

/* diálogo con formulario; al enviar llama a alGuardar(datos del formulario) */
function dialogo(html, alGuardar) {
  const d = document.createElement('dialog');
  d.className = 'form';
  d.innerHTML = '<form method="dialog">' + html + '</form>';
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelectorAll('[data-cerrar]').forEach(b => { b.type = 'button'; b.onclick = () => d.close(); });
  d.querySelector('form').onsubmit = ev => {
    ev.preventDefault();
    if (alGuardar && alGuardar(d.querySelector('form')) !== false) d.close();
  };
  d.showModal();
  return d;
}

/* ---------- notas con formato básico ---------- */
const ETIQUETAS = new Set(['B', 'STRONG', 'I', 'EM', 'UL', 'OL', 'LI', 'H3', 'H4', 'P', 'DIV', 'BR']);
/* reconstruye el HTML dejando solo etiquetas de formato, sin ningún atributo */
function limpiar(html) {
  const origen = new DOMParser().parseFromString(String(html || ''), 'text/html').body;
  const rec = n => [...n.childNodes].map(h => {
    if (h.nodeType === 3) return esc(h.nodeValue);
    if (h.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT)$/.test(h.tagName)) return '';
    const t = h.tagName.toLowerCase();
    if (!ETIQUETAS.has(h.tagName)) return rec(h);
    return t === 'br' ? '<br>' : '<' + t + '>' + rec(h) + '</' + t + '>';
  }).join('');
  return rec(origen);
}
function notas(caja, leer, guardar) {
  if (!S.editor) {
    caja.innerHTML = '<div class="texto-notas"></div>';
    const t = caja.firstChild;
    const pintar = () => { t.innerHTML = limpiar(leer()) || '<p class="apagado">Sin notas.</p>'; };
    pintar();
    return pintar;
  }
  caja.innerHTML = '<div class="barra-notas">' +
    [['bold', '', '<b>N</b>', 'Negrita'], ['formatBlock', 'h3', 'Título', 'Título'], ['formatBlock', 'p', 'Texto', 'Texto normal'],
     ['insertUnorderedList', '', '• Lista', 'Lista'], ['insertOrderedList', '', '1. Lista', 'Lista numerada']]
      .map(b => '<button type="button" data-c="' + b[0] + '" data-v="' + b[1] + '" title="' + b[3] + '">' + b[2] + '</button>').join('') +
    '<span class="estado-notas"></span></div><div class="texto-notas editable" contenteditable="true" role="textbox" aria-multiline="true"></div>';
  const t = $('.texto-notas', caja), estado = $('.estado-notas', caja);
  let sucio = false, espera = null, conocido = limpiar(leer());
  t.innerHTML = conocido;
  const enviar = () => {
    clearTimeout(espera);
    if (!sucio) return;
    sucio = false; conocido = limpiar(t.innerHTML);
    guardar(conocido); estado.textContent = 'Guardado';
  };
  const cambiado = () => { sucio = true; estado.textContent = '…'; clearTimeout(espera); espera = setTimeout(enviar, 900); };
  t.addEventListener('input', cambiado);
  t.addEventListener('blur', () => { enviar(); poner(); });
  t.addEventListener('paste', ev => { ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')); });
  $('.barra-notas', caja).addEventListener('mousedown', ev => ev.preventDefault());
  $('.barra-notas', caja).addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    t.focus(); document.execCommand(b.dataset.c, false, b.dataset.v || null); cambiado();
  });
  pendientes.push(enviar);
  function poner() {
    const remoto = limpiar(leer());
    if (remoto === conocido) return;
    if (document.activeElement === t || sucio) { estado.textContent = 'Otra persona ha cambiado estas notas; si sigues escribiendo se guardará tu versión.'; return; }
    conocido = remoto; t.innerHTML = remoto; estado.textContent = '';
  }
  return poner;
}

/* ================= inventarios =================
   Cada objeto es un documento: inv = tripulación; pj = personaje dueño (sin pj, inventario general). */
const apartadoDe = o => Iconos.APARTADOS.some(a => a.clave === o.apartado) ? o.apartado : 'objetos';
const cantidadTxt = o => o.infinito ? '∞' : String(o.cantidad == null ? 1 : o.cantidad);
const capitan = k => INVENTARIOS.find(x => x[0] === k)[1];
const tituloCrew = k => TRIPULACIONES.find(x => x[0] === k)[1] + ' (' + capitan(k) + ')';
/* dueño real: si el personaje ya no existe, el objeto se ve en el inventario general */
const duenoDe = o => { const p = o.pj && S.datos.personajes.get(o.pj); return p && p.crew === o.inv ? o.pj : ''; };
const lugarTexto = (crew, pj) => pj && S.datos.personajes.has(pj) ? nombreDe(S.datos.personajes.get(pj)) : 'Inventario general';
const objetosDe = (crew, pj) => [...S.datos.objetos].filter(([, o]) => o.inv === crew && (pj === undefined || duenoDe(o) === pj))
  .sort((a, b) => String(a[1].nombre).localeCompare(b[1].nombre, 'es'));
const opcionesLugar = (selCrew, selPj) => TRIPULACIONES.map(([k]) => '<optgroup label="' + esc(tituloCrew(k)) + '">' +
  [['', 'Inventario general']].concat(miembros(k).map(([id, p]) => [id, nombreDe(p)])).map(([id, n]) =>
    '<option value="' + k + '|' + esc(id) + '"' + (k === selCrew && id === selPj ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</optgroup>').join('');

/* mover todo (cuantos = null) o parte de un montón; se junta con uno idéntico del destino */
async function mover(id, crew, pj, cuantos) {
  const gemelo = o => [...S.datos.objetos].find(([k, x]) => k !== id && x.inv === crew && duenoDe(x) === pj && !x.equipado && !x.infinito &&
    x.nombre === o.nombre && x.apartado === o.apartado && x.icono === o.icono && x.descripcion === o.descripcion);
  await F.runTransaction(db, async t => {
    const origen = ref('objetos', id), snap = await t.get(origen);
    if (!snap.exists()) throw new Error('el objeto ya no está');
    const o = snap.data(), tiene = o.cantidad == null ? 1 : o.cantidad;
    const todo = cuantos === null || (!o.infinito && cuantos >= tiene);
    const par = todo && o.infinito ? null : gemelo(o);
    const parSnap = par ? await t.get(ref('objetos', par[0])) : null;
    const n = todo ? tiene : cuantos;
    if (parSnap && parSnap.exists()) {
      t.update(ref('objetos', par[0]), {cantidad: (parSnap.data().cantidad || 0) + n});
      if (todo) t.delete(origen);
      else if (!o.infinito) t.update(origen, {cantidad: tiene - n});
    } else if (todo) t.update(origen, {inv: crew, pj, equipado: false});
    else {
      t.set(ref('objetos', nuevoId()), Object.assign({}, o, {inv: crew, pj, equipado: false, cantidad: n, infinito: false, creado: Date.now()}));
      if (!o.infinito) t.update(origen, {cantidad: tiene - n});
    }
  });
}

function dialogoMover(id) {
  const o = S.datos.objetos.get(id); if (!o) return;
  const tiene = o.cantidad == null ? 1 : o.cantidad, parcial = o.infinito || tiene > 1;
  dialogo('<h2>Mover «' + esc(o.nombre) + '»</h2><p class="apagado">Ahora en: ' + esc(lugarTexto(o.inv, duenoDe(o))) + ' · ' + esc(tituloCrew(o.inv)) + '</p>' +
    '<label>Destino<select name="destino">' + opcionesLugar(o.inv, duenoDe(o)) + '</select></label>' +
    (parcial ? '<label>¿Cuántos?' + (o.infinito ? '' : ' (de ' + esc(tiene) + ')') + '<input name="cuantos" type="number" min="0" step="any"' + (o.infinito ? ' value="1"' : ' value="' + esc(tiene) + '" max="' + esc(tiene) + '"') + '></label>' : '') +
    (o.infinito ? '<label class="check"><input name="entero" type="checkbox"> Mover el montón infinito entero</label>' : '') +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Mover</button></div>',
    f => {
      const [crew, pj] = f.destino.value.split('|');
      if (crew === o.inv && pj === duenoDe(o)) { aviso('Ya está ahí.'); return false; }
      let n = null;
      if (parcial && !(f.entero && f.entero.checked)) {
        n = Number(f.cuantos.value);
        if (!(n > 0) || (!o.infinito && n > tiene)) { aviso('Cantidad no válida.'); return false; }
      }
      mover(id, crew, pj, n).then(() => aviso('Movido a ' + lugarTexto(crew, pj) + '.'), fallo);
    });
}

function editarObjeto(id, crew, pj, apartado) {
  const o = id ? S.datos.objetos.get(id) : {inv: crew, pj, apartado: apartado || 'objetos', nombre: '', icono: '', descripcion: '', cantidad: 1, infinito: false};
  if (!o) return;
  const dueno = duenoDe(o);
  const donde = '<p class="apagado">En: ' + esc(lugarTexto(o.inv, dueno)) + ' · ' + esc(tituloCrew(o.inv)) + '</p>';
  if (!S.editor) {
    const a = Iconos.APARTADOS.find(x => x.clave === apartadoDe(o));
    dialogo('<div class="ver-obj">' + Iconos.casilla(o.icono, a.clave, 'ico-grande') + '<h2>' + esc(o.nombre) + '</h2><p>' + esc(a.nombre) + ' · cantidad ' + esc(cantidadTxt(o)) + (dueno && o.equipado ? ' · <b>Equipado</b>' : '') + '</p>' + donde +
      '<p class="desc">' + esc(o.descripcion || 'Sin descripción.') + '</p></div><div class="pie-form"><button data-cerrar class="btn">Cerrar</button></div>');
    return;
  }
  let icono = o.icono, tocado = !!o.icono;
  const grupos = [...new Set(Iconos.APARTADOS.map(a => a.grupo))];
  const d = dialogo(
    '<h2>' + (id ? 'Editar objeto' : 'Nuevo objeto') + '</h2>' + donde +
    '<div class="fila-icono"><button type="button" class="elegir-icono" title="Cambiar icono"></button><span>Toca el icono para cambiarlo</span></div>' +
    '<label>Nombre<input name="nombre" required maxlength="80" value="' + esc(o.nombre) + '"></label>' +
    '<label>Apartado<select name="apartado">' + grupos.map(g => '<optgroup label="' + esc(g) + '">' + Iconos.APARTADOS.filter(a => a.grupo === g)
      .map(a => '<option value="' + a.clave + '"' + (a.clave === apartadoDe(o) ? ' selected' : '') + '>' + esc(a.nombre) + '</option>').join('') + '</optgroup>').join('') + '</select></label>' +
    '<div class="dos"><label>Cantidad<input name="cantidad" type="number" min="0" step="any" value="' + esc(o.cantidad == null ? 1 : o.cantidad) + '"></label>' +
    '<label class="check"><input name="infinito" type="checkbox"' + (o.infinito ? ' checked' : '') + '> ∞ (infinito)</label></div>' +
    (dueno ? '<label class="check"><input name="equipado" type="checkbox"' + (o.equipado ? ' checked' : '') + '> ✔ Equipado</label>' : '') +
    '<label>Descripción<textarea name="descripcion" rows="3" maxlength="2000">' + esc(o.descripcion || '') + '</textarea></label>' +
    '<div class="pie-form">' + (id ? '<button type="button" class="btn peligro" data-borrar>Eliminar</button><button type="button" class="btn sec" data-mover>⇄ Mover</button>' : '') +
    '<button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>',
    f => {
      const nombre = f.nombre.value.trim();
      if (!nombre) return false;
      const n = Number(f.cantidad.value);
      const datos = {nombre, apartado: f.apartado.value, icono: icono || defecto(f.apartado.value), descripcion: f.descripcion.value.trim(),
        cantidad: f.cantidad.value === '' || !isFinite(n) ? 1 : n, infinito: f.infinito.checked, equipado: !!(dueno && f.equipado.checked)};
      /* al editar no se toca dónde está: así no se deshace un traspaso hecho por otra persona mientras tanto */
      if (id) escribir(F.updateDoc(ref('objetos', id), datos));
      else escribir(F.setDoc(ref('objetos', nuevoId()), Object.assign(datos, {inv: crew, pj, creado: Date.now()})));
    });
  const f = $('form', d), boton = $('.elegir-icono', d);
  const defecto = a => Iconos.APARTADOS.find(x => x.clave === a).sugeridos[0];
  const pintar = () => { boton.innerHTML = Iconos.casilla(tocado ? icono : defecto(f.apartado.value), f.apartado.value); };
  pintar();
  f.apartado.onchange = pintar;
  boton.onclick = async () => {
    try {
      const v = await Iconos.elegir({apartado: f.apartado.value, actual: icono});
      if (v) { icono = v; tocado = true; pintar(); }
    } catch (e) { aviso(e.message); }
  };
  const borrar = $('[data-borrar]', d), bMover = $('[data-mover]', d);
  if (borrar) borrar.onclick = () => {
    if (confirm('¿Eliminar «' + o.nombre + '»? No se puede deshacer.')) { escribir(F.deleteDoc(ref('objetos', id))); d.close(); }
  };
  if (bMover) bMover.onclick = () => { d.close(); dialogoMover(id); };
}

function casillaObjeto([id, o], donde) {
  const puesto = !!(duenoDe(o) && o.equipado);
  return '<button type="button" class="slot' + (puesto ? ' puesto' : '') + '" data-obj="' + esc(id) + '">' + Iconos.casilla(o.icono, apartadoDe(o)) +
    '<span class="cant">' + esc(cantidadTxt(o)) + '</span>' + (puesto ? '<span class="marca-eq" title="Equipado">✔</span>' : '') +
    '<span class="nom">' + esc(o.nombre) + '</span>' + (donde ? '<span class="donde">' + esc(donde) + '</span>' : '') + '</button>';
}

function vistaInventarios($app, arg) {
  const [c0, p0] = String(arg || '').split('/');
  const crew = INVENTARIOS.some(x => x[0] === c0) ? c0 : 'talaso', pj = p0 || '';
  let q = '', filtro = '', toda = true, estabaCargado = false;
  const cargado = () => COLECCIONES.every(c => S.listas.has(c));
  const falta = () => pj && !S.datos.personajes.has(pj);
  function pintar() {
    estabaCargado = cargado();
    const cuerpo = !estabaCargado ? '<p class="vacio">Cargando…</p>'
      : falta() ? '<p class="vacio">Ese personaje ya no está. <a class="volver" href="#/inventarios/' + crew + '">Volver al inventario general</a></p>'
      : '<div class="panel-doble"><aside class="perg lateral"></aside><div class="principal">' +
        '<div class="perg cab-inv"></div>' + (pj ? '<div class="perg franja"></div>' : '<div class="perg monedas"></div>') +
        '<div class="perg"><div class="mapa-barra"><input type="search" class="bq" placeholder="Buscar objetos…" value="' + esc(q) + '">' +
        '<select class="fa"><option value="">Todos los apartados</option>' + [...new Set(Iconos.APARTADOS.map(a => a.grupo))].map(g => {
          const subs = Iconos.APARTADOS.filter(a => a.grupo === g);
          return (subs.length > 1 ? '<option value="g:' + esc(g) + '">' + esc(g) + ' (todo)</option>' : '') + subs.map(a => '<option value="' + a.clave + '">' + (subs.length > 1 ? '— ' : '') + esc(a.nombre) + '</option>').join('');
        }).join('') + '</select>' + (S.editor ? '<button class="btn nuevo">＋ Objeto</button>' : '') + '</div>' +
        '<label class="toda"><input type="checkbox" class="tc"' + (toda ? ' checked' : '') + '> Buscar en toda la tripulación</label>' +
        '<div class="casillas-inv"></div></div></div></div>';
    $app.innerHTML = '<h1 class="titulo-pag">Inventarios</h1><div class="raiz">' + barraSesion() +
      '<div class="tabs">' + INVENTARIOS.map(([k]) => '<a href="#/inventarios/' + k + '" class="' + (k === crew ? 'on' : '') + '">' + esc(tituloCrew(k)) + '</a>').join('') + '</div>' + cuerpo + '</div>';
    const raiz = $('.raiz', $app);
    accionesSesion(raiz);
    if (!$('.panel-doble', raiz)) return;
    $('.fa', raiz).value = filtro;
    $('.bq', raiz).oninput = ev => { q = ev.target.value; rejilla(); };
    $('.fa', raiz).onchange = ev => { filtro = ev.target.value; rejilla(); };
    $('.tc', raiz).onchange = ev => { toda = ev.target.checked; rejilla(); };
    raiz.addEventListener('click', ev => {
      const o = ev.target.closest('[data-obj]'), mas = ev.target.closest('[data-mas]');
      if (o) editarObjeto(o.dataset.obj);
      else if (mas) editarObjeto(null, crew, pj, mas.dataset.mas);
      else if (ev.target.closest('.nuevo')) editarObjeto(null, crew, pj, filtro && !filtro.startsWith('g:') ? filtro : 'objetos');
    });
    lateral(); cabecera(); if (pj) franja(); else monedas(true); rejilla();
  }
  function lateral() {
    const caja = $('.lateral', $app); if (!caja) return;
    const n = id => objetosDe(crew, id).length;
    caja.innerHTML = '<a class="lat' + (pj ? '' : ' on') + '" href="#/inventarios/' + crew + '"><span class="avatar sm">🎒</span><span>Inventario general</span><small>' + n('') + '</small></a>' +
      miembros(crew).map(([id, p]) => '<a class="lat' + (id === pj ? ' on' : '') + '" href="#/inventarios/' + crew + '/' + esc(id) + '">' + retratoDe(p, 'sm') + '<span>' + esc(nombreDe(p)) + '</span><small>' + n(id) + '</small></a>').join('');
  }
  function cabecera() {
    const caja = $('.cab-inv', $app); if (!caja) return;
    const p = pj && S.datos.personajes.get(pj);
    caja.innerHTML = p ? '<div class="pj-cab">' + retratoDe(p, 'md') + '<div><h2>Inventario de ' + esc(nombreDe(p)) + '</h2><a href="#/tripulaciones/' + crew + '/' + esc(pj) + '">📋 Ver su hoja en la tripulación</a></div></div>'
      : '<h2>Inventario general · ' + esc(tituloCrew(crew)) + '</h2>';
  }
  function franja() {
    const caja = $('.franja', $app); if (!caja) return;
    const orden = o => Iconos.APARTADOS.findIndex(a => a.clave === apartadoDe(o));
    const l = objetosDe(crew, pj).filter(([, o]) => o.equipado).sort((a, b) => orden(a[1]) - orden(b[1]));
    caja.innerHTML = '<h2>Equipado</h2>' + (l.length ? '<div class="slots">' + l.map(x => casillaObjeto(x)).join('') + '</div>' : '<p class="apagado">No lleva nada puesto.</p>');
  }
  function monedas(forzar) {
    const caja = $('.monedas', $app); if (!caja) return;
    if (!forzar && caja.contains(document.activeElement)) return;
    const m = (S.datos.inventarios.get(crew) || {}).monedas || {};
    caja.innerHTML = '<h2>Monedas</h2><div class="lista-monedas">' + (Object.keys(m).sort().map(k => '<div class="moneda">' + Iconos.casilla('two-coins', 'dinero', 'sm') + '<b>' + esc(k) + '</b>' +
      (S.editor ? '<input type="number" step="any" data-m="' + esc(k) + '" value="' + esc(m[k]) + '" aria-label="' + esc(k) + '"><button type="button" data-qm="' + esc(k) + '" title="Quitar moneda">✕</button>'
        : '<span>' + esc(Number(m[k]).toLocaleString('es-ES')) + '</span>') + '</div>').join('') || '<span class="apagado">Sin monedas.</span>') + '</div>' +
      (S.editor ? '<button type="button" class="btn sec nueva-moneda">＋ Tipo de moneda</button>' : '');
    const poner = (k, v) => escribir(F.setDoc(ref('inventarios', crew), {monedas: {[k]: v}}, {merge: true}));
    caja.querySelectorAll('[data-m]').forEach(i => { i.onchange = () => { if (i.value !== '' && isFinite(Number(i.value))) poner(i.dataset.m, Number(i.value)); }; });
    caja.querySelectorAll('[data-qm]').forEach(b => { b.onclick = () => { if (confirm('¿Quitar la moneda «' + b.dataset.qm + '» de este inventario?')) poner(b.dataset.qm, F.deleteField()); }; });
    const nueva = $('.nueva-moneda', caja);
    if (nueva) nueva.onclick = () => dialogo('<h2>Nueva moneda</h2><label>Nombre<input name="nombre" required maxlength="30"></label><label>Cantidad<input name="cantidad" type="number" step="any" value="0"></label>' +
      '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Añadir</button></div>', f => {
        const k = f.nombre.value.trim();
        if (!k || /^__.*__$/.test(k)) return false;
        poner(k, Number(f.cantidad.value) || 0);
      });
  }
  function rejilla() {
    const caja = $('.casillas-inv', $app); if (!caja) return;
    const nq = norm(q), global = !!nq && toda;
    const objetos = objetosDe(crew, global ? undefined : pj).filter(([, o]) => !nq || norm(o.nombre + ' ' + o.descripcion).includes(nq));
    let grupo = '', bloque = '';
    const bloques = [];
    const cerrar = () => { if (bloque) bloques.push('<section class="bloque"><h2 class="apartado">' + esc(grupo) + '</h2>' + bloque + '</section>'); bloque = ''; };
    for (const a of Iconos.APARTADOS) {
      if (filtro && (filtro.startsWith('g:') ? a.grupo !== filtro.slice(2) : a.clave !== filtro)) continue;
      const suyos = objetos.filter(([, o]) => apartadoDe(o) === a.clave);
      if (nq && !suyos.length) continue;
      if (a.grupo !== grupo) { cerrar(); grupo = a.grupo; }
      bloque += (a.nombre !== a.grupo ? '<h3 class="subapartado">' + esc(a.nombre) + '</h3>' : '') +
        '<div class="slots">' + suyos.map(x => casillaObjeto(x, global ? lugarTexto(crew, duenoDe(x[1])) : '')).join('') +
        (S.editor && !nq ? '<button type="button" class="slot mas" data-mas="' + a.clave + '" title="Añadir a ' + esc(a.nombre) + '"><span class="hueco">＋</span></button>' : '') +
        (!suyos.length && !S.editor ? '<span class="apagado">Vacío</span>' : '') + '</div>';
    }
    cerrar();
    caja.innerHTML = bloques.length ? '<div class="bloques">' + bloques.join('') + '</div>' : '<p class="apagado">Nada con esa búsqueda.</p>';
  }
  function actualizar() {
    if (cargado() !== estabaCargado || (estabaCargado && falta() && $('.panel-doble', $app))) return pintar();
    if (!estabaCargado || falta()) return;
    lateral(); cabecera(); if (pj) franja(); else monedas(); rejilla();
  }
  return {pintar, actualizar};
}

/* ================= hoja de stats ================= */
const letra = i => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const indiceLetra = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/* en la base de datos las referencias van por id ({fila.columna}), así aguantan mover y borrar filas o columnas */
function aGuardado(texto, hoja) {
  if (!texto.startsWith('=')) return texto;
  return texto.toUpperCase().replace(/\b([A-Z]{1,2})(\d{1,3})\b/g, (m, c, n) => {
    const col = hoja.cols[indiceLetra(c)], fila = hoja.filas[Number(n) - 1];
    return col && fila ? '{' + fila.id + '.' + col.id + '}' : m;
  });
}
function aVisible(guardado, hoja) {
  return String(guardado == null ? '' : guardado).replace(/\{([\w-]+)\.([\w-]+)\}/g, (m, f, c) => {
    const i = hoja.filas.findIndex(x => x.id === f), j = hoja.cols.findIndex(x => x.id === c);
    return i < 0 || j < 0 ? '#REF' : letra(j) + (i + 1);
  });
}
const numero = s => { const t = String(s).trim().replace(',', '.'); return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null; };
const FUNCIONES = {
  SUMA: v => v.reduce((a, b) => a + b, 0), SUM: v => FUNCIONES.SUMA(v),
  MEDIA: v => { if (!v.length) throw '#DIV/0'; return FUNCIONES.SUMA(v) / v.length; }, PROMEDIO: v => FUNCIONES.MEDIA(v),
  MIN: v => v.length ? Math.min(...v) : 0, MAX: v => v.length ? Math.max(...v) : 0
};
function valorCelda(hoja, clave, visitadas) {
  const raw = String(hoja.celdas[clave] == null ? '' : hoja.celdas[clave]);
  if (!raw.startsWith('=')) return raw;
  if (visitadas.has(clave)) throw '#CICLO';
  visitadas.add(clave);
  const r = evaluar(hoja, raw.slice(1), visitadas);
  visitadas.delete(clave);
  return r;
}
/* analizador propio (sin eval): + - * / ( ) SUMA MEDIA MIN MAX y rangos */
function evaluar(hoja, src, visitadas) {
  const toks = src.match(/\{[\w-]+\.[\w-]+\}|\d+(?:[.,]\d+)?|[A-ZÁÉÍÓÚ]+|[-+*/():;,]|\S/g) || [];
  let i = 0;
  const existe = (f, c) => hoja.filas.some(x => x.id === f) && hoja.cols.some(x => x.id === c);
  const partes = t => { const [f, c] = t.slice(1, -1).split('.'); if (!existe(f, c)) throw '#REF'; return [f, c]; };
  const deRef = t => { const [f, c] = partes(t); return valorCelda(hoja, f + '_' + c, visitadas); };
  const expr = () => { let v = termino(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++], w = termino(); v = op === '+' ? v + w : v - w; } return v; };
  const termino = () => {
    let v = factor();
    while (toks[i] === '*' || toks[i] === '/') { const op = toks[i++], w = factor(); if (op === '/' && w === 0) throw '#DIV/0'; v = op === '*' ? v * w : v / w; }
    return v;
  };
  function factor() {
    const t = toks[i++];
    if (t === '-') return -factor();
    if (t === '+') return factor();
    if (t === '(') { const v = expr(); if (toks[i++] !== ')') throw '#ERROR'; return v; }
    if (/^\d/.test(t || '')) return Number(t.replace(',', '.'));
    if (t && t[0] === '{' && t.length > 1) {
      const v = deRef(t);
      if (typeof v === 'number') return v;
      if (v.trim() === '') return 0;
      const n = numero(v); if (n === null) throw '#VALOR'; return n;
    }
    if (Object.prototype.hasOwnProperty.call(FUNCIONES, t) && toks[i++] === '(') {
      const vals = [];
      const meter = v => { const n = typeof v === 'number' ? v : numero(v); if (n !== null) vals.push(n); };
      while (toks[i] !== ')') {
        if (toks[i] && toks[i][0] === '{' && toks[i + 1] === ':') {
          const [f1, c1] = partes(toks[i]), [f2, c2] = partes(toks[i + 2] || '{.}'); i += 3;
          const rango = (lista, a, b) => { const x = lista.findIndex(e => e.id === a), y = lista.findIndex(e => e.id === b); return lista.slice(Math.min(x, y), Math.max(x, y) + 1); };
          for (const f of rango(hoja.filas, f1, f2)) for (const c of rango(hoja.cols, c1, c2)) meter(valorCelda(hoja, f.id + '_' + c.id, visitadas));
        } else if (toks[i] && toks[i][0] === '{' && /^[;,)]$/.test(toks[i + 1] || '')) meter(deRef(toks[i++]));
        else vals.push(expr());
        if (toks[i] === ';' || toks[i] === ',') i++;
        else if (toks[i] !== ')') throw '#ERROR';
      }
      i++;
      return FUNCIONES[t](vals);
    }
    throw '#ERROR';
  }
  const r = expr();
  if (i < toks.length) throw '#ERROR';
  return r;
}
function mostrarCelda(hoja, clave) {
  try {
    const v = valorCelda(hoja, clave, new Set());
    return typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',') : v;
  } catch (e) { return typeof e === 'string' ? e : '#ERROR'; }
}
const hojaDe = p => {
  const h = p.hoja || {};
  return {cols: Array.isArray(h.cols) ? h.cols : [], filas: Array.isArray(h.filas) ? h.filas : [], celdas: h.celdas || {}};
};

function hojaStats(caja, pid) {
  let firma = '';
  const hoja = () => hojaDe(S.datos.personajes.get(pid) || {});
  const guardarEje = (eje, lista) => escribir(F.updateDoc(ref('personajes', pid), new F.FieldPath('hoja', eje), lista));
  function editarEje(eje, idx) {
    const h = hoja(), lista = h[eje].slice(), x = lista[idx], esCol = eje === 'cols';
    const mover = paso => { const j = idx + paso; if (j < 0 || j >= lista.length) return; lista.splice(idx, 1); lista.splice(j, 0, x); guardarEje(eje, lista); d.close(); };
    const d = dialogo('<h2>' + (esCol ? 'Columna ' + letra(idx) : 'Fila ' + (idx + 1)) + '</h2><label>Nombre<input name="nombre" maxlength="40" value="' + esc(x.n) + '"></label>' +
      '<div class="pie-form izq"><button type="button" class="btn sec" data-mover="-1">' + (esCol ? '← Mover' : '↑ Subir') + '</button><button type="button" class="btn sec" data-mover="1">' + (esCol ? 'Mover →' : '↓ Bajar') + '</button></div>' +
      '<div class="pie-form"><button type="button" class="btn peligro" data-borrar>Borrar</button><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>',
      f => { lista[idx] = {id: x.id, n: f.nombre.value.trim()}; guardarEje(eje, lista); });
    d.querySelectorAll('[data-mover]').forEach(b => { b.onclick = () => mover(Number(b.dataset.mover)); });
    $('[data-borrar]', d).onclick = () => {
      if (!confirm('¿Borrar ' + (esCol ? 'la columna' : 'la fila') + ' «' + x.n + '» y sus datos?')) return;
      lista.splice(idx, 1);
      const cambios = [new F.FieldPath('hoja', eje), lista];
      for (const k of Object.keys(h.celdas)) if (k.split('_')[esCol ? 1 : 0] === x.id) cambios.push(new F.FieldPath('hoja', 'celdas', k), F.deleteField());
      escribir(F.updateDoc(ref('personajes', pid), ...cambios));
      d.close();
    };
  }
  function construir(h) {
    const cab = (eje, i, x, texto) => S.editor
      ? '<button type="button" data-eje="' + eje + '" data-i="' + i + '" title="Renombrar, mover o borrar"><small>' + texto + '</small>' + esc(x.n || ' ') + '</button>'
      : '<span><small>' + texto + '</small>' + esc(x.n) + '</span>';
    caja.innerHTML = '<div class="tabla-scroll"><table class="hoja"><thead><tr><th></th>' + h.cols.map((c, j) => '<th>' + cab('cols', j, c, letra(j)) + '</th>').join('') + '</tr></thead><tbody>' +
      h.filas.map((f, i) => '<tr><th>' + cab('filas', i, f, i + 1) + '</th>' + h.cols.map(c => {
        const k = esc(f.id + '_' + c.id);
        return '<td><input data-k="' + k + '"' + (S.editor ? '' : ' readonly') + ' aria-label="' + esc(f.n + ' ' + c.n) + '"></td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div>' +
      (S.editor ? '<div class="mapa-barra"><button type="button" class="btn sec" data-nuevo="filas">＋ Fila</button><button type="button" class="btn sec" data-nuevo="cols">＋ Columna</button></div>' +
        '<p class="apagado ayuda">Fórmulas: =A1+B1 · =SUMA(A1:A3) · =MEDIA(A1;B1) · = + - * / ( ) MIN MAX</p>' : '');
  }
  function valores() {
    const h = hoja();
    caja.querySelectorAll('input[data-k]').forEach(i => {
      if (i === document.activeElement && S.editor) return;
      i.value = mostrarCelda(h, i.dataset.k);
    });
  }
  function actualizar() {
    const h = hoja(), nueva = JSON.stringify([h.cols, h.filas]);
    if (nueva !== firma) { firma = nueva; construir(h); }
    valores();
  }
  caja.addEventListener('focusin', ev => {
    const i = ev.target.closest('input[data-k]'); if (!i || !S.editor) return;
    const h = hoja(); i.value = aVisible(h.celdas[i.dataset.k], h); i.dataset.antes = i.value;
  });
  caja.addEventListener('focusout', ev => {
    const i = ev.target.closest('input[data-k]'); if (!i || !S.editor) return;
    const h = hoja();
    if (i.value !== i.dataset.antes) {
      const v = aGuardado(i.value.trim(), h);
      h.celdas[i.dataset.k] = v;
      escribir(F.updateDoc(ref('personajes', pid), new F.FieldPath('hoja', 'celdas', i.dataset.k), v));
    }
    setTimeout(valores, 0);
  });
  caja.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input[data-k]')) ev.target.blur(); });
  caja.addEventListener('click', ev => {
    const e = ev.target.closest('[data-eje]'), n = ev.target.closest('[data-nuevo]');
    if (e) editarEje(e.dataset.eje, Number(e.dataset.i));
    if (n) {
      const eje = n.dataset.nuevo, lista = hoja()[eje].slice();
      lista.push({id: (eje === 'cols' ? 'c' : 'f') + nuevoId(), n: eje === 'cols' ? 'Columna' : 'Stat'});
      guardarEje(eje, lista);
    }
  });
  actualizar();
  return actualizar;
}

/* ================= atributos y habilidades =================
   Se guarda en el campo «ficha» del personaje y solo lo que se escribe: puntos, competencias y celdas sobrescritas.
   Las fórmulas se calculan al vuelo, así que todos los personajes (también los nuevos) tienen las tablas. */
const ATRIBUTOS = [['fue', 'Fuerza', 'FUE'], ['con', 'Constitución', 'CON'], ['des', 'Destreza', 'DES'], ['int', 'Inteligencia', 'INT'], ['sab', 'Sabiduría', 'SAB'], ['car', 'Carisma', 'CAR']];
const HABILIDADES = [['acrobacias', 'Acrobacias', 'des'], ['arcanos', 'Arcanos', 'int'], ['atletismo', 'Atletismo', 'fue'], ['enganar', 'Engañar', 'car'], ['historia', 'Historia', 'int'],
  ['interpretacion', 'Interpretación', 'car'], ['intimidar', 'Intimidar', 'car'], ['investigacion', 'Investigación', 'int'], ['manos', 'Juego de manos', 'des'], ['medicina', 'Medicina', 'sab'],
  ['naturaleza', 'Naturaleza', 'int'], ['percepcion', 'Percepción', 'sab'], ['persuasion', 'Persuasión', 'car'], ['sigilo', 'Sigilo', 'des'], ['supervivencia', 'Supervivencia', 'sab'],
  ['animales', 'Trato con animales', 'sab'], ['religion', 'Religión', 'int']];
const conSigno = n => n === null ? '' : (n < 0 ? '−' + Math.abs(n) : '+' + n);
const leerNumero = v => v === undefined || v === null ? null : numero(String(v).replace('−', '-'));
const escrito = v => v !== undefined && v !== null && v !== '';

/* calcula lo que se ve en cada celda; una celda sobrescrita manda sobre la fórmula */
function calcularFicha(ficha) {
  const g = k => ficha[k] || {};
  const bc = escrito(ficha.bc) ? (leerNumero(ficha.bc) || 0) : 2;
  const r = {bc, atr: {}, hab: {}};
  for (const [k] of ATRIBUTOS) {
    const p = leerNumero(g('puntos')[k]);
    const formula = p === null ? null : Math.floor((p - 10) / 2);
    const modM = g('mod')[k], mod = escrito(modM) ? leerNumero(modM) : formula;
    const comp = !!g('salv')[k];
    const salvF = mod === null ? null : mod + (comp ? bc : 0);
    r.atr[k] = {mod, comp,
      modTxt: escrito(modM) ? String(modM) : conSigno(formula), modManual: escrito(modM),
      salvTxt: escrito(g('salvTotal')[k]) ? String(g('salvTotal')[k]) : conSigno(salvF), salvManual: escrito(g('salvTotal')[k])};
  }
  for (const [k, , base] of HABILIDADES) {
    const atr = r.atr[g('habAtr')[k]] ? g('habAtr')[k] : base;
    const nivel = [1, 2].includes(g('hab')[k]) ? g('hab')[k] : 0;
    const mod = r.atr[atr].mod, manual = g('habTotal')[k];
    r.hab[k] = {atr, atrManual: atr !== base, nivel, txt: escrito(manual) ? String(manual) : conSigno(mod === null ? null : mod + nivel * bc), manual: escrito(manual)};
  }
  return r;
}

function fichaAtributos(caja, pid) {
  const ro = S.editor ? '' : ' readonly', dis = S.editor ? '' : ' disabled';
  const celda = (g, k, etq, extra) => '<input data-g="' + g + '" data-k="' + k + '" aria-label="' + esc(etq) + '" inputmode="' + (extra || 'text') + '" autocomplete="off"' + ro + '>';
  caja.innerHTML = '<label class="bono">Bonificador de competencia <input data-g="bc" data-k="" inputmode="numeric" autocomplete="off"' + ro + '></label>' +
    '<h3>Atributos</h3><table class="ficha-tabla atributos"><thead><tr><th>Atributo</th><th>Puntuación</th><th>Modificador</th><th>Salvación</th></tr></thead><tbody>' +
    ATRIBUTOS.map(([k, n]) => '<tr><th>' + n + '</th><td>' + celda('puntos', k, 'Puntuación de ' + n, 'numeric') + '</td><td>' + celda('mod', k, 'Modificador de ' + n) + '</td>' +
      '<td><span class="salv"><input type="checkbox" data-g="salv" data-k="' + k + '" aria-label="Competencia en salvación de ' + n + '"' + dis + '>' + celda('salvTotal', k, 'Salvación de ' + n) + '</span></td></tr>').join('') +
    '</tbody></table><h3>Habilidades</h3><table class="ficha-tabla habilidades"><thead><tr><th>Habilidad</th><th>Atributo</th><th>Competencia</th><th>Total</th></tr></thead><tbody>' +
    HABILIDADES.map(([k, n]) => '<tr><th>' + n + '</th><td><select data-g="habAtr" data-k="' + k + '" aria-label="Atributo de ' + n + '"' + dis + '>' + ATRIBUTOS.map(([a, , c]) => '<option value="' + a + '">' + c + '</option>').join('') + '</select></td>' +
      '<td><select data-g="hab" data-k="' + k + '" aria-label="Competencia en ' + n + '"' + dis + '><option value="0">No</option><option value="1">Competente</option><option value="2">Pericia</option></select></td>' +
      '<td>' + celda('habTotal', k, 'Total de ' + n) + '</td></tr>').join('') +
    '</tbody></table><p class="apagado ayuda">Las casillas en morado están escritas a mano: bórralas para volver a la fórmula.</p>';

  const ficha = () => (S.datos.personajes.get(pid) || {}).ficha || {};
  const poner = (el, valor, manual) => {
    el.classList.toggle('manual', !!manual);
    if (el === document.activeElement && el.tagName === 'INPUT' && el.type !== 'checkbox' && S.editor) return;
    if (el.type === 'checkbox') el.checked = valor; else el.value = valor;
  };
  function actualizar() {
    const f = ficha(), r = calcularFicha(f);
    caja.querySelectorAll('[data-g]').forEach(el => {
      const g = el.dataset.g, k = el.dataset.k;
      if (g === 'bc') poner(el, escrito(f.bc) ? String(f.bc) : '+2');
      else if (g === 'puntos') { const v = (f.puntos || {})[k]; poner(el, escrito(v) ? String(v) : ''); }
      else if (g === 'mod') poner(el, r.atr[k].modTxt, r.atr[k].modManual);
      else if (g === 'salv') poner(el, r.atr[k].comp);
      else if (g === 'salvTotal') poner(el, r.atr[k].salvTxt, r.atr[k].salvManual);
      else if (g === 'habAtr') poner(el, r.hab[k].atr, r.hab[k].atrManual);
      else if (g === 'hab') poner(el, String(r.hab[k].nivel));
      else poner(el, r.hab[k].txt, r.hab[k].manual);
    });
  }
  caja.addEventListener('change', ev => {
    const el = ev.target.closest('[data-g]'); if (!el || !S.editor) return;
    const g = el.dataset.g, k = el.dataset.k;
    let v = el.type === 'checkbox' ? el.checked : el.value.trim();
    if (g === 'hab') v = Number(v);
    const borrar = v === '' || v === false || v === 0 || (g === 'habAtr' && v === HABILIDADES.find(h => h[0] === k)[2]);
    const ruta = g === 'bc' ? new F.FieldPath('ficha', 'bc') : new F.FieldPath('ficha', g, k);
    escribir(F.updateDoc(ref('personajes', pid), ruta, borrar ? F.deleteField() : v));
    setTimeout(actualizar, 0);
  });
  caja.addEventListener('focusout', () => setTimeout(actualizar, 0));
  caja.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('input')) ev.target.blur(); });
  actualizar();
  return actualizar;
}

/* ================= tripulaciones ================= */
const fichaWiki = p => p.wikiId && W().D.ent[p.wikiId];
const nombreDe = p => fichaWiki(p) ? W().nom(fichaWiki(p)) : p.nombre;
const retratoDe = (p, clase) => fichaWiki(p) ? W().avatar(fichaWiki(p), clase) : '<span class="avatar ' + (clase || '') + '">🧑</span>';
const miembros = crew => [...S.datos.personajes].filter(([, p]) => p.crew === crew).sort((a, b) => (a[1].orden || 0) - (b[1].orden || 0));
const personajesWiki = () => Object.values(W().D.ent).filter(e => e.tipo === 'personaje' || e.tipo === 'dios').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

function editarPersonaje(crew, pid) {
  const p = pid ? S.datos.personajes.get(pid) : null;
  const lista = personajesWiki();
  dialogo('<h2>' + (pid ? 'Editar personaje' : 'Añadir personaje') + '</h2><label>Nombre<input name="nombre" list="lista-pj" required maxlength="60" autocomplete="off" value="' + esc(p ? p.nombre : '') + '"></label>' +
    '<datalist id="lista-pj">' + lista.map(e => '<option value="' + esc(e.nombre) + '">').join('') + '</datalist>' +
    '<p class="apagado">Si está en la wiki se enlaza a su ficha y usa su retrato; si no, existirá solo aquí.</p>' +
    '<div class="pie-form"><button data-cerrar class="btn sec">Cancelar</button><button class="btn">Guardar</button></div>', f => {
      const nombre = f.nombre.value.trim();
      if (!nombre) return false;
      const e = lista.find(x => norm(x.nombre) === norm(nombre)) || lista.find(x => (x.alias || []).some(a => norm(a) === norm(nombre)));
      const base = {nombre: e ? e.nombre : nombre, wikiId: e ? e.id : null};
      if (pid) escribir(F.updateDoc(ref('personajes', pid), base));
      else escribir(F.setDoc(ref('personajes', nuevoId()), Object.assign(base, {crew, orden: miembros(crew).reduce((m, x) => Math.max(m, x[1].orden || 0), 0) + 1, hoja: PLANTILLA(), notas: ''})));
    });
}
/* al eliminar un personaje se pregunta qué hacer con sus objetos */
function eliminarPersonaje(pid, despues) {
  const p = S.datos.personajes.get(pid); if (!p) return;
  if (!S.listas.has('objetos')) return aviso('Aún se están cargando los objetos.');
  const suyos = () => [...S.datos.objetos].filter(([, o]) => o.pj === pid);
  const n = suyos().length;
  const borrar = queHacer => {
    const lote = F.writeBatch(db);
    for (const [id] of suyos()) {
      if (queHacer === 'general') lote.update(ref('objetos', id), {pj: '', equipado: false});
      else lote.delete(ref('objetos', id));
    }
    lote.delete(ref('personajes', pid));
    escribir(lote.commit());
    if (despues) despues();
  };
  if (!n) { if (confirm('¿Eliminar a «' + p.nombre + '» de la tripulación, con su hoja y sus notas?')) borrar('general'); return; }
  const d = dialogo('<h2>Eliminar a ' + esc(p.nombre) + '</h2><p>Se borran su hoja y sus notas. Tiene <b>' + n + '</b> objeto' + (n > 1 ? 's' : '') + ' en su inventario. ¿Qué hacemos con ellos?</p>' +
    '<div class="pie-form columna"><button type="button" class="btn" data-q="general">Pasarlos al inventario general</button><button type="button" class="btn peligro" data-q="borrar">Borrarlos también</button><button data-cerrar class="btn sec">Cancelar</button></div>');
  d.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => { d.close(); borrar(b.dataset.q); }; });
}
function reordenar(crew, pid, paso) {
  const l = miembros(crew).map(x => x[0]), i = l.indexOf(pid), j = i + paso;
  if (i < 0 || j < 0 || j >= l.length) return;
  l.splice(i, 1); l.splice(j, 0, pid);
  const lote = F.writeBatch(db);
  l.forEach((id, k) => lote.update(ref('personajes', id), {orden: k + 1}));
  escribir(lote.commit());
}

function vistaTripulaciones($app, arg) {
  const [c0, pid] = String(arg || '').split('/');
  const crew = TRIPULACIONES.some(x => x[0] === c0) ? c0 : 'talaso';
  const nombreCrew = TRIPULACIONES.find(x => x[0] === crew)[1];
  const cabecera = () => '<h1 class="titulo-pag">Nuestras tripulaciones</h1><div class="raiz">' + barraSesion() +
    '<div class="tabs">' + TRIPULACIONES.map(([k, n]) => '<a href="#/tripulaciones/' + k + '" class="' + (k === crew ? 'on' : '') + '">' + esc(n) + '</a>').join('') + '</div>';
  let parches = [], estabaCargado = false;
  const cargado = () => S.listas.has('personajes') && S.listas.has('tripulaciones');

  function lista() {
    const caja = $('.lista-pj', $app); if (!caja) return;
    const l = miembros(crew);
    caja.innerHTML = l.length ? l.map(([id, p], i) => '<div class="pj"><a class="mbr" href="#/tripulaciones/' + crew + '/' + esc(id) + '">' + retratoDe(p, 'md') + esc(nombreDe(p)) + '</a>' +
      (S.editor ? '<div class="pj-ctl"><button type="button" data-sube="' + esc(id) + '" title="Antes"' + (i ? '' : ' disabled') + '>←</button><button type="button" data-baja="' + esc(id) + '" title="Después"' + (i < l.length - 1 ? '' : ' disabled') + '>→</button>' +
        '<button type="button" data-edita="' + esc(id) + '" title="Editar">✎</button><button type="button" data-borra="' + esc(id) + '" title="Eliminar">✕</button></div>' : '') + '</div>').join('')
      : '<p class="apagado">Todavía no hay personajes.</p>';
  }
  function pintar() {
    pendientes.forEach(f => f()); pendientes = []; parches = [];
    estabaCargado = cargado();
    if (!estabaCargado) { $app.innerHTML = cabecera() + '<p class="vacio">Cargando…</p></div>'; accionesSesion($('.raiz', $app)); return; }
    if (pid) return detalle();
    $app.innerHTML = cabecera() + '<div class="dos-mitades"><div class="perg"><h2>' + esc(nombreCrew) + '</h2><p><a href="#/inventarios/' + crew + '">🎒 Inventario de la tripulación</a></p><div class="miembros lista-pj"></div>' +
      (S.editor ? '<p><button type="button" class="btn nuevo-pj">＋ Personaje</button></p>' : '') + '</div>' +
      '<div class="perg"><h2>Notas de la tripulación</h2><div class="caja-notas"></div></div></div></div>';
    const raiz = $('.raiz', $app);
    accionesSesion(raiz);
    lista();
    parches.push(lista, notas($('.caja-notas', raiz), () => (S.datos.tripulaciones.get(crew) || {}).notas,
      v => escribir(F.setDoc(ref('tripulaciones', crew), {notas: v}, {merge: true}))));
    raiz.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.classList.contains('nuevo-pj')) editarPersonaje(crew);
      else if (b.dataset.sube) reordenar(crew, b.dataset.sube, -1);
      else if (b.dataset.baja) reordenar(crew, b.dataset.baja, 1);
      else if (b.dataset.edita) editarPersonaje(crew, b.dataset.edita);
      else if (b.dataset.borra) eliminarPersonaje(b.dataset.borra);
    });
  }
  function detalle() {
    const p = S.datos.personajes.get(pid);
    const volver = '<p><a class="volver" href="#/tripulaciones/' + crew + '">← ' + esc(nombreCrew) + '</a></p>';
    if (!p) { $app.innerHTML = cabecera() + volver + '<p class="vacio">Ese personaje ya no está.</p></div>'; accionesSesion($('.raiz', $app)); return; }
    $app.innerHTML = cabecera() + '<div class="panel-doble"><aside class="perg lateral solo-pc"></aside><div class="principal">' + volver +
      '<div class="perg"><div class="pj-cab"></div></div><div class="dos-mitades"><div class="perg"><h2>Hoja de stats</h2><div class="caja-hoja"></div><div class="caja-ficha"></div></div>' +
      '<div class="perg"><h2>Bloc de notas</h2><div class="caja-notas"></div></div></div></div></div></div>';
    const raiz = $('.raiz', $app);
    accionesSesion(raiz);
    const cab = () => {
      const q = S.datos.personajes.get(pid); if (!q) return;
      $('.pj-cab', raiz).innerHTML = retratoDe(q, 'md') + '<div><h2>' + esc(nombreDe(q)) + '</h2>' +
        (fichaWiki(q) ? '<a href="#/ficha/' + q.wikiId + '">Ver su ficha en la wiki</a>' : '<span class="apagado">Solo en esta tripulación</span>') +
        '<p><a class="btn" href="#/inventarios/' + crew + '/' + esc(pid) + '">🎒 Su inventario</a></p>' +
        (S.editor ? '<div class="pj-ctl"><button type="button" data-edita>✎ Editar</button><button type="button" data-borra>✕ Eliminar</button></div>' : '') + '</div>';
    };
    const lat = () => {
      $('.lateral', raiz).innerHTML = miembros(crew).map(([id, m]) => '<a class="lat' + (id === pid ? ' on' : '') + '" href="#/tripulaciones/' + crew + '/' + esc(id) + '">' + retratoDe(m, 'sm') + '<span>' + esc(nombreDe(m)) + '</span></a>').join('');
    };
    cab(); lat(); parches.push(lat);
    $('.pj-cab', raiz).addEventListener('click', ev => {
      if (ev.target.closest('[data-edita]')) editarPersonaje(crew, pid);
      if (ev.target.closest('[data-borra]')) eliminarPersonaje(pid, () => { location.hash = '#/tripulaciones/' + crew; });
    });
    parches.push(cab, hojaStats($('.caja-hoja', raiz), pid), fichaAtributos($('.caja-ficha', raiz), pid), notas($('.caja-notas', raiz), () => (S.datos.personajes.get(pid) || {}).notas,
      v => { if (S.datos.personajes.has(pid)) escribir(F.updateDoc(ref('personajes', pid), {notas: v})); }));
  }
  function actualizar() {
    if (cargado() !== estabaCargado || (pid && !S.datos.personajes.has(pid))) return pintar();
    if (estabaCargado) parches.forEach(f => f());
  }
  return {pintar, actualizar};
}

/* ================= entrada ================= */
function salir() {
  pendientes.forEach(f => f()); pendientes = [];
  vista = null;
  document.querySelectorAll('dialog.form, dialog.selector').forEach(d => d.remove());
}
async function abrir(tipo, arg) {
  const $app = document.getElementById('app'), hash = location.hash;
  $app.innerHTML = '<p class="cargando">Conectando…</p>';
  try { await conectar(); }
  catch (e) {
    $app.innerHTML = '<div class="perg"><h2>Sin conexión con la base de datos</h2><p>Comprueba tu conexión y vuelve a cargar la página.</p></div>';
    return console.warn(e);
  }
  if (location.hash !== hash) return;      // se ha cambiado de página mientras conectaba
  vista = tipo === 'inventarios' ? vistaInventarios($app, arg) : vistaTripulaciones($app, arg);
  vista.pintar();
}
window.addEventListener('pagehide', () => pendientes.forEach(f => f()));

return {abrir, salir, _formulas: {aGuardado, aVisible, mostrarCelda, calcularFicha}};
})();
