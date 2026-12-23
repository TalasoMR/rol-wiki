/* Constructor del reino: escena, herramientas, deshacer/rehacer y guardado. */
import * as THREE from 'three';
import {N, V, ESCALON, SUELOS, ADORNOS, AGUA, CAMINO, NT, vacio, pegar, alturaEn} from './mundo.js';
import {EDIFICIOS, medidas} from './catalogo.js';
import {geoEdificio} from './modelos.js';
import {crearTerreno} from './terreno.js';
import {crearCamara, gestos} from './camara.js';
import {crearMinimapa} from './minimapa.js';
import * as datos from './datos.js';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const movil = matchMedia('(pointer: coarse)').matches;
const nuevoId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const mapa = vacio();
let edificios = {};
const editor = () => datos.sesion.editor;

/* ================= escena ================= */
const lienzo = $('#lienzo');
const renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, movil ? 1.5 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const escena = new THREE.Scene();
escena.background = new THREE.Color('#b9dbe8');
escena.fog = new THREE.Fog('#b9dbe8', 200, 700);
escena.add(new THREE.HemisphereLight('#ffffff', '#6d7a5a', 1.7));
const sol = new THREE.DirectionalLight('#fff0d4', 2.1);
sol.castShadow = true; sol.shadow.mapSize.setScalar(movil ? 1024 : 2048); sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.05;
escena.add(sol, sol.target);

let sucio = true, mapaListo = false;
const terreno = crearTerreno(escena, mapa);
const cam = crearCamara(lienzo, mapa, () => { sucio = true; });
const mini = crearMinimapa($('#minimapa'), mapa, cam, () => edificios);

