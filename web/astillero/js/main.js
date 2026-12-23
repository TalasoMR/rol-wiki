/* Astillero 3D: escena, panel de edición, deshacer/rehacer y guardado en Firebase. */
import * as THREE from 'three';
import {crearControles, ayudaControles, proyeccion} from '../../js/controles3d.js';
import {construir, liberar, normalizar, medidas, piezasDe, maxMastiles, maxManga, maxCubiertas, POR_DEFECTO, LIMITES, COLORES, CLAVES} from './barco.js';
import {FAMILIAS, PROAS, POPAS, APAREJOS, MATERIALES, ADORNOS, deFamilia, validarDiseno, alAzar} from './diseno.js';
import {crearCatalogoDisenos} from './catalogo_disenos_ui.js';
import {iniciarMinimapa} from './minimapa.js';
import {FORMAS, cuandoCargue} from './banderas.js';
import {CATALOGO} from './mascarones.js';
import {cuandoLleguen, pedirTodas, listas, colorOriginal} from './piezas.js';
import {MUEBLES} from './muebles.js';
import {archivoMueble} from './interior.js';
import {CAT_CUBIERTA} from './catalogo.js';
import {crearCatalogo} from './catalogo_ui.js';
import {CATALOGO as CAT_CUB, contexto as contextoCub, cabe as cabeElemento} from './cubierta.js';
import {iniciarEdicion} from './edicion.js';
import {iniciarInterior} from './edicion_interior.js';
import {HABITACIONES, salaDe} from './habitaciones.js';
import {contextoInt, sitioLibre, cubiertasInt, salaCabe} from './interior.js';
import * as datos from './datos.js';

const TRIPULACIONES = [['talaso', 'Revolucionarios de las Sombras'], ['dasu', 'Reino de Cuernoburgo'], ['dago', 'Sonrisa Dorada'], ['jassy', 'Tripulación del Sol']];
/* colores de partida de cada tripulación, solo si no hay nada guardado ni en el editor antiguo */
const PALETAS = {
  talaso: {casco: '#3f3552', franjas: '#a98ad6', velas: '#d8d0e6'}, dasu: {casco: '#6b2a2a', franjas: '#d9a441', velas: '#efe3c2'},
  dago: {casco: '#7a5418', franjas: '#f0c040', velas: '#fff1c4'}, jassy: {casco: '#8a4a1e', franjas: '#f2a93b', velas: '#fbe8c0'}
};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

let crew = TRIPULACIONES.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'talaso';
let est = normalizar(null);            // el barco que se ve y se edita
let base = null;                       // foto antes del gesto en curso
let edic = null, inter = null, guardado = {elementos: {}, salas: {}}, herencia = null;
let personas = new Map(), personasListas = false;
let deshacer = [], rehacer = [], temporizador = null, sinGuardar = false, existe = false, baja = null;
const editor = () => datos.sesion.editor;
const foto = () => JSON.stringify(Object.fromEntries(CLAVES.map(k => [k, est[k]])));

/* ================= escena ================= */
const lienzo = $('#lienzo');
const renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, alpha: false, powerPreference: 'high-performance'});
const movil = matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, movil ? 1.5 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const escena = new THREE.Scene();
escena.background = new THREE.Color('#bfe0ea');
escena.fog = new THREE.Fog('#bfe0ea', 90, 320);
const camara = new THREE.PerspectiveCamera(40, 1, 0.5, 1200);
/* el punto de interés y los límites de la cámara; los movimientos están en js/controles3d.js */
const control = {
  target: new THREE.Vector3(), enabled: true, minDistance: 4, maxDistance: 400,
  update() {
    const v = camara.position.clone().sub(this.target), l = v.length();
    if (l < this.minDistance || l > this.maxDistance) camara.position.copy(this.target).add(v.setLength(Math.max(this.minDistance, Math.min(this.maxDistance, l || 1))));
    camara.lookAt(this.target); camara.updateMatrixWorld();
  }
};
const lente = proyeccion(camara, () => camara.position.distanceTo(control.target));

escena.add(new THREE.HemisphereLight('#ffffff', '#5b8f99', 1.7));
const sol = new THREE.DirectionalLight('#fff0d4', 2.3);
sol.position.set(30, 50, 22); sol.castShadow = true; sol.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.06;
escena.add(sol, sol.target);

/* mar facetado */
let mar = null;
{
  const g = new THREE.PlaneGeometry(700, 700, 70, 70); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, -0.04 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.28 - 0.14);
  const m = new THREE.Mesh(g.toNonIndexed(), new THREE.MeshLambertMaterial({color: '#2c7f9a', flatShading: true}));
  m.geometry.computeVertexNormals(); m.position.y = -0.1; m.receiveShadow = true;
  escena.add(m); mar = m;
}