/* ---- edificios: una malla instanciada por modelo ---- */
const grupoEd = new THREE.Group(); escena.add(grupoEd);
let edSucios = true;
const enCelda = new Map();             // "i,j" -> id
function indexar() {
  enCelda.clear();
  for (const [id, e] of Object.entries(edificios)) {
    const [w, h] = medidas(e.t, e.g);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) enCelda.set((e.i + a) + ',' + (e.j + b), id);
  }
}
const esMuro = (i, j) => { const id = enCelda.get(i + ',' + j); return !!id && !!EDIFICIOS[edificios[id].t].muro; };
function montaEdificios() {
  for (const x of [...grupoEd.children]) { grupoEd.remove(x); x.dispose(); }
  const piezas = new Map();
  const pon = (modelo, id, x, y, z, giro, largo) => { if (!piezas.has(modelo)) piezas.set(modelo, []); piezas.get(modelo).push({id, x, y, z, giro, largo: largo || 1}); };
  for (const [id, e] of Object.entries(edificios)) {
    if (!EDIFICIOS[e.t]) continue;
    const [w, h] = medidas(e.t, e.g), x = e.i + w / 2, z = e.j + h / 2, y = alturaEn(mapa, x, z);
    if (!EDIFICIOS[e.t].muro) { pon(e.t, id, x, y, z, -e.g * Math.PI / 2); continue; }
    /* también en diagonal (si no hay ya un camino en ángulo recto), para seguir bordes irregulares */
    const vecinos = [[1, 0], [0, -1], [-1, 0], [0, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]
      .filter(([a, b]) => esMuro(e.i + a, e.j + b) && !(a && b && (esMuro(e.i + a, e.j) || esMuro(e.i, e.j + b))));
    if (e.t === 'puerta') {
      /* la hoja va en la dirección en que corre la muralla */
      const v = vecinos[0], otro = vecinos.find(w => w !== v && v && (w[0] * v[0] + w[1] * v[1]) < 0) || v;
      const dx = v ? v[0] - (otro === v ? 0 : otro[0]) : 0, dz = v ? v[1] - (otro === v ? 0 : otro[1]) : 0;
      pon('puerta', id, x, y, z, v ? Math.atan2(-dz, dx) : -e.g * Math.PI / 2);
    } else {
      pon('poste', id, x, y, z, 0);
      for (const [a, b] of vecinos) pon('tramo', id, x, y, z, Math.atan2(-b, a), Math.hypot(a, b));
    }
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), EJE = new THREE.Vector3(0, 1, 0);
  for (const [modelo, lista] of piezas) {
    const malla = new THREE.InstancedMesh(geoEdificio(modelo), terreno.material, lista.length);
    lista.forEach((p, k) => malla.setMatrixAt(k, M.compose(P.set(p.x, p.y, p.z), Q.setFromAxisAngle(EJE, p.giro), S.set(p.largo, 1, 1))));
    malla.castShadow = malla.receiveShadow = true; malla.userData.ids = lista.map(p => p.id);
    malla.computeBoundingSphere(); grupoEd.add(malla);
  }
}

/* ---- cuadrícula sobre lo llano, fantasma de colocación y marca de selección ---- */
const rejilla = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false}));
escena.add(rejilla);
let verRejilla = false, claveRejilla = '';
const llana = (i, j) => { const h = mapa.h[j * V + i]; return mapa.h[j * V + i + 1] === h && mapa.h[(j + 1) * V + i] === h && mapa.h[(j + 1) * V + i + 1] === h && mapa.t[j * N + i] !== AGUA; };
function montaRejilla() {
  const visible = verRejilla || (editor() && modo === 'construir');
  rejilla.visible = visible;
  if (!visible) return;
  const cx = Math.round(cam.v.x), cz = Math.round(cam.v.z), R = 34, clave = cx + ',' + cz;
  if (clave === claveRejilla) return;
  claveRejilla = clave;
  const p = [];
  for (let j = Math.max(0, cz - R); j < Math.min(N, cz + R); j++) for (let i = Math.max(0, cx - R); i < Math.min(N, cx + R); i++) {
    if (!llana(i, j) || Math.hypot(i - cx, j - cz) > R) continue;
    const y = mapa.h[j * V + i] * ESCALON + 0.04;
    p.push(i, y, j, i + 1, y, j, i, y, j, i, y, j + 1);
    if (!llana(Math.min(N - 1, i + 1), j)) p.push(i + 1, y, j, i + 1, y, j + 1);
    if (!llana(i, Math.min(N - 1, j + 1))) p.push(i, y, j + 1, i + 1, y, j + 1);
  }
  rejilla.geometry.dispose();
  rejilla.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const marca = (color, opacidad) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color, transparent: true, opacity: opacidad, depthWrite: false, side: THREE.DoubleSide}));
  m.visible = false; m.renderOrder = 2; escena.add(m); return m;
};
const huella = marca('#4fe06a', 0.45), seleccion = marca('#ffd35a', 0.5), pincelMarca = marca('#ffffff', 0.3);
const fantasma = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, transparent: true, opacity: 0.65, depthWrite: false}));
fantasma.visible = false; escena.add(fantasma);
function ponMarca(m, i, j, w, h) { const y = alturaEn(mapa, i + w / 2, j + h / 2); m.position.set(i + w / 2, y + 0.07, j + h / 2); m.scale.set(w, 1, h); m.visible = true; }

/* motivo por el que no cabe (o '' si cabe) */
function noCabe(t, i, j, g, salvo) {
  const [w, h] = medidas(t, g);
  if (i < 1 || j < 1 || i + w > N - 1 || j + h > N - 1) return 'Fuera del mapa.';
  const base = mapa.h[j * V + i];
  for (let b = 0; b <= h; b++) for (let a = 0; a <= w; a++) if (mapa.h[(j + b) * V + i + a] !== base) return 'El terreno no está llano: usa «Aplanar».';
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    const k = (j + b) * N + i + a, otro = enCelda.get((i + a) + ',' + (j + b));
    if (mapa.t[k] === AGUA) return 'Ahí hay agua.';
    if (mapa.d[k]) return 'Quita antes los árboles o las rocas.';
    if (otro && otro !== salvo) return 'Ahí ya hay otro edificio.';
  }
  return '';
}