let barco = null, banderas = [], claveTamano = '', autoVista = true, version = 0, pintar = true, ultimaObra = 0;
/* niebla, mar, cámara y sombras según el tamaño del barco; en los de siempre, los valores de siempre */
let esGrande = false;
function ambiente(d) {
  esGrande = !!d.grande;
  control.maxDistance = d.grande ? d.L * 4 : 400;
  mar.scale.set(d.grande ? Math.max(1, d.L * 8 / 700) : 1, 1, d.grande ? Math.max(1, d.L * 8 / 700) : 1);
  if (!d.grande) { camara.near = 0.5; camara.far = 1200; camara.updateProjectionMatrix(); escena.fog.near = 90; escena.fog.far = 320; sol.position.set(30, 50, 22); sol.target.position.set(0, 0, 0); }
}
/* en los gigantes, lo cercano y lo lejano de la cámara siguen a la distancia, y las sombras solo se calculan de cerca */
function ajustarLejania() {
  const d = barco.userData.medidas, dist = camara.position.distanceTo(control.target);
  camara.near = Math.max(0.5, dist * 0.01); camara.far = dist * 3 + d.L * 6; camara.updateProjectionMatrix();
  escena.fog.near = dist + d.L * 0.8; escena.fog.far = dist * 2 + d.L * 4;
  const sombras = vistaActual !== 'interior' && dist < 220;
  sol.castShadow = sombras;
  if (sombras) {
    const r = 70; sol.target.position.copy(control.target); sol.position.copy(control.target).add(new THREE.Vector3(60, 100, 44));
    sol.shadow.camera.left = -r; sol.shadow.camera.right = r; sol.shadow.camera.top = r; sol.shadow.camera.bottom = -r;
    sol.shadow.camera.near = 1; sol.shadow.camera.far = 320; sol.shadow.camera.updateProjectionMatrix();
  }
}
function reconstruir() {
  /* con piezas .glb por llegar se espera a tenerlas todas (cuandoLleguen vuelve a llamar) y mientras tanto se deja el barco que había */
  const faltan = piezasDe(normalizar(est));
  if (!listas(faltan)) { pedirTodas(faltan); if (barco) return; }
  if (barco) { escena.remove(barco); liberar(barco); }
  barco = construir(est, edic ? edic.opciones : {});
  banderas = barco.userData.banderas;
  escena.add(barco);
  version++; pintar = true; ambiente(barco.userData.medidas);
  interiorNuevo();
  velasFantasma();
  if (edic) edic.alReconstruir();
  if (inter) inter.alReconstruir();
  const clave = JSON.stringify([est.eslora, est.manga, est.cubiertas, est.mastiles, est.diseno && est.diseno.familia]);
  if (clave !== claveTamano) { claveTamano = clave; if (autoVista) irA(vistaActual, true); }
  const d = barco.userData.medidas, r = d.L * 0.85;
  if (d.grande) return;
  sol.shadow.camera.left = -r; sol.shadow.camera.right = r; sol.shadow.camera.top = r; sol.shadow.camera.bottom = -r;
  sol.shadow.camera.near = 1; sol.shadow.camera.far = 160; sol.shadow.camera.updateProjectionMatrix();
}
function interiorNuevo() {
  if (!barco) return;
  version++; pintar = true;
  if (barco.userData.interior) { barco.remove(barco.userData.interior); liberar(barco.userData.interior); barco.userData.interior = null; }
  if (vistaActual === 'interior' && inter) { barco.userData.interior = inter.construir(); barco.add(barco.userData.interior); }
}
/* en la vista «Interior» el barco se corta a la altura del techo de la cubierta elegida, y sin mar ni sombras se ve por dentro */
const planoCorte = new THREE.Plane(new THREE.Vector3(0, -1, 0), 100);
function aplicarVista() {
  const dentro = vistaActual === 'interior';
  if (dentro && inter) {
    const dk = contextoInt(est).decks.find(d => d.c === inter.cubierta());
    planoCorte.constant = (dk ? dk.techo : 100) - 0.03;
  }
  document.body.classList.toggle('en-interior', dentro);
  renderer.localClippingEnabled = false; renderer.clippingPlanes = dentro ? [planoCorte] : [];
  mar.visible = !dentro; sol.castShadow = !dentro;
  escena.background.set(dentro ? '#1d2b36' : '#bfe0ea'); escena.fog.color.set(dentro ? '#1d2b36' : '#bfe0ea');
  if (inter) inter.activar(dentro);
  if (dentro && edic) edic.activar(false);
}
cuandoCargue(() => { sucio = true; pintar = true; });
cuandoLleguen(() => { sucio = true; pintarColorMascaron(); });
let sucio = false;

function ajustar() {
  const c = $('#escena'), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix(); pintar = true;
  if (autoVista && barco) irA(vistaActual, true);
}
new ResizeObserver(ajustar).observe($('#escena'));

/* ---- vistas rápidas: se encuadra siempre el barco entero ---- */
const DIR = {exterior: [0.8, 0.42, 0.75], cubierta: [-0.5, 0.95, 0.62], planta: [-0.1, 1, 0], proa: [0.9, 0.2, 1.0], interior: [-0.12, 1, 0.34]};
/* distancia mínima a la que todas las esquinas de la caja caben en pantalla, mirando desde la dirección dada */
function encuadrar(caja, dir, margen, puntos) {
  const c = caja.getCenter(new THREE.Vector3()), v = new THREE.Vector3(...dir).normalize();
  const esq = puntos || [];
  if (!puntos) for (const x of [caja.min.x, caja.max.x]) for (const y of [caja.min.y, caja.max.y]) for (const z of [caja.min.z, caja.max.z]) esq.push(new THREE.Vector3(x, y, z));
  const cam = camara.clone(); cam.aspect = camara.aspect; cam.updateProjectionMatrix();
  const cabe = dist => {
    cam.position.copy(c).addScaledVector(v, dist); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    return esq.every(p => { const q = p.clone().project(cam); return q.z < 1 && Math.abs(q.x) <= margen && Math.abs(q.y) <= margen; });
  };
  let lo = 2, hi = esGrande ? medidas(est).L * 8 : 600;
  if (esGrande) cam.far = hi * 4;
  for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (cabe(m)) hi = m; else lo = m; }
  return {p: c.clone().addScaledVector(v, hi), t: c};
}
function posicionesVista(nombre, hacia) {
  const d = medidas(est), m = camara.aspect < 1 ? 0.8 : 0.88;
  if (nombre === 'interior') {
    const dk = contextoInt(est).decks.find(x => x.c === inter.cubierta()) || {y: d.deckY - 1.7, techo: d.deckY};
    const caja = new THREE.Box3(new THREE.Vector3(-d.L / 2 - 0.5, dk.y - 0.2, -d.B / 2 - 0.3), new THREE.Vector3(d.L / 2 + 0.5, dk.y + 1.0, d.B / 2 + 0.3));
    return encuadrar(caja, hacia || DIR.interior, m);
  }
  if (nombre === 'cubierta' || nombre === 'planta') {
    const caja = new THREE.Box3(new THREE.Vector3(-d.L / 2 - 1.5, d.deckY - 0.3, -d.B / 2 - 0.5), new THREE.Vector3(d.L / 2 + d.B * 0.5 + 2, d.deckY + d.hp + 1.4, d.B / 2 + 0.5));
    return encuadrar(caja, hacia || DIR[nombre], m);
  }
  if (nombre === 'proa') {
    const pr = new THREE.Box3(new THREE.Vector3(d.L / 2 - 2, 0.3, -d.B * 0.35), new THREE.Vector3(d.L / 2 + d.B * 0.4 + d.L * 0.08 + 1, d.deckY + d.hf + 3, d.B * 0.35));
    return encuadrar(pr, hacia || [0.55, 0.15, 1.0], m);
  }
  if (d.g) {
    const x = d.L / 2 + d.B * 0.05, arriba = d.deckY + Math.min(d.mastil, d.L * 0.3);
    return encuadrar(new THREE.Box3(new THREE.Vector3(-x, 0, -d.B / 2), new THREE.Vector3(x, arriba, d.B / 2)), hacia || DIR[nombre] || DIR.exterior, m);
  }
  /* se usan los vértices reales (no la caja) para que el barco llene la pantalla; el centro es el de la caja sobre el agua */
  const pts = [], caja = new THREE.Box3();
  barco.updateMatrixWorld(true);
  barco.traverse(o => {
    if (!o.isMesh) return;
    const a = o.geometry.attributes.position, paso = Math.max(1, Math.floor(a.count / 1500));
    for (let i = 0; i < a.count; i += paso) { const q = new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (q.y > -0.3) { pts.push(q); caja.expandByPoint(q); } }
  });
  return encuadrar(caja, hacia || DIR[nombre] || DIR.exterior, m, pts);
}
let vistaActual = 'exterior';
function irA(nombre, rapido) {
  if (nombre === 'interior' && vistaActual !== 'interior') $('#panel').scrollTop = 0;       // en esta vista el apartado «Interior» va el primero
  vistaActual = nombre; autoVista = true;
  if (!barco) return;
  aplicarVista(); interiorNuevo();
  const v = posicionesVista(nombre);
  baja = {ini: [camara.position.clone(), control.target.clone()], fin: [v.p, v.t], t0: performance.now(), dur: rapido ? 1 : 700};
  document.querySelectorAll('[data-vista]').forEach(b => b.classList.toggle('on', b.dataset.vista === nombre));
  velasFantasma();
}
/* desde arriba las velas taparían la cubierta: en la vista «Cubierta» se vuelven casi transparentes */
function velasFantasma() {
  if (!barco) return;
  const m = barco.userData.velas.material, f = vistaActual === 'cubierta' || vistaActual === 'planta';
  m.transparent = f; m.opacity = f ? 0.14 : 1; m.depthWrite = !f; m.needsUpdate = true;
  barco.userData.velas.castShadow = !f;
  if (barco.userData.animal) barco.userData.animal.visible = vistaActual !== 'interior';
  pintar = true;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-vista]');
  if (b && !b.disabled) irA(b.dataset.vista);
});