/* ================= cambios, deshacer y guardado ================= */
let deshacer = [], rehacer = [], trazo = null;
let pendientes = [], cola = Promise.resolve(), enVuelo = 0;
const estado = (t, malo) => { const e = $('#estado'); e.textContent = t; e.classList.toggle('malo', !!malo); if (t && !malo) { clearTimeout(estado.t); estado.t = setTimeout(() => { e.textContent = ''; }, 3500); } };
const vaciaTrazo = () => ({terreno: new Map(), edificios: {}});
function celda(k, i, v) {                 // cambia una casilla o vértice y lo apunta en el trazo
  const antes = mapa[k][i];
  if (antes === v) return;
  const clave = k + i;
  if (!trazo.terreno.has(clave)) trazo.terreno.set(clave, [k, i, antes, v]); else trazo.terreno.get(clave)[3] = v;
  mapa[k][i] = v;
  const paso = k === 'h' ? V : N;
  terreno.tocar(i % paso, Math.floor(i / paso));
  if (!movil || k !== 'h') mini.cambiado();
  sucio = edSucios = true; claveRejilla = '';
}
function ponEdificio(id, e) {
  if (!trazo.edificios[id]) trazo.edificios[id] = [edificios[id] || null, e]; else trazo.edificios[id][1] = e;
  if (e) edificios[id] = e; else delete edificios[id];
  indexar(); sucio = edSucios = true;
}
function guardar(terrenoCambios, edificiosCambios) {
  if (!editor()) return;
  enVuelo++; estado('Guardando…');
  const fallo = e => estado(e.code === 'permission-denied' ? 'No tienes permiso para guardar.' : 'No se ha podido guardar: ' + (e.code || e.message), true);
  const hecho = () => { if (--enVuelo === 0) estado('Guardado ✓'); };
  if (Object.keys(edificiosCambios).length) datos.guardarEdificios(edificiosCambios).then(() => { if (!terrenoCambios.length) hecho(); }, e => { enVuelo--; fallo(e); });
  if (terrenoCambios.length) {
    const lote = terrenoCambios.slice();
    pendientes.push(lote);
    cola = cola.then(() => datos.guardarTerreno(lote)).then(() => { pendientes.splice(pendientes.indexOf(lote), 1); hecho(); }, e => { pendientes.splice(pendientes.indexOf(lote), 1); enVuelo--; fallo(e); });
  }
}
function cerrarTrazo() {
  const t = trazo; trazo = null;
  if (!t || (!t.terreno.size && !Object.keys(t.edificios).length)) return;
  const lista = [...t.terreno.values()].filter(c => c[2] !== c[3]);
  deshacer.push({terreno: lista, edificios: t.edificios}); if (deshacer.length > 60) deshacer.shift();
  rehacer = [];
  guardar(lista.map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]])));
  mini.cambiado(); pintaBotones();
}
function aplicarPaso(de, a, haciaAtras) {
  if (!editor() || !de.length) return;
  const p = de.pop(); a.push(p);
  trazo = vaciaTrazo();
  for (const c of p.terreno) celda(c[0], c[1], haciaAtras ? c[2] : c[3]);
  for (const [id, v] of Object.entries(p.edificios)) ponEdificio(id, haciaAtras ? v[0] : v[1]);
  const t = trazo; trazo = null;
  guardar([...t.terreno.values()].map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]])));
  soltar(); mini.cambiado(); pintaBotones();
}

/* ================= herramientas ================= */
let modo = 'ver', sel = null, colocando = null, giroNuevo = 0, arrastre = null;
let pincel = {accion: 'subir', radio: 3, suelo: CAMINO, adorno: 1}, golpeando = null, puntoPincel = null, alturaPlana = 0;
const rayo = new THREE.Raycaster(), NDC = new THREE.Vector2();
function apunta(e) {
  const r = lienzo.getBoundingClientRect();
  NDC.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  rayo.setFromCamera(NDC, cam.camara);
}
function edificioBajo(e) {
  apunta(e);
  const hit = rayo.intersectObjects(grupoEd.children)[0];
  if (hit) return hit.object.userData.ids[hit.instanceId];
  const p = terreno.cortar(rayo.ray);
  return p ? enCelda.get(Math.floor(p.x) + ',' + Math.floor(p.z)) || null : null;
}
function celdaBajo(e) { apunta(e); return terreno.cortar(rayo.ray); }
/* esquina de la huella para que el edificio quede centrado bajo el puntero */
const esquina = (t, g, p) => { const [w, h] = medidas(t, g); return [Math.round(p.x - w / 2), Math.round(p.z - h / 2)]; };