/* ---- cámara como en Blender ---- */
const aMano = () => { baja = null; autoVista = false; pintar = true; };
function esferica() {
  const v = camara.position.clone().sub(control.target), r = v.length();
  return {r, az: Math.atan2(v.x, v.z), el: Math.asin(Math.max(-1, Math.min(1, v.y / r)))};
}
function colocarCamara(r, az, el) {
  const tope = Math.PI / 2 - 0.001;
  el = Math.max(-tope, Math.min(tope, el));
  r = Math.max(control.minDistance, Math.min(control.maxDistance, r));
  camara.position.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r).add(control.target);
  control.update(); if (lente.orto) camara.updateProjectionMatrix();
}
const VISTAS = {frente: [Math.PI / 2, 0], atras: [-Math.PI / 2, 0], derecha: [0, 0], izquierda: [Math.PI, 0], planta: [0, Math.PI / 2], abajo: [0, -Math.PI / 2]};
const ctrl = crearControles(lienzo, {
  libre: () => control.enabled,
  orbitar(dx, dy) { aMano(); lente.alOrbitar(); const s = esferica(); colocarCamara(s.r, s.az - dx * 0.007, s.el + dy * 0.007); },
  girar(a, e) { aMano(); lente.alOrbitar(); const s = esferica(); colocarCamara(s.r, s.az + a, s.el + e); },
  desplazar(dx, dy) {
    aMano();
    const k = 2 * camara.position.distanceTo(control.target) * Math.tan(camara.fov * Math.PI / 360) / (lienzo.clientHeight || 1);
    camara.updateMatrixWorld();
    const v = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0).multiplyScalar(-dx * k).addScaledVector(new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1), dy * k);
    camara.position.add(v); control.target.add(v); control.update();
  },
  acercar(f) { aMano(); const s = esferica(); colocarCamara(s.r * f, s.az, s.el); },
  vista(n) { aMano(); lente.deVista(); colocarCamara(esferica().r, ...VISTAS[n]); },
  opuesta() { aMano(); const s = esferica(); colocarCamara(s.r, s.az + Math.PI, s.el); },
  orto() { lente.alternar(); pintar = true; aviso(lente.orto ? 'Vista ortográfica' : 'Vista en perspectiva'); },
  encuadrar(todo) {
    if (!barco) return;
    const sel = todo ? null : (inter && vistaActual === 'interior' && inter.punto()) || (edic && edic.activo() && edic.punto()) || null;
    const hacia = camara.position.clone().sub(control.target).normalize().toArray();
    let v;
    if (sel) {
      barco.updateMatrixWorld(true);
      const t = new THREE.Vector3(sel.x, sel.y, sel.z).applyMatrix4(barco.matrixWorld);
      const dist = Math.max(8, sel.r * 2.4 / Math.tan(camara.fov * Math.PI / 360) / Math.min(1, camara.aspect));
      v = {t, p: t.clone().addScaledVector(new THREE.Vector3(...hacia), dist)};
    } else v = posicionesVista(vistaActual, hacia);
    aMano();
    baja = {ini: [camara.position.clone(), control.target.clone()], fin: [v.p, v.t], t0: performance.now(), dur: 350};
  }
});
ayudaControles($('#escena'), ctrl, {teclado: [['R', 'Girar lo elegido'], ['Supr', 'Quitarlo'], ['Esc', 'Soltar'], ['Ctrl + Z / Y', 'Deshacer y rehacer']],
  tactil: 'Al editar, arrastrar un mueble, una habitación o un elemento lo mueve; arrastrar fuera de ellos orbita.'});
/* llevar la cámara a un punto de la cubierta que se ve (minimapa y buscador de habitaciones) */
function moverA(x, z, dist) {
  const d = barco.userData.medidas;
  const y = vistaActual === 'interior' ? (contextoInt(est).decks.find(k => k.c === inter.cubierta()) || {y: d.deckY}).y : d.deckY;
  const t = new THREE.Vector3(Math.max(-d.L / 2, Math.min(d.L / 2, x)), y, Math.max(-d.B / 2, Math.min(d.B / 2, z)));
  const v = camara.position.clone().sub(control.target);
  if (dist) v.setLength(dist);
  autoVista = false; baja = null; pintar = true;
  if (dist) baja = {ini: [camara.position.clone(), control.target.clone()], fin: [t.clone().add(v), t], t0: performance.now(), dur: 600};
  else { camara.position.copy(t).add(v); control.target.copy(t); }
}
function foco() {
  const dist = camara.position.distanceTo(control.target);
  return {x: control.target.x, z: control.target.z, r: Math.round(Math.max(30, Math.min(90, dist * 0.7)))};
}