function verFantasma(t, i, j, g, salvo) {
  const motivo = noCabe(t, i, j, g, salvo), [w, h] = medidas(t, g);
  if (i < 0 || j < 0 || i + w > N || j + h > N) { fantasma.visible = huella.visible = false; return motivo; }
  fantasma.geometry = geoEdificio(t === 'empalizada' ? 'poste' : t);
  fantasma.position.set(i + w / 2, alturaEn(mapa, i + w / 2, j + h / 2) + 0.06, j + h / 2); fantasma.rotation.y = -g * Math.PI / 2; fantasma.visible = true;
  ponMarca(huella, i, j, w, h); huella.material.color.set(motivo ? '#ff5b4a' : '#4fe06a');
  sucio = true;
  return motivo;
}
const sinFantasma = () => { fantasma.visible = huella.visible = false; sucio = true; };

function construir(p) {
  const t = colocando, [i, j] = esquina(t, giroNuevo, p), motivo = noCabe(t, i, j, giroNuevo);
  if (motivo) { verFantasma(t, i, j, giroNuevo); if (!EDIFICIOS[t].muro) estado(motivo, true); return; }
  estado('');
  const propio = !trazo;
  if (propio) trazo = vaciaTrazo();
  ponEdificio(nuevoId(), {t, i, j, g: giroNuevo, nivel: 1, nombre: EDIFICIOS[t].nombre, desc: ''});
  if (propio) cerrarTrazo();
  sinFantasma();
}

/* una pasada del pincel en el punto p */
function golpe(p) {
  const r = pincel.radio, ci = Math.floor(p.x), cj = Math.floor(p.z);
  const protegido = (i, j) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => enCelda.has((i + a) + ',' + (j + b)));
  if (pincel.accion === 'subir' || pincel.accion === 'bajar' || pincel.accion === 'aplanar') {
    for (let j = Math.max(0, Math.round(p.z - r)); j <= Math.min(N, Math.round(p.z + r)); j++) for (let i = Math.max(0, Math.round(p.x - r)); i <= Math.min(N, Math.round(p.x + r)); i++) {
      const d = Math.hypot(i - p.x, j - p.z);
      if (d > r || protegido(i, j)) continue;
      const k = j * V + i, h = mapa.h[k];
      let v = h;
      if (pincel.accion === 'aplanar') v = alturaPlana;
      else v = h + (pincel.accion === 'subir' ? 1 : -1) * (d < r * 0.6 || r < 2 ? 2 : 1);
      celda('h', k, Math.max(0, Math.min(200, v)));
    }
    return;
  }
  const radio = r - 0.4;
  for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) {
    if (Math.hypot(i - ci, j - cj) > radio || enCelda.has(i + ',' + j)) continue;
    const k = j * N + i;
    if (pincel.accion === 'suelo') {
      if (pincel.suelo === AGUA && mapa.t[k] !== AGUA) {        // los ríos abren su cauce un par de escalones
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!protegido(i + a, j + b)) {
          const kk = (j + b) * V + i + a, original = trazo.terreno.has('h' + kk) ? trazo.terreno.get('h' + kk)[2] : mapa.h[kk];
          celda('h', kk, Math.max(0, Math.min(mapa.h[kk], original - 2)));
        }
        celda('d', k, 0);
      }
      celda('t', k, pincel.suelo);
      if (pincel.suelo === CAMINO) celda('d', k, 0);
    } else if (pincel.accion === 'quitar') celda('d', k, 0);
    else if (mapa.t[k] !== AGUA && mapa.t[k] !== CAMINO) {
      /* árboles y rocas salteados, no en bloque */
      if ((r === 1 && i === ci && j === cj) || (r > 1 && Math.random() < 0.22)) celda('d', k, pincel.adorno);
    }
  }
}
function verPincel(p) {
  if (!p) { pincelMarca.visible = false; return; }
  const d = pincel.radio * 2;
  pincelMarca.position.set(p.x, p.y + 0.25, p.z); pincelMarca.scale.set(d, 1, d); pincelMarca.visible = true; sucio = true;
}
pincelMarca.geometry.dispose(); pincelMarca.geometry = new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2); pincelMarca.material.opacity = 0.85; pincelMarca.material.depthTest = false;

function seleccionar(id) {
  sel = id;
  if (!id) seleccion.visible = false;
  pintaPanel(); sucio = true;
}
function soltar() { colocando = null; arrastre = null; sinFantasma(); seleccionar(null); }
function girarSel() {
  if (colocando) { giroNuevo = (giroNuevo + 1) % 4; sucio = true; if (puntoPincel) verFantasma(colocando, ...esquina(colocando, giroNuevo, puntoPincel), giroNuevo); return; }
  const e = edificios[sel];
  if (!e || !editor()) return;
  const g = (e.g + 1) % 4, [w, h] = medidas(e.t, e.g), [W, H] = medidas(e.t, g);
  const i = Math.round(e.i + (w - W) / 2), j = Math.round(e.j + (h - H) / 2), motivo = noCabe(e.t, i, j, g, sel);
  if (motivo) return estado('No se puede girar: ' + motivo, true);
  trazo = vaciaTrazo(); ponEdificio(sel, {...e, g, i, j}); cerrarTrazo(); pintaPanel();
}
function quitarSel() {
  const e = edificios[sel];
  if (!e || !editor() || !confirm('¿Derribar «' + e.nombre + '»?')) return;
  trazo = vaciaTrazo(); ponEdificio(sel, null); cerrarTrazo(); seleccionar(null);
}

const herramienta = {
  pulsar(e) {
    if (!editor() || !mapaListo) return false;
    if (modo === 'terreno') {
      const p = celdaBajo(e);
      if (!p) return false;
      trazo = vaciaTrazo(); puntoPincel = p;
      alturaPlana = mapa.h[Math.round(p.z) * V + Math.round(p.x)];
      verPincel(p); golpe(p);
      const lento = pincel.accion === 'subir' || pincel.accion === 'bajar';
      golpeando = setInterval(() => { if (puntoPincel) golpe(puntoPincel); }, lento ? 160 : 90);
      return true;
    }
    if (modo === 'construir' && colocando) {
      const p = celdaBajo(e);
      if (!p) return false;
      puntoPincel = p;
      if (EDIFICIOS[colocando].muro) { trazo = vaciaTrazo(); construir(p); } else verFantasma(colocando, ...esquina(colocando, giroNuevo, p), giroNuevo);
      return true;
    }
    if (modo === 'construir' && sel && edificioBajo(e) === sel) { arrastre = {id: sel, motivo: '', i: null}; return true; }
    return false;
  },
  arrastrar(e) {
    const p = celdaBajo(e);
    if (!p) return;
    if (arrastre) {
      const x = edificios[arrastre.id];
      [arrastre.i, arrastre.j] = esquina(x.t, x.g, p);
      arrastre.motivo = verFantasma(x.t, arrastre.i, arrastre.j, x.g, arrastre.id);
      return;
    }
    puntoPincel = p;
    if (modo === 'terreno') verPincel(p);
    else if (colocando) { if (EDIFICIOS[colocando].muro) construir(p); else verFantasma(colocando, ...esquina(colocando, giroNuevo, p), giroNuevo); }
  },
  soltar(e) {
    clearInterval(golpeando); golpeando = null;
    if (modo === 'terreno') { cerrarTrazo(); if (movil) pincelMarca.visible = false; mini.cambiado(); sucio = true; return; }
    if (arrastre) {
      const a = arrastre, x = edificios[a.id]; arrastre = null; sinFantasma();
      if (a.i === null || !x || (a.i === x.i && a.j === x.j)) return;
      if (a.motivo) return estado(a.motivo, true);
      trazo = vaciaTrazo(); ponEdificio(a.id, {...x, i: a.i, j: a.j}); cerrarTrazo(); pintaPanel(); return;
    }
    if (colocando) { if (EDIFICIOS[colocando].muro) { cerrarTrazo(); sinFantasma(); } else if (puntoPincel) construir(puntoPincel); }
  },
  cancelar() {                          // llega un segundo dedo: se descarta lo que no se haya soltado
    clearInterval(golpeando); golpeando = null; arrastre = null; sinFantasma(); pincelMarca.visible = false; cerrarTrazo();
  },
  toque(e) { if (mapaListo && modo !== 'terreno') seleccionar(edificioBajo(e)); },
  pasar(e) {
    if (!editor() || !mapaListo || e.pointerType !== 'mouse') return;
    if (modo === 'terreno') { puntoPincel = celdaBajo(e); verPincel(puntoPincel); }
    else if (modo === 'construir' && colocando) { puntoPincel = celdaBajo(e); if (puntoPincel) verFantasma(colocando, ...esquina(colocando, giroNuevo, puntoPincel), giroNuevo); }
  }
};
gestos(lienzo, cam, herramienta);