/* ---- bucle ---- */
const reloj = new THREE.Clock();
function bucle() {
  requestAnimationFrame(bucle);
  if (document.hidden) return;
  const t = reloj.getElapsedTime();
  if (baja) {
    const k = Math.min(1, (performance.now() - baja.t0) / baja.dur), e = k * k * (3 - 2 * k);
    camara.position.lerpVectors(baja.ini[0], baja.fin[0], e); control.target.lerpVectors(baja.ini[1], baja.fin[1], e);
    if (k >= 1) baja = null;
  }
  /* un gigante tarda en rehacerse: mientras se arrastra un deslizador, como mucho unas veces por segundo */
  if (sucio && !(esGrande && base != null && performance.now() - ultimaObra < 250)) { sucio = false; sucioInt = false; reconstruir(); ultimaObra = performance.now(); }
  else if (sucioInt) { sucioInt = false; interiorNuevo(); }
  if (barco) {
    const k = (edic && edic.activo()) || vistaActual === 'interior' || esGrande ? 0 : 1;      // al editar la cubierta el barco no se balancea
    barco.position.y = Math.sin(t * 1.1) * 0.05 * k; barco.rotation.x = Math.sin(t * 0.7) * 0.012 * k; barco.rotation.z = Math.sin(t * 0.9) * 0.008 * k;
    for (const b of banderas) b.actualizar(t);
  }
  control.update();
  if (lente.orto) camara.updateProjectionMatrix();
  if (barco && barco.userData.actualizar) {      // casco generado: niveles de detalle (y, en los enormes, cámara y niebla)
    if (esGrande) ajustarLejania();
    if (barco.userData.actualizar(camara, lienzo.clientHeight, movil, vistaActual === 'interior' ? planoCorte.constant : null)) pintar = true;
    if (esGrande && inter) inter.revisarFoco();
    if (esGrande && edic) edic.cuadro();
  }
  /* un barco gigante no se balancea: solo se redibuja si algo cambia (y unas veces por segundo, por las banderas) */
  if (!esGrande || pintar || performance.now() - ultimoDibujo > 120) { renderer.render(escena, camara); ultimoDibujo = performance.now(); pintar = false; }
  if (inter) inter.cuadro();
  if (mini && barco) mini.dibujar();
}
let ultimoDibujo = 0, mini = null;

/* ================= guardado, deshacer y rehacer ================= */
function estadoGuardado(txt, clase) { const e = $('#estado'); e.textContent = txt; e.className = 'ast-estado ' + (clase || ''); }
let avisoT = null;
function aviso(txt) { estadoGuardado(txt); clearTimeout(avisoT); avisoT = setTimeout(() => { if (!sinGuardar) estadoGuardado(''); }, 3500); }
function programarGuardado() {
  sinGuardar = true; estadoGuardado('Guardando…');
  pintar = true;
  clearTimeout(temporizador);
  temporizador = setTimeout(async () => {
    temporizador = null;
    try {
      const cambios = {elementos: dif('elementos'), salas: dif('salas')};
      await datos.guardar(crew, Object.fromEntries(CLAVES.filter(k => !MAPAS.includes(k)).map(k => [k, est[k]])), cambios);
      for (const k of MAPAS) guardado[k] = mapaEl(est[k]);
      existe = true; sinGuardar = false; estadoGuardado('Guardado ✔', 'ok');
    }
    catch (e) { estadoGuardado(e.code === 'permission-denied' ? 'Tu cuenta no puede guardar.' : 'No se pudo guardar: ' + (e.code || e.message), 'mal'); }
  }, 350);
}
const MAPAS = ['elementos', 'salas'];        // se guardan uno a uno, para que dos editores no se pisen
const mapaEl = m => Object.fromEntries(Object.entries(m || {}).map(([id, v]) => [id, JSON.stringify(v)]));
function dif(k) {
  const c = {}, act = est[k] || {}, ant = guardado[k] || {};
  for (const [id, v] of Object.entries(act)) if (JSON.stringify(v) !== ant[id]) c[id] = v;
  for (const id of Object.keys(ant)) if (!(id in act)) c[id] = null;
  return c;
}
/* un gesto = varios cambios seguidos (arrastrar un deslizador o un selector de color) que cuentan como uno al deshacer */
function tocar(fn) {
  if (!editor()) return;
  if (!base) base = foto();
  fn(est); sucio = true;
}
/* cambios del interior: solo se rehace el interior, no todo el barco (así arrastrar habitaciones va fluido) */
let sucioInt = false;
function tocarInt(fn) { if (!editor()) return; if (!base) base = foto(); fn(est); sucioInt = true; }
function confirmar() {
  if (base == null) return;
  const ahora = foto();
  if (ahora !== base) {
    deshacer.push(base); if (deshacer.length > 100) deshacer.shift(); rehacer = []; programarGuardado(); }
  base = null; botones();
}
function restaurar(f) {
  Object.assign(est, normalizar(JSON.parse(f)));
  sucio = true; programarGuardado(); pintarPanel(); botones();
}
$('#deshacer').onclick = () => { if (!deshacer.length || !editor()) return; rehacer.push(foto()); restaurar(deshacer.pop()); };
$('#rehacer').onclick = () => { if (!rehacer.length || !editor()) return; deshacer.push(foto()); restaurar(rehacer.pop()); };
function botones() {
  $('#deshacer').disabled = !editor() || !deshacer.length; $('#rehacer').disabled = !editor() || !rehacer.length;
}
document.addEventListener('keydown', ev => {
  if (!(ev.ctrlKey || ev.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type === 'text') return;
  if (ev.key === 'z' && !ev.shiftKey) { ev.preventDefault(); $('#deshacer').click(); }
  else if (ev.key === 'y' || (ev.key === 'z' && ev.shiftKey)) { ev.preventDefault(); $('#rehacer').click(); }
});

/* panel plegable (en el móvil deja todo el sitio al barco) */
$('#alterna').onclick = () => {
  const c = $('#caja'), cerrado = c.classList.toggle('cerrado');
  $('#alterna').setAttribute('aria-expanded', String(!cerrado)); $('#alterna span').textContent = cerrado ? '▴' : '▾';
};
/* ---- captura ---- */
$('#captura').onclick = () => {
  renderer.render(escena, camara);
  const w = lienzo.width, h = lienzo.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(lienzo, 0, 0);
  const alto = Math.max(28, Math.round(h * 0.06));
  x.fillStyle = 'rgba(11,30,45,.72)'; x.fillRect(0, h - alto, w, alto);
  x.fillStyle = '#f0c96b'; x.font = 'bold ' + Math.round(alto * 0.55) + 'px Georgia, serif'; x.textBaseline = 'middle';
  x.fillText((est.nombre || 'Barco') + ' · ' + TRIPULACIONES.find(t => t[0] === crew)[1], alto * 0.4, h - alto / 2);
  c.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = (est.nombre || 'barco').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
};

/* ================= panel ================= */
let catCub = null;                     // catálogo de la cubierta (solo editores)
/* ---------- diseño del casco: familia, piezas intercambiables, material y adornos ---------- */
const opciones = o => Object.entries(o).map(([k, v]) => '<option value="' + k + '">' + (v.nombre || v) + '</option>').join('');
function seccionDiseno() {
  const sel = (k, nombre, o) => '<label class="fila"><span>' + nombre + '</span><select data-d="' + k + '">' + opciones(o) + '</select></label>';
  return '<details open class="sec-diseno"><summary>Diseño</summary><div class="dis-botones"><button type="button" class="btn" data-a="catalogo">📖 Catálogo de diseños</button><button type="button" class="btn sec" data-a="azar">🎲 Diseño aleatorio</button></div>' + sel('familia', 'Familia', FAMILIAS) + sel('proa', 'Proa', PROAS) + sel('popa', 'Popa', POPAS) +
    sel('aparejo', 'Aparejo', APAREJOS) + sel('material', 'Material', MATERIALES) +
    '<div class="adornos">' + Object.entries(ADORNOS).map(([k, n]) => '<label><input type="checkbox" data-ad="' + k + '"><span>' + n + '</span></label>').join('') + '</div>' +
    '<p class="ast-nota hueco" hidden></p><p class="ast-nota">Al elegir material se ponen sus colores; luego puedes cambiarlos.</p>' +
    '<p><button type="button" class="btn sec" data-a="galeon">Volver a mi galeón</button></p></details>';
}
function pintarDiseno(p) {
  const d = est.diseno || deFamilia('galeon');
  p.querySelectorAll('[data-d]').forEach(s => { s.value = d[s.dataset.d]; });
  p.querySelectorAll('[data-ad]').forEach(c => { c.checked = d.adornos.includes(c.dataset.ad); });
  const h = p.querySelector('.hueco'), txt = est.diseno ? textoHuecos() : ''; h.textContent = txt; h.hidden = !txt;
  const b = p.querySelector('[data-a=galeon]'); b.disabled = !est.diseno; b.style.opacity = est.diseno ? 1 : 0.5;
}
/* pone un diseño (o ninguno: mi galeón). Los colores propios se guardan al salir del galeón para poder recuperarlos */
function ponerDiseno(e, n, conColores) {
  const previos = e.diseno ? e.diseno.previos : {...e.colores};
  const propios = previos || (e.diseno && e.diseno.material === 'normal' ? {...e.colores} : MATERIALES.normal.colores);
  const nuevo = n && validarDiseno({...n, previos});
  if (!nuevo) { if (e.diseno) Object.assign(e.colores, propios); }
  else if (conColores) Object.assign(e.colores, conColores === 'material' && nuevo.material === 'normal' ? propios : MATERIALES[nuevo.material].colores);
  e.diseno = nuevo;
}
function cambiarDiseno(campo, valor) {
  tocar(e => {
    const d = e.diseno || deFamilia('galeon');
    const n = campo === 'familia' ? deFamilia(valor, d.material, FAMILIAS[valor].adornos || d.adornos.filter(a => a !== 'escudos'))
      : campo === 'adorno' ? {...d, adornos: valor[1] ? [...d.adornos, valor[0]] : d.adornos.filter(a => a !== valor[0])} : {...d, [campo]: valor};
    ponerDiseno(e, n, campo === 'material' && 'material');
  });
  confirmar(); pintarPanel();
}
/* un diseño entero (del catálogo o al azar) con los colores de su material, como se ve en la miniatura */
function aplicarDiseno(n) {
  if (!editor()) return;
  tocar(e => ponerDiseno(e, n, 'todo'));
  confirmar(); pintarPanel();
}
const azar = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
let catDis = null;
function abrirCatalogo() {
  if (!catDis) catDis = crearCatalogoDisenos({elegir: x => aplicarDiseno(x.diseno), actual: () => est.diseno});
  catDis.abrir();
}
/* al cambiar el casco puede que algo ya no entre: no se borra, se ve en rojo */
function textoHuecos() {
  const ci = contextoInt(est), cc = contextoCub(est);
  const s = Object.entries(est.salas).filter(([id, v]) => !salaCabe(ci, v, id)).length, m = Object.entries(est.elementos).filter(([id, v]) => !cabeElemento(cc, v, id)).length;
  return s || m ? '⚠ En este casco no caben ' + [s && s + (s === 1 ? ' habitación' : ' habitaciones'), m && m + (m === 1 ? ' elemento de cubierta' : ' elementos de cubierta')].filter(Boolean).join(' y ') + ': se ven en rojo y no se borran.' : '';
}
function pintarPanel() {
  const p = $('#panel'), ed = editor();
  if (!p.dataset.crew || p.dataset.crew !== crew + (ed ? 1 : 0)) {
    p.dataset.crew = crew + (ed ? 1 : 0);
    const ctl = (k, nombre) => '<label class="fila"><span>' + nombre + '</span><input type="range" data-n="' + k + '" min="' + LIMITES[k][0] + '" max="' + LIMITES[k][1] + '" step="1"><output data-o="' + k + '"></output></label>';
    /* eslora y manga: deslizador logarítmico (preciso en los pequeños y en los enormes), con −/+ y casilla de 1 en 1 m */
    const ctlLog = (k, nombre) => '<div class="fila larga"><span>' + nombre + '</span><input type="range" data-n="' + k + '" data-log min="0" max="1000" step="1" aria-label="' + nombre + '">' +
      '<span class="paso"><button type="button" data-paso="' + k + ',-1" aria-label="Un metro menos">−</button><input type="number" data-num="' + k + '" min="' + LIMITES[k][0] + '" max="' + LIMITES[k][1] + '" step="1" inputmode="numeric" aria-label="' + nombre + ' en metros"><button type="button" data-paso="' + k + ',1" aria-label="Un metro más">+</button></span></div>';
    p.innerHTML = (ed ? '' : '<p class="ast-nota">Solo lectura: puedes girar la cámara, pero para cambiar el barco hay que iniciar sesión con una cuenta de editor.</p>') +
      '<fieldset ' + (ed ? '' : 'disabled') + '>' +
      '<details open><summary>Barco</summary><label class="fila"><span>Nombre</span><input type="text" data-n="nombre" maxlength="60" placeholder="Nombre del barco"></label></details>' +
      seccionDiseno() +
      '<details open><summary>Tamaño</summary>' + ctlLog('eslora', 'Eslora (largo)') + ctlLog('manga', 'Manga (ancho)') + ctl('cubiertas', 'Cubiertas interiores') + ctl('mastiles', 'Mástiles') + '</details>' +
      '<details open><summary>Colores</summary><div class="colores">' + COLORES.map(([k, n]) => '<label><input type="color" data-c="' + k + '"><span>' + n + '</span></label>').join('') + '</div></details>' +
      '<details open><summary>Bandera</summary><div class="bandera"><button type="button" class="simbolo" data-a="simbolo" title="Elegir símbolo"></button>' +
      '<label><input type="color" data-b="color"><span>Símbolo</span></label><label><input type="color" data-b="fondo"><span>Fondo</span></label>' +
      '<label class="forma"><span>Forma</span><select data-b="forma">' + FORMAS.map(f => '<option value="' + f[0] + '">' + f[1] + '</option>').join('') + '</select></label></div></details>' +
      '<details open><summary>Mascarón de proa</summary><div class="mascarones">' + CATALOGO.map(([k, n]) => '<button type="button" data-m="' + k + '">' + n + '</button>').join('') +
      '</div><label class="colores solo"><input type="color" data-mc="color"><span>Color del mascarón</span></label><p><button type="button" class="btn sec" data-a="mc-orig">Colores originales</button></p></details>' +
      '<details open><summary>Cubierta superior</summary><div class="cub-barra"><button type="button" class="btn" data-a="editar-cub">✏ Editar cubierta</button><span class="cub-n"></span></div>' +
      '<p class="ast-nota">Elige un elemento y toca la cubierta para colocarlo. Arrastra para moverlo; ↻ gira y 🗑 lo quita. Se ve mejor en la vista «Planta».</p>' +
      '<div class="cat-cub"></div>' +
      '<p><button type="button" class="btn sec" data-a="vaciar-cub">Vaciar la cubierta</button></p></details>' +
      '</fieldset>' +
      '<details open class="sec-int"><summary>Interior</summary><p class="ast-nota" id="int-nota">Abre la vista «Interior» para amueblar las cubiertas por dentro.</p><div id="int-ui"></div></details>' +
      '<p class="ast-pie">Fase 3 de 3 · exterior, cubierta superior e interior.</p>';
    if (ed) {
      if (!catCub) catCub = crearCatalogo({clave: 'cubierta', atributo: 'data-el', items: CAT_CUB, categorias: CAT_CUBIERTA, archivo: t => 'cubierta/' + t, marcado: () => edic && edic.colocando()});
      p.querySelector('.cat-cub').append(catCub.el);
    }
  }
  pintarTamano();
  pintarDiseno(p);
  p.querySelectorAll('input[data-n]:not([data-log])').forEach(i => { if (document.activeElement !== i) i.value = est[i.dataset.n]; });
  p.querySelectorAll('[data-o]').forEach(o => { o.textContent = est[o.dataset.o]; });
  p.querySelectorAll('input[data-c]').forEach(i => { i.value = est.colores[i.dataset.c]; });
  p.querySelectorAll('[data-b]').forEach(i => { i.value = est.bandera[i.dataset.b]; });
  p.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === est.mascaron.tipo));
  pintarColorMascaron();
  const bo = p.querySelector('[data-a=mc-orig]'); bo.disabled = !est.mascaron.color; bo.style.opacity = est.mascaron.color ? 1 : 0.5;
  if (edic) edic.ui();
  if (inter) inter.ui();
  pintarHerencia();
  p.querySelector('.simbolo').innerHTML = window.Iconos ? Iconos.casilla(est.bandera.icono, 'tropas', 'ico-grande') : '';
}
const aLog = (k, v) => Math.round(1000 * Math.log(v / LIMITES[k][0]) / Math.log(LIMITES[k][1] / LIMITES[k][0]));
const deLog = (k, p) => Math.round(LIMITES[k][0] * Math.pow(LIMITES[k][1] / LIMITES[k][0], p / 1000));
/* los topes dependen de la eslora */
function pintarTamano() {
  const p = $('#panel');
  for (const i of p.querySelectorAll('input[data-log]')) if (document.activeElement !== i) i.value = aLog(i.dataset.n, est[i.dataset.n]);
  for (const i of p.querySelectorAll('input[data-num]')) if (document.activeElement !== i) i.value = est[i.dataset.num];
  const sm = p.querySelector('input[data-n=mastiles]'); if (sm) { sm.max = maxMastiles(est.eslora); sm.value = est.mastiles; }
  const sc = p.querySelector('input[data-n=cubiertas]'); if (sc) { sc.max = maxCubiertas(est.eslora); sc.value = est.cubiertas; }
  p.querySelectorAll('[data-o]').forEach(o => { o.textContent = est[o.dataset.o]; });
}
/* cambia una medida y recorta las que dependen de la eslora, partiendo de cómo estaban al empezar el gesto (al volver atrás, vuelven) */
function ponerMedida(e, k, v) {
  const antes = base ? JSON.parse(base) : e;
  e[k] = Math.max(LIMITES[k][0], Math.min(LIMITES[k][1], v));
  e.manga = Math.min(k === 'manga' ? e.manga : antes.manga, maxManga(e.eslora));
  e.cubiertas = Math.min(k === 'cubiertas' ? e.cubiertas : antes.cubiertas, maxCubiertas(e.eslora));
  e.mastiles = Math.min(k === 'mastiles' ? e.mastiles : antes.mastiles, maxMastiles(e.eslora));
}
const panel = $('#panel');
/* el color propio del modelo solo se sabe cuando ha llegado: se vuelve a poner al cargar cada pieza */
function pintarColorMascaron() {
  const i = $('#panel [data-mc]');
  if (i && est.mascaron.tipo !== 'ninguno') i.value = est.mascaron.color || colorOriginal('mascarones/mascaron_' + est.mascaron.tipo, 'Mascaron') || '#d9a441';
}
panel.addEventListener('input', ev => {
  const i = ev.target;
  if (i.dataset.n) tocar(e => { if (i.type === 'range') ponerMedida(e, i.dataset.n, i.hasAttribute('data-log') ? deLog(i.dataset.n, +i.value) : +i.value); else e[i.dataset.n] = i.value; });
  else if (i.dataset.c) tocar(e => { e.colores[i.dataset.c] = i.value; });
  else if (i.dataset.b) tocar(e => { e.bandera[i.dataset.b] = i.value; });
  else if (i.dataset.mc) tocar(e => { e.mascaron.color = i.value; });
  else return;
  pintarTamano();
});
panel.addEventListener('change', ev => {
  const c = ev.target;
  if (!editor()) return;
  if (c.dataset.d) cambiarDiseno(c.dataset.d, c.value);
  else if (c.dataset.ad) cambiarDiseno('adorno', [c.dataset.ad, c.checked]);
});
panel.addEventListener('change', ev => { if (ev.target.dataset.num && editor()) { const v = Math.round(+ev.target.value); if (v) { tocar(e => { ponerMedida(e, ev.target.dataset.num, v); }); confirmar(); } pintarPanel(); return; } if (ev.target.dataset.n || ev.target.dataset.c || ev.target.dataset.b || ev.target.dataset.mc) { confirmar(); pintarPanel(); } });
panel.addEventListener('click', async ev => {
  const m = ev.target.closest('[data-m]');
  if (m && editor()) { tocar(e => { e.mascaron.tipo = m.dataset.m; }); confirmar(); pintarPanel(); return; }
  const paso = ev.target.closest('[data-paso]');
  if (paso && editor()) { const [k, n] = paso.dataset.paso.split(','); tocar(e => { ponerMedida(e, k, e[k] + +n); }); confirmar(); pintarPanel(); return; }
  const el = ev.target.closest('[data-el]');
  if (el && editor()) { edic.elegirTipo(el.dataset.el); return; }
  const ac = ev.target.closest('[data-a]');
  if (ac && ac.dataset.a === 'editar-cub' && editor()) {
    edic.activar(!edic.activo());
    if (edic.activo() && catCub) panel.scrollTop += catCub.el.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;      // el catálogo, a la vista
    return;
  }
  if (ac && ac.dataset.a === 'galeon' && editor()) { tocar(e => ponerDiseno(e, null)); confirmar(); pintarPanel(); return; }
  if (ac && ac.dataset.a === 'catalogo' && editor()) { abrirCatalogo(); return; }
  if (ac && ac.dataset.a === 'azar' && editor()) { aplicarDiseno(alAzar(azar)); return; }
  if (ac && ac.dataset.a === 'mc-orig' && editor()) { tocar(e => { e.mascaron.color = ''; }); confirmar(); pintarPanel(); return; }
  if (ac && ac.dataset.a === 'heredar' && editor()) { convertirAntiguas(); return; }
  if (ac && ac.dataset.a === 'vaciar-cub') { edic.vaciar(); return; }
  if (ev.target.closest('[data-a="simbolo"]') && editor()) {
    const v = await Iconos.elegir({apartado: 'tropas', actual: est.bandera.icono});
    if (v) { tocar(e => { e.bandera.icono = v; }); confirmar(); pintarPanel(); }
  }
});
/* deshacer también al soltar un deslizador fuera del panel */
addEventListener('pointerup', () => setTimeout(confirmar, 0));