/* ================= interfaz ================= */
function pintaBotones() {
  $('#deshacer').disabled = !deshacer.length; $('#rehacer').disabled = !rehacer.length;
  document.body.classList.toggle('es-editor', editor());
  $('#cuadricula').classList.toggle('on', verRejilla);
  for (const b of document.querySelectorAll('[data-modo]')) b.classList.toggle('on', b.dataset.modo === modo);
}
function ficha() {
  const e = edificios[sel], c = EDIFICIOS[e.t], [w, h] = medidas(e.t, e.g);
  let out = '<div class="cab"><h2>' + esc(e.nombre) + '</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<p class="chico">' + esc(c.nombre) + ' · ' + esc(c.cat) + ' · nivel ' + (e.nivel || 1) + ' · ' + w + '×' + h + (c.hab ? ' · ' + c.hab + ' habitantes' : '') + '</p>';
  if (editor()) out += '<label>Nombre<input id="f-nombre" maxlength="60" value="' + esc(e.nombre) + '"></label><label>Descripción<textarea id="f-desc" rows="3" maxlength="800">' + esc(e.desc) + '</textarea></label>' +
    '<p class="chico">Para moverlo, activa «Construir» y arrástralo.</p><div class="fila"><button type="button" data-a="mover">✥ Mover</button><button type="button" data-a="girar">↻ Girar</button><button type="button" class="rojo" data-a="derribar">🗑 Derribar</button></div>';
  else out += '<p>' + (esc(e.desc) || '<span class="chico">Sin descripción.</span>') + '</p>';
  return out;
}
function pintaPanel() {
  const panel = $('#panel');
  let html = '';
  const e = edificios[sel];
  if (e) ponMarca(seleccion, e.i, e.j, ...medidas(e.t, e.g)); else { sel = null; seleccion.visible = false; }
  if (editor() && modo === 'terreno') {
    const boton = (a, t) => '<button type="button" data-accion="' + a + '" class="' + (pincel.accion === a ? 'on' : '') + '">' + t + '</button>';
    html = '<div class="fila">' + boton('subir', '▲ Subir') + boton('bajar', '▼ Bajar') + boton('aplanar', '▬ Aplanar') + boton('suelo', '🖌 Suelo') + boton('adorno', '🌲 Árboles y rocas') + boton('quitar', '✖ Quitar') + '</div>';
    if (pincel.accion === 'suelo') html += '<div class="fila">' + SUELOS.map((s, k) => '<button type="button" data-suelo="' + k + '" class="' + (pincel.suelo === k ? 'on' : '') + '"><i style="background:' + s[1] + '"></i>' + (k === AGUA ? 'Río / agua' : s[0]) + '</button>').join('') + '</div>';
    if (pincel.accion === 'adorno') html += '<div class="fila">' + ADORNOS.map((n, k) => k ? '<button type="button" data-adorno="' + k + '" class="' + (pincel.adorno === k ? 'on' : '') + '">' + n + '</button>' : '').join('') + '</div>';
    html += '<label class="rango">Pincel <input type="range" id="radio" min="1" max="9" value="' + pincel.radio + '"><b id="radio-v">' + pincel.radio + '</b></label>' +
      '<p class="chico">Arrastra para pintar. Para mover la vista usa dos dedos, el minimapa o las flechas; botón derecho para girar.</p>';
  } else if (sel) html = ficha();
  else if (editor() && modo === 'construir' && colocando) {
    html = '<div class="fila colocando"><b>' + EDIFICIOS[colocando].nombre + '</b><button type="button" data-a="girar">↻ Girar</button><button type="button" data-a="otro">☰ Otro</button><button type="button" data-a="cerrar">✔ Terminar</button></div>' +
      '<p class="chico">' + (EDIFICIOS[colocando].muro ? 'Arrastra para levantar un tramo.' : 'Toca donde quieras ponerlo.') + '</p>';
  } else if (editor() && modo === 'construir') {
    const cats = [...new Set(Object.values(EDIFICIOS).map(x => x.cat))];
    html = cats.map(c => '<h3>' + c + '</h3><div class="fila">' + Object.entries(EDIFICIOS).filter(([, x]) => x.cat === c).map(([k, x]) =>
      '<button type="button" data-t="' + k + '">' + x.nombre + ' <small>' + x.w + '×' + x.h + '</small></button>').join('') + '</div>').join('') + '<p class="chico">Elige un edificio, o toca uno del mapa para moverlo, girarlo o derribarlo.</p>';
  }
  panel.innerHTML = html; panel.hidden = !html;
  sucio = true;
}
$('#panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.accion) pincel.accion = d.accion;
  else if (d.suelo) pincel.suelo = +d.suelo;
  else if (d.adorno) pincel.adorno = +d.adorno;
  else if (d.t) colocando = d.t;
  else if (d.a === 'otro') { colocando = null; sinFantasma(); }
  else if (d.a === 'cerrar') return soltar();
  else if (d.a === 'girar') return girarSel();
  else if (d.a === 'derribar') return quitarSel();
  else if (d.a === 'mover') { modo = 'construir'; pintaBotones(); estado('Arrástralo a su nuevo sitio.'); return; }
  pintaPanel();
});
$('#panel').addEventListener('input', e => { if (e.target.id === 'radio') { pincel.radio = +e.target.value; $('#radio-v').textContent = pincel.radio; } });
$('#panel').addEventListener('change', e => {
  const x = edificios[sel];
  if (!x || (e.target.id !== 'f-nombre' && e.target.id !== 'f-desc')) return;
  const campo = e.target.id === 'f-nombre' ? 'nombre' : 'desc', valor = e.target.value.trim() || (campo === 'nombre' ? EDIFICIOS[x.t].nombre : '');
  trazo = vaciaTrazo(); ponEdificio(sel, {...x, [campo]: valor}); cerrarTrazo();
});
for (const b of document.querySelectorAll('[data-modo]')) b.onclick = () => { modo = b.dataset.modo; colocando = null; sinFantasma(); pincelMarca.visible = false; if (modo === 'terreno') sel = null; claveRejilla = ''; pintaPanel(); pintaBotones(); };
$('#deshacer').onclick = () => aplicarPaso(deshacer, rehacer, true);
$('#rehacer').onclick = () => aplicarPaso(rehacer, deshacer, false);
$('#cuadricula').onclick = () => { verRejilla = !verRejilla; claveRejilla = ''; pintaBotones(); sucio = true; };
$('#giro-i').onclick = () => cam.girar(-Math.PI / 4);
$('#giro-d').onclick = () => cam.girar(Math.PI / 4);
$('#acercar').onclick = () => cam.zoom(0.75);
$('#alejar').onclick = () => cam.zoom(1.33);
$('#centro').onclick = () => { Object.assign(cam.v, {x: 100, z: 101, dist: 115}); cam.cambiar(); };
$('#captura').onclick = () => {
  renderer.render(escena, cam.camara);
  lienzo.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'nuevo-cuernoburgo.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
};
addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); $(e.shiftKey ? '#rehacer' : '#deshacer').click(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); $('#rehacer').click(); }
  else if (k === 'escape') soltar();
  else if (k === 'r' && !e.ctrlKey) girarSel();
  else if (k === 'delete' && sel) quitarSel();
});
function pintaSesion() {
  const s = datos.sesion, c = $('#sesion');
  c.innerHTML = !s.listo ? '' : s.usuario ? '<span class="quien">' + esc(s.usuario.displayName || '') + (s.editor ? '' : ' (solo ver)') + '</span><button type="button" data-s="salir">Salir</button>'
    : '<button type="button" data-s="entrar">Iniciar sesión con Google</button>';
}
$('#sesion').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  (b.dataset.s === 'entrar' ? datos.entrar() : datos.salir()).catch(x => estado('No se ha podido: ' + (x.code || x.message), true));
});