/* ================= tripulaciones, sesión y datos ================= */
function pintarTripus() {
  $('#tripus').innerHTML = TRIPULACIONES.map(([k, n]) => '<button type="button" data-crew="' + k + '" class="' + (k === crew ? 'on' : '') + '" title="' + esc(n) + '">' + esc(n) + '</button>').join('');
  const on = $('#tripus .on'); if (on) on.scrollIntoView({inline: 'center', block: 'nearest'});
}
$('#tripus').addEventListener('click', ev => {
  const b = ev.target.closest('[data-crew]');
  if (b && b.dataset.crew !== crew) { location.hash = b.dataset.crew; cambiarCrew(b.dataset.crew); }
});
addEventListener('hashchange', () => { const k = location.hash.slice(1); if (TRIPULACIONES.some(t => t[0] === k) && k !== crew) cambiarCrew(k); });
/* los editores necesitan ya todas las piezas de cubierta y de interior (paletas y fantasmas al arrastrar); quien solo mira las pide cuando se usan */
let precargado = false;
function precargarEdicion() {
  if (precargado || !datos.sesion.editor) return;
  precargado = true;
  pedirTodas([...CAT_CUB.map(c => 'cubierta/' + c.tipo), ...MUEBLES.map(m => archivoMueble(m.tipo))]);
}
function pintarSesion() {
  precargarEdicion();
  const s = datos.sesion, e = $('#sesion');
  e.innerHTML = !s.listo ? '' : s.usuario
    ? '<span class="quien">' + esc(s.usuario.displayName || s.usuario.email || '') + (s.editor ? ' · editor' : ' · solo lectura') + '</span><button type="button" class="btn sec" data-s="salir">Salir</button>'
    : '<button type="button" class="btn" data-s="entrar">Iniciar sesión con Google</button>';
}
$('#sesion').addEventListener('click', ev => {
  const b = ev.target.closest('[data-s]'); if (!b) return;
  if (b.dataset.s === 'entrar') datos.entrar().catch(e => { if (e.code !== 'auth/popup-closed-by-user') estadoGuardado('No se pudo iniciar sesión: ' + (e.code || e.message), 'mal'); });
  else datos.salir();
});

let dejar = null;
function cambiarCrew(k) {
  confirmar(); clearTimeout(temporizador);
  if (edic) edic.activar(false);
  guardado = {elementos: {}, salas: {}}; herencia = null; personas = new Map(); personasListas = false; cargarPersonas(k);
  crew = k; deshacer = []; rehacer = []; base = null; existe = false; sinGuardar = false;
  est = porDefecto(k); sucio = true; pintarTripus(); $('#panel').dataset.crew = ''; pintarPanel(); botones(); estadoGuardado('');
  if (dejar) dejar();
  dejar = datos.escuchar(k, async (d, local, error) => {
    if (k !== crew) return;
    if (error) { estadoGuardado(error.code === 'permission-denied' ? 'Aún no se pueden leer los barcos (faltan las reglas de Firebase).' : 'Sin conexión con la base de datos.', 'mal'); return; }
    if (d) {
      existe = true;
      if (!local && !base && !temporizador) {
        Object.assign(est, normalizar(d)); if (d.nombre == null) est.nombre = porDefecto(k).nombre;
        for (const m of MAPAS) guardado[m] = mapaEl(est[m]);
        herencia = d.heredado || null;
        sobrescribir(est);
        sucio = true; pintarPanel();
      }
      return;
    }
    if (editor()) await migrar(k);
  });
  irA(new URLSearchParams(location.search).get('vista') || 'exterior', true);
}
/* solo para probar el aspecto: ?m=dragon&mastiles=2&eslora=26 (no se guarda nada) */
function sobrescribir(e) {
  const q = new URLSearchParams(location.search);
  if (q.get('m')) e.mascaron.tipo = q.get('m');
  if (q.get('mc')) e.mascaron.color = '#' + q.get('mc');
  for (const n of ['eslora', 'manga', 'cubiertas', 'mastiles']) if (q.get(n)) e[n] = +q.get(n);
  return e;
}
const porDefecto = k => {
  const e = POR_DEFECTO(), p = PALETAS[k] || {};
  Object.assign(e.colores, p);
  e.nombre = 'Barco de ' + TRIPULACIONES.find(t => t[0] === k)[1];
  return sobrescribir(e);
};
/* primera vez: el barco nuevo se crea a partir del que había en el editor 2D antiguo */
async function migrar(k) {
  try {
    const antiguos = await datos.barcosAntiguos(k), e = porDefecto(k), a = antiguos[0];
    const ex = {};
    if (a) {
      e.nombre = a.nombre || e.nombre;
      const c = a.colores || {};
      if (c.casco) e.colores.casco = c.casco; if (c.velas) e.colores.velas = c.velas; if (c.madera) e.colores.madera = c.madera; if (c.detalles) e.colores.franjas = c.detalles;
      if (a.bandera) e.bandera = Object.assign(e.bandera, a.bandera);
      const salas = Object.values(a.salas || {}), huecos = salas.reduce((m, s) => Math.max(m, (s.x || 0) + (s.w || 1)), 0);
      e.cubiertas = Math.max(0, Math.min(4, (a.cubiertas || []).length || 2));
      e.eslora = Math.max(12, Math.min(28, 10 + huecos));
      Object.assign(ex, {estado: a.estado || '', descripcion: a.descripcion || '', notas: a.notas || '',
        heredado: {id: a.id, cubiertas: a.cubiertas || [], salas: a.salas || {}, otros: antiguos.slice(1).map(o => ({id: o.id, nombre: o.nombre || ''}))}});
    }
    if (await datos.crearSiFalta(k, Object.assign(normalizar(e), {nombre: e.nombre}, ex))) estadoGuardado('Barco creado' + (a ? ' a partir del editor 2D antiguo.' : '.'), 'ok');
  } catch (er) { estadoGuardado('No se pudo crear el barco: ' + (er.code || er.message), 'mal'); }
}