/* ================= datos ================= */
let remoto = false, inicial = null, version = 0, revisando = false;
const pideInicial = () => inicial || (inicial = fetch('reino/data/inicial.json?v=2').then(r => r.json()));
function carga(docs) {
  for (const [id, d] of docs) {
    if (id === 'principal') { edificios = d.edificios || {}; version = d.version || 1; }
    else { const m = /^t_(\d+)_(\d+)$/.exec(id); if (m) { pegar(mapa, +m[1], +m[2], d); terreno.todo(); } }
  }
  for (const lote of pendientes) for (const [k, i, v] of lote) mapa[k][i] = v;      // lo mío aún sin confirmar manda
  if (trazo) for (const c of trazo.terreno.values()) mapa[c[0]][c[1]] = c[3];
  indexar(); mapaListo = true; sucio = edSucios = true; claveRejilla = ''; mini.cambiado();
  $('#cargando').hidden = true;
  if (sel && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) pintaPanel();
}
/* sin nada guardado todavía (o sin conexión con la base de datos) se enseña el pueblo inicial */
async function muestraInicial() {
  const x = await pideInicial();
  if (remoto) return;
  carga(new Map(Object.entries(x.trozos).concat([['principal', {edificios: x.edificios}]])));
}
/* un pueblo inicial nuevo solo sustituye al guardado si nadie lo ha tocado, o si un editor lo confirma */
async function renovar() {
  if (!remoto || !editor() || revisando) return;
  revisando = true;
  try {
    const x = await pideInicial();
    if (version >= x.version) return;
    let r = await datos.renovar(x);
    if (r === 'cambiado') r = await datos.renovar(x, confirm('Hay un terreno y un pueblo inicial nuevos, pero el reino guardado tiene cambios vuestros.\n\nAceptar: sustituirlo por el nuevo (se pierden esos cambios).\nCancelar: conservar el que tenéis.') ? 'sustituir' : 'conservar');
    if (r === 'sustituido') { deshacer = []; rehacer = []; pintaBotones(); estado('Terreno y pueblo nuevos guardados ✓'); }
  } catch (e) { estado('No se ha podido actualizar el reino: ' + (e.code || e.message), true); }
  finally { revisando = false; }
}
async function sembrar() {
  if (remoto) return renovar();
  if (!editor()) return;
  try { if (await datos.crearSiFalta(await pideInicial())) estado('Pueblo inicial creado ✓'); }
  catch (e) { estado('No se ha podido crear el pueblo: ' + (e.code || e.message), true); }
}
datos.iniciar(() => { pintaSesion(); pintaBotones(); pintaPanel(); claveRejilla = ''; sembrar(); })
  .then(() => datos.escuchar((docs, total, deCache) => {
    if (total && docs.has('principal')) remoto = true;
    if (remoto) { carga(docs); renovar(); } else if (!deCache) { muestraInicial(); sembrar(); }
  }, e => { estado('No se puede leer el reino guardado (' + (e.code || e.message) + '); se ve el pueblo inicial.', true); muestraInicial(); }))
  .catch(e => { estado('Sin conexión con la base de datos; se ve el pueblo inicial.', true); muestraInicial(); });

/* ================= bucle: solo se dibuja cuando algo cambia ================= */
function ajustar() {
  const c = $('#escena'), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); cam.camara.aspect = w / h; cam.camara.updateProjectionMatrix(); sucio = true;
}
new ResizeObserver(ajustar).observe($('#escena'));
function cuadro() {
  requestAnimationFrame(cuadro);
  if (!sucio || !mapaListo) return;
  sucio = false;
  cam.colocar();
  if (terreno.actualizar(cam.v, cam.v.dist)) sucio = true;
  if (edSucios) { montaEdificios(); edSucios = false; if (sel && edificios[sel]) ponMarca(seleccion, edificios[sel].i, edificios[sel].j, ...medidas(edificios[sel].t, edificios[sel].g)); }
  montaRejilla();
  const v = cam.v, r = Math.max(20, Math.min(70, v.dist * 0.45));
  sol.target.position.set(v.x, v.y, v.z); sol.position.set(v.x + 35, v.y + 60, v.z + 22);
  Object.assign(sol.shadow.camera, {left: -r, right: r, top: r, bottom: -r, near: 5, far: 180}); sol.shadow.camera.updateProjectionMatrix();
  escena.fog.near = v.dist + 60; escena.fog.far = v.dist + 400;
  renderer.render(escena, cam.camara);
  mini.dibujar();
}
cam.colocar(); pintaBotones(); ajustar(); cuadro();
window.__reino = {cam, renderer};