/* ================= interior: personajes y habitaciones del editor antiguo ================= */
let entidades = null;
async function cargarPersonas(k) {
  try {
    if (!entidades) entidades = fetch('data/entities.json').then(r => r.json()).then(j => j.entidades || {}).catch(() => ({}));
    const carteles = await fetch('data/carteles.json').then(r => r.json()).catch(() => null);
    await window.Correcciones.cargar();                  // retratos subidos o quitados desde la web
    const [lista, ent] = await Promise.all([datos.personajes(k), entidades]);
    if (k !== crew) return;
    window.Retratos.aplicar({ent}, carteles);
    personas = new Map(lista.map(p => [p.id, {nombre: (ent[p.wikiId] && ent[p.wikiId].nombre) || p.nombre || 'Sin nombre', retrato: window.Retratos.de(ent[p.wikiId] ? p.wikiId : 'pj-' + p.id)}]));
  } catch (er) { personas = new Map(); }
  personasListas = true; sucioInt = true; if (inter) inter.ui();
}
const CLAVES_HAB = [['capit', 'camarote_capitan'], ['camarote', 'camarote'], ['cabina', 'camarote'], ['cocina', 'cocina'], ['comedor', 'comedor'], ['almac', 'almacen'], ['bodega', 'bodega_carga'],
  ['calabozo', 'calabozo'], ['celda', 'calabozo'], ['armer', 'armeria'], ['enfer', 'enfermeria'], ['can', 'cubierta_canones'], ['taller', 'taller'], ['herrer', 'taller'], ['bibliot', 'biblioteca'],
  ['tesoro', 'sala_tesoro'], ['santa', 'santabarbara'], ['polvor', 'santabarbara'], ['mapas', 'sala_mapas'], ['establo', 'establo'], ['ba', 'bano']];
const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function hayHerencia() { return herencia && Object.keys(herencia.salas || {}).length && !Object.keys(est.salas).length; }
function pintarHerencia() {
  const el = $('#int-ui'); if (!el) return;
  let b = $('#int-herencia');
  if (!hayHerencia() || !editor()) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('p'); b.id = 'int-herencia'; el.before(b); }
  b.innerHTML = '<button type="button" class="btn" data-a="heredar">Crear las habitaciones del editor antiguo (' + Object.keys(herencia.salas).length + ')</button>';
}
/* convierte las salas del editor 2D (nombre, tipo, color, cubierta, personajes) en habitaciones del nuevo, en la cubierta equivalente */
function convertirAntiguas() {
  const ids = (herencia.cubiertas || []).map(c => c.id), sal = Object.values(herencia.salas), N = est.cubiertas;
  let sinSitio = 0;
  tocarInt(e => {
    sal.sort((a, b) => (a.x || 0) - (b.x || 0)).forEach((o, n) => {
      const idx = Math.max(0, ids.indexOf(o.cubierta)), c = N ? Math.min(N, idx + 1) : 0, txt = sinTildes((o.tipo || '') + ' ' + (o.nombre || ''));
      const clave = (CLAVES_HAB.find(([k]) => txt.includes(k)) || [0, 'vacia'])[1], h = HABITACIONES[clave];
      const base = salaDe(clave, c, 0, 0); base.n = o.nombre || h.nombre; base.p = Object.keys(o.pjs || {}).filter(x => o.pjs[x]);
      if (/^#[0-9a-f]{6}$/i.test(o.color || '') && clave === 'vacia') base.cd = o.color;
      const sitio = sitioLibre(contextoInt(e), c, base.w, base.h);
      if (!sitio) { sinSitio++; return; }
      base.i = sitio.i; base.j = sitio.j; e.salas['h' + n.toString(36) + Math.random().toString(36).slice(2, 7)] = base;
    });
  });
  confirmar(); pintarPanel();
  aviso('Habitaciones creadas desde el editor antiguo' + (sinSitio ? ' (' + sinSitio + ' no cabían y se han dejado fuera)' : '') + '. Ajústalas en la vista «Interior».');
}

/* ================= arranque ================= */
edic = iniciarEdicion({lienzo, camara, control, barco: () => barco, est: () => est, tocar, confirmar, editor, irA, aviso, vista: () => vistaActual,
  marcarSucio: () => { sucio = true; }, usado: t => { if (catCub) catCub.usado(t); }});
inter = iniciarInterior({lienzo, camara, control, barco: () => barco, est: () => est, tocarInt, confirmar, editor, aviso, personas: () => personas, personasListas: () => personasListas,
  marcarSucioInt: () => { sucioInt = true; }, cambioCubierta: () => { aplicarVista(); sucioInt = true; irA('interior'); }, foco, irPunto: moverA});
mini = iniciarMinimapa({zona: $('#escena'), camara, control, est: () => est, vista: () => vistaActual, cubierta: () => inter.cubierta(), sala: () => inter.seleccionada(), version: () => version, mover: moverA});
await pedirTodas(piezasDe(normalizar(est)));
pintarTripus(); pintarPanel(); botones(); ajustar(); reconstruir(); irA(new URLSearchParams(location.search).get('vista') || 'exterior', true); bucle();
datos.iniciar(() => { pintarSesion(); cambiarCrew(crew); })
  .catch(e => estadoGuardado('No se pudo conectar con Firebase: ' + (e.message || e), 'mal'));
addEventListener('beforeunload', ev => { if (temporizador) { ev.preventDefault(); ev.returnValue = ''; } });
