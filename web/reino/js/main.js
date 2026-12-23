/* Constructor del reino: escena, herramientas, deshacer/rehacer y guardado. */
import * as THREE from 'three';
import {N, V, ESCALON, SUELOS, ADORNOS, AGUA, CAMINO, PIEDRA_RIO, NT, vacio, pegar, alturaEn} from './mundo.js';
import {EDIFICIOS, CATEGORIAS, nivelMax, medidas} from './catalogo.js';
import {LIMITE_CASA_REAL} from '../config.js';
import {imagen, rellenar} from './miniaturas.js';
import {geoEdificio, geoSuelos, cuandoLleguen, esperar} from './modelos.js';
import {PUNTOS, NIVELES_REINO} from '../estadisticas.js';
import {crearTerreno} from './terreno.js';
import {crearCamara, gestos} from './camara.js';
import {ayudaControles} from '../../js/controles3d.js';
import {crearMinimapa} from './minimapa.js';
import {crearVida} from './vida.js';
import * as datos from './datos.js';
import * as hab from './habitantes.js';

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const movil = matchMedia('(pointer: coarse)').matches;
const nuevoId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const mapa = vacio();
let edificios = {};
const editor = () => datos.sesion.editor;
let historial = null, dejarHistorial = null, verHistorial = false, verDatos = false, verTipos = false, enObra = [];
/* selección múltiple */
const marcados = new Set();
let varios = false, moverGrupo = false;
const num = n => Number(n).toLocaleString('es-ES');
const nivelReal = () => Math.max(1, ...Object.values(edificios).filter(e => e.t === 'casa_real').map(e => e.nivel || 1));
const firma = e => e ? JSON.stringify([e.t, e.i, e.j, e.g, e.nivel || 1]) : '';
const plural = t => EDIFICIOS[t].plural;
const todos = t => EDIFICIOS[t].fem ? 'todas las ' : 'todos los ';
const cuantos = (n, t) => n + ' ' + (n === 1 ? EDIFICIOS[t].nombre : plural(t)).toLowerCase();
const delTipo = t => Object.keys(edificios).filter(k => edificios[k].t === t);
/* ---- habitantes: grupos con su cantidad y contento (documento reino/habitantes) ---- */
let habs = {grupos: {}, historial: []}, habGuardado = false, habInicial = null, habEnCurso = [], verHab = false, verHabHist = false;
const pideHabitantes = () => habInicial || (habInicial = fetch('reino/data/habitantes.json?v=1').then(r => r.json()));
/* ---- estadísticas: salen de lo construido; la población, de los grupos ---- */
const aporta = (e, nivel) => {
  const n = nivel || e.nivel || 1, c = EDIFICIOS[e.t], r = {población: c && c.hab ? c.hab[n - 1] : 0};
  for (const k of Object.keys(PUNTOS)) r[k] = (PUNTOS[k][e.t] || 0) * n;
  return r;
};
const cifra = v => Number(Math.round(v * 10) / 10).toLocaleString('es-ES');
const textoAporta = r => Object.entries(r).filter(([, v]) => v).map(([k, v]) => '+' + cifra(v) + ' ' + (k === 'población' ? 'de capacidad' : k)).join(' · ');
function totales() {
  const t = {población: 0, defensa: 0, felicidad: 0, comercio: 0}, por = {población: {}, defensa: {}, felicidad: {}, comercio: {}};
  for (const e of Object.values(edificios)) {
    if (!EDIFICIOS[e.t]) continue;
    for (const [k, v] of Object.entries(aporta(e))) if (v) { t[k] += v; por[k][e.t] = (por[k][e.t] || 0) + v; }
  }
  for (const k in t) t[k] = Math.round(t[k]);
  const capacidad = t.población;           // lo que caben en las viviendas
  t.población = hab.total(habs.grupos);
  const puntos = t.población + t.defensa + t.felicidad + t.comercio;
  let nivel = 0; while (nivel + 1 < NIVELES_REINO.length && puntos >= NIVELES_REINO[nivel + 1][0]) nivel++;
  return {t, por, puntos, nivel, capacidad};
}
function pintaPoblacion() {
  const {t, capacidad} = totales(), v = hab.contentoGlobal(habs.grupos), e = $('#poblacion');
  e.innerHTML = '👥 <b>' + num(t.población) + ' / ' + num(capacidad) + '</b>' + (v == null ? '' : ' <span class="contento" style="background:' + hab.tono(v) + '">' + hab.cara(v) + ' ' + v + '</span>');
  e.classList.toggle('lleno', t.población > capacidad);
  e.title = 'Habitantes / capacidad' + (v == null ? '' : ' · contento global ' + v + ' de 100');
  e.hidden = !mapaListo;
}
function panelDatos() {
  const {t, por, puntos, nivel, capacidad} = totales(), sig = NIVELES_REINO[nivel + 1], base = NIVELES_REINO[nivel][0];
  const ICONOS = {población: '👥', defensa: '🛡', felicidad: '😊', comercio: '💰'};
  return '<div class="cab"><h2>Nivel ' + (nivel + 1) + ' · ' + NIVELES_REINO[nivel][1] + '</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<div class="progreso"><i style="width:' + (sig ? Math.min(100, (puntos - base) / (sig[0] - base) * 100) : 100) + '%"></i></div>' +
    '<p class="chico">' + (sig ? num(puntos) + ' puntos · faltan ' + num(sig[0] - puntos) + ' para ser ' + sig[1].toLowerCase() + '.' : num(puntos) + ' puntos · nivel máximo.') + '</p>' +
    hab.cabeceraHab(habs.grupos, capacidad) +
    '<div class="datos-reino">' + Object.keys(t).map(k => '<div><span>' + ICONOS[k] + ' ' + (k === 'población' ? 'Capacidad' : k[0].toUpperCase() + k.slice(1)) + '</span><b>' + num(k === 'población' ? capacidad : t[k]) + '</b><small>' +
      (Object.entries(por[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tipo, v]) => EDIFICIOS[tipo].nombre + ' ' + cifra(v)).join(', ') || 'Nada todavía') + '</small></div>').join('') + '</div>' +
    '<p class="chico">Solo informativo: no cambia nada solo.</p>';
}

/* ================= escena ================= */
const lienzo = $('#lienzo');
const renderer = new THREE.WebGLRenderer({canvas: lienzo, antialias: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, movil ? 1.5 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;          // las sombras solo se rehacen cuando cambia algo (la gente lleva la suya)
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

/* ---- gente y animales (solo decorativos). Se apagan con el botón 🚶 (se recuerda en cada aparato) ---- */
const vida = crearVida(escena, mapa, () => edificios, (...a) => postura(...a), () => hab.lista(habs.grupos), movil);
let verVida = true;
try { verVida = localStorage.getItem('reino_vida') !== '0'; } catch (e) {}
vida.activar(verVida);

/* ---- edificios: una malla instanciada por modelo ---- */
const grupoEd = new THREE.Group(); escena.add(grupoEd);
const suelos = new THREE.Mesh(new THREE.BufferGeometry(), terreno.material); suelos.receiveShadow = true; suelos.visible = false; escena.add(suelos);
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
/* altura de un edificio: el puente va de una orilla a la otra (con su pendiente) y la cascada baja del escalón de detrás al de delante */
function postura(t, i, j, g) {
  const e = EDIFICIOS[t], [w, h] = medidas(t, g), alto = (a, b) => mapa.h[(j + b) * V + i + a];
  if (e.cruza) {
    const lado = l => { let y = 0; for (let k = 0; k <= e.w; k++) y = Math.max(y, g % 2 ? alto(l, k) : alto(k, l)); return y; };
    const A = lado(0), B = lado(e.h);
    return {y: (A + B) / 2 * ESCALON, cae: (B - A) * ESCALON / e.h, eje: g % 2 ? 0 : 2, A, B};
  }
  if (e.salto) {
    const pie = [], borde = [];
    for (let b = 0; b <= h; b++) for (let a = 0; a <= w; a++) ([b === 1, a === 0, b === 0, a === 1][g] ? pie : borde).push(alto(a, b));
    const y = Math.min(...pie), sube = Math.max(...borde) - y;
    return {y: y * ESCALON, alto: Math.max(0.3, sube * ESCALON / 1.36), pie, borde};
  }
  return {y: alturaEn(mapa, i + w / 2, j + h / 2)};
}
const cizalla = new THREE.Matrix4();
/* matriz de colocar un edificio; x, z = centro de la huella */
function colocacion(M, p, x, z, giro, largo) {
  M.compose(new THREE.Vector3(x, p.y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), giro), new THREE.Vector3(largo || 1, p.alto || 1, 1));
  if (p.cae) {
    cizalla.identity(); cizalla.elements[p.eje * 4 + 1] = p.cae; cizalla.elements[13] = -p.cae * (p.eje ? z : x);
    M.premultiply(cizalla);
  }
  return M;
}
function montaEdificios() {
  for (const x of [...grupoEd.children]) { grupoEd.remove(x); x.dispose(); }
  const piezas = new Map(), losas = [];
  const pon = (modelo, id, x, p, z, giro, largo) => { if (!piezas.has(modelo)) piezas.set(modelo, []); piezas.get(modelo).push({id, x, p, z, giro, largo}); };
  for (const [id, e] of Object.entries(edificios)) {
    if (!EDIFICIOS[e.t]) continue;
    if (EDIFICIOS[e.t].suelo) { const [w, h] = medidas(e.t, e.g); losas.push({t: e.t, i: e.i, j: e.j, w, h, nivel: e.nivel || 1}); continue; }
    const [w, h] = medidas(e.t, e.g), x = e.i + w / 2, z = e.j + h / 2, y = postura(e.t, e.i, e.j, e.g), n = e.nivel || 1;
    if (!EDIFICIOS[e.t].muro) { pon(e.t + '|' + n, id, x, y, z, -e.g * Math.PI / 2); continue; }
    /* también en diagonal (si no hay ya un camino en ángulo recto), para seguir bordes irregulares */
    const vecinos = [[1, 0], [0, -1], [-1, 0], [0, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]
      .filter(([a, b]) => esMuro(e.i + a, e.j + b) && !(a && b && (esMuro(e.i + a, e.j) || esMuro(e.i, e.j + b))));
    if (e.t === 'puerta') {
      /* la hoja va en la dirección en que corre la muralla */
      const v = vecinos[0], otro = vecinos.find(w => w !== v && v && (w[0] * v[0] + w[1] * v[1]) < 0) || v;
      const dx = v ? v[0] - (otro === v ? 0 : otro[0]) : 0, dz = v ? v[1] - (otro === v ? 0 : otro[1]) : 0;
      pon('puerta|' + n, id, x, y, z, v ? Math.atan2(-dz, dx) : -e.g * Math.PI / 2);
    } else {
      pon(e.t + '|' + n + '|poste', id, x, y, z, 0);
      for (const [a, b] of vecinos) pon(e.t + '|' + n + '|tramo', id, x, y, z, Math.atan2(-b, a), Math.hypot(a, b));
    }
  }
  const M = new THREE.Matrix4();
  for (const [modelo, lista] of piezas) {
    const [t, n, parte] = modelo.split('|');
    const geo = geoEdificio(t, +n, parte);
    if (!geo) continue;                 // aún no ha llegado: se vuelve a montar cuando llegue
    const malla = new THREE.InstancedMesh(geo, terreno.material, lista.length);
    lista.forEach((p, k) => malla.setMatrixAt(k, colocacion(M, p.p, p.x, p.z, p.giro, p.largo)));
    malla.castShadow = malla.receiveShadow = true; malla.userData.ids = lista.map(p => p.id);
    malla.computeBoundingSphere(); grupoEd.add(malla);
  }
  suelos.geometry.dispose(); suelos.geometry = geoSuelos(losas, (i, j) => { const k = j * V + i; return [mapa.h[k] * ESCALON, mapa.h[k + 1] * ESCALON, mapa.h[k + V] * ESCALON, mapa.h[k + V + 1] * ESCALON]; }); suelos.visible = losas.length > 0;
  tinta(); pintaPoblacion();
}

/* ---- resaltado de la selección múltiple: se tiñen los modelos y se marcan sus huellas ---- */
const BLANCO = new THREE.Color(1, 1, 1), TINTE = new THREE.Color(2.1, 1.7, 0.45);
function tinta() {
  for (const malla of grupoEd.children) {
    malla.userData.ids.forEach((id, k) => malla.setColorAt(k, marcados.has(id) ? TINTE : BLANCO));
    malla.instanceColor.needsUpdate = true;
  }
}
const planoUnidad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const huellas = color => new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide});
const marcasSel = huellas('#ffd35a'), marcasBien = huellas('#4fe06a'), marcasMal = huellas('#ff5b4a');
const grupoMarcas = new THREE.Group(), grupoArrastre = new THREE.Group(); escena.add(grupoMarcas, grupoArrastre);
function vaciar(grupo) { for (const x of [...grupo.children]) { grupo.remove(x); x.dispose(); } }
/* una sola malla con la huella de cada uno de `lista` [{t,i,j,g}] */
function ponHuellas(grupo, lista, material) {
  if (!lista.length) return;
  const malla = new THREE.InstancedMesh(planoUnidad, material, lista.length), M = new THREE.Matrix4();
  lista.forEach((e, k) => {
    const [w, h] = medidas(e.t, e.g);
    malla.setMatrixAt(k, M.makeScale(w, 1, h).setPosition(e.i + w / 2, postura(e.t, e.i, e.j, e.g).y + 0.07, e.j + h / 2));
  });
  malla.renderOrder = grupo === grupoArrastre ? -1 : 2; malla.frustumCulled = false; grupo.add(malla);
}
function marcarSeleccion() {
  for (const id of marcados) if (!edificios[id]) marcados.delete(id);
  vaciar(grupoMarcas);
  ponHuellas(grupoMarcas, [...marcados].map(id => edificios[id]), marcasSel);
  tinta(); sucio = true;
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
fantasma.visible = false; fantasma.matrixAutoUpdate = false; escena.add(fantasma);
function ponMarca(m, t, i, j, g) { const [w, h] = medidas(t, g), y = postura(t, i, j, g).y; m.position.set(i + w / 2, y + 0.07, j + h / 2); m.scale.set(w, 1, h); m.visible = true; }

const ajeno = (otro, salvo) => !!otro && !(salvo instanceof Set ? salvo.has(otro) : otro === salvo);
/* el puente apoya sus dos extremos en tierra con agua en medio; la cascada va en un escalón del río */
function noCabeEnRio(t, i, j, g, salvo) {
  const [w, h] = medidas(t, g), e = EDIFICIOS[t], p = postura(t, i, j, g);
  let agua = 0;
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    const k = (j + b) * N + i + a, otro = enCelda.get((i + a) + ',' + (j + b)), l = g % 2 ? a : b, mojada = mapa.t[k] === AGUA;
    if (ajeno(otro, salvo)) return 'Ahí ya hay otro edificio.';
    if (mapa.d[k]) return 'Quita antes los árboles o las rocas.';
    if (mojada) agua++;
    if (e.cruza && mojada && (l === 0 || l === e.h - 1)) return 'Los dos extremos tienen que apoyar en tierra (el río puede medir hasta 4 casillas).';
  }
  if (e.salto) {
    if (agua < w * h) return 'La cascada va dentro del río.';
    const s = Math.min(...p.borde) - Math.max(...p.pie), dif = x => Math.max(...x) - Math.min(...x);
    return s < 2 || dif(p.pie) > 2 || dif(p.borde) > 2 ? 'Ponla en un escalón del río, mirando hacia abajo (gírala con ↻).' : '';
  }
  if (!agua) return 'El puente tiene que cruzar agua.';
  if (Math.abs(p.A - p.B) > 4) return 'Una orilla está mucho más alta que la otra: usa «Aplanar».';
  for (let b = 0; b <= h; b++) for (let a = 0; a <= w; a++) {
    const l = g % 2 ? a : b, y = mapa.h[(j + b) * V + i + a], tabla = p.A + (p.B - p.A) * l / e.h;
    if (y > tabla + 1) return 'El terreno tapa el puente.';
    if ((l === 0 || l === e.h) && tabla - y > 2) return 'La orilla no está llana: usa «Aplanar».';
  }
  return '';
}
/* motivo por el que no cabe (o '' si cabe) */
function noCabe(t, i, j, g, salvo) {
  const [w, h] = medidas(t, g);
  if (i < 1 || j < 1 || i + w > N - 1 || j + h > N - 1) return 'Fuera del mapa.';
  if (EDIFICIOS[t].cruza || EDIFICIOS[t].salto) return noCabeEnRio(t, i, j, g, salvo);
  const base = mapa.h[j * V + i], enCuesta = EDIFICIOS[t].suelo;
  for (let b = 0; b <= h; b++) for (let a = 0; a <= w; a++) {
    const d = Math.abs(mapa.h[(j + b) * V + i + a] - base);
    if (enCuesta ? d > 4 * Math.max(w, h) : d) return enCuesta ? 'Demasiada pendiente.' : 'El terreno no está llano: usa «Aplanar».';
  }
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    const k = (j + b) * N + i + a, otro = enCelda.get((i + a) + ',' + (j + b));
    if (mapa.t[k] === AGUA) return 'Ahí hay agua.';
    if (mapa.d[k]) return 'Quita antes los árboles o las rocas.';
    if (ajeno(otro, salvo)) return 'Ahí ya hay otro edificio.';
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
function ponEdificios(cambios) {
  for (const [id, e] of Object.entries(cambios)) {
    if (!trazo.edificios[id]) trazo.edificios[id] = [edificios[id] || null, e]; else trazo.edificios[id][1] = e;
    if (e) edificios[id] = e; else delete edificios[id];
  }
  indexar(); sucio = edSucios = true;
}
const ponEdificio = (id, e) => ponEdificios({[id]: e});
function guardar(terrenoCambios, edificiosCambios) {
  if (!editor()) return;
  enVuelo++; estado('Guardando…');
  const fallo = e => estado(e.code === 'permission-denied' ? 'No tienes permiso para guardar.' : 'No se ha podido guardar: ' + (e.code || e.message), true);
  const hecho = () => { if (--enVuelo === 0) estado('Guardado ✓'); };
  if (Object.keys(edificiosCambios).length) {
    /* si hay una obra sin confirmar, esto va detrás para no pisarla */
    const sube = () => datos.guardarEdificios(edificiosCambios).then(() => { if (!terrenoCambios.length) hecho(); }, e => { enVuelo--; fallo(e); });
    if (enObra.length) cola = cola.then(sube); else sube();
  }
  if (terrenoCambios.length) {
    const lote = terrenoCambios.slice();
    pendientes.push(lote);
    cola = cola.then(() => datos.guardarTerreno(lote)).then(() => { pendientes.splice(pendientes.indexOf(lote), 1); hecho(); }, e => { pendientes.splice(pendientes.indexOf(lote), 1); enVuelo--; fallo(e); });
  }
}
const MENSAJE = {cambiado: 'Otro editor ha cambiado algo de eso; no se ha hecho.', 'permission-denied': 'No tienes permiso.', 'sin-reino': 'El reino aún no está guardado; recarga la página.'};
/* obra que queda en el historial: se ve al momento y se deshace en pantalla si el servidor la rechaza */
function obrar(cambios, registro, alFallar, aviso) {
  const o = {cambios};
  enObra.push(o); enVuelo++; estado(aviso || 'Guardando…');
  cola = cola.then(() => datos.operar(cambios, registro)).then(() => {
    enObra.splice(enObra.indexOf(o), 1);
    if (--enVuelo === 0) estado(aviso ? aviso + ' Guardado ✓' : 'Guardado ✓');
  }, e => {
    enObra.splice(enObra.indexOf(o), 1); enVuelo--;
    for (const [id, [antes, despues]] of Object.entries(cambios)) if (firma(edificios[id]) === firma(despues)) { if (antes) edificios[id] = antes; else delete edificios[id]; }
    indexar(); sucio = edSucios = true; if (alFallar) alFallar(); marcarSeleccion(); pintaPanel(); pintaBotones();
    estado(MENSAJE[e.code] || 'No se ha podido: ' + (e.code || e.message), true);
  });
}
/* cierra el gesto en curso, que será un solo paso de deshacer; con `registro`, además, queda en el historial */
function cerrarTrazo(registro, aviso) {
  const t = trazo; trazo = null;
  if (!t || (!t.terreno.size && !Object.keys(t.edificios).length)) return;
  const lista = [...t.terreno.values()].filter(c => c[2] !== c[3]);
  const paso = {terreno: lista, edificios: t.edificios, registro};
  deshacer.push(paso); if (deshacer.length > 60) deshacer.shift();
  rehacer = [];
  if (registro) obrar(t.edificios, registro, () => { const k = deshacer.indexOf(paso); if (k >= 0) deshacer.splice(k, 1); }, aviso);
  else { guardar(lista.map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]]))); if (aviso) estado(aviso); }
  mini.cambiado(); pintaBotones();
}
/* descarta el gesto en curso sin guardarlo */
function anularTrazo() {
  const t = trazo; trazo = null;
  if (!t) return;
  for (const [id, [antes]] of Object.entries(t.edificios)) { if (antes) edificios[id] = antes; else delete edificios[id]; }
  indexar(); sucio = edSucios = true;
}
/* ---- cambios de habitantes: se ven al momento, se guardan en orden y entran en deshacer ---- */
function refrescaHabitantes() {
  pintaPoblacion();
  const cab = $('#hab-cab'); if (!cab) return;
  cab.innerHTML = hab.cabeceraHab(habs.grupos, totales().capacidad);
  for (const li of document.querySelectorAll('li.hab')) {
    const g = habs.grupos[li.dataset.g]; if (!g) continue;
    li.style.borderLeftColor = g.color;
    for (const c of li.querySelectorAll('[data-c]')) if (c !== document.activeElement) c.value = g[c.dataset.c];
    const cara = li.querySelector('.hab-cara'), valor = li.querySelector('.hab-valor'), rango = li.querySelector('[data-c=contento]');
    if (valor) { cara.textContent = hab.cara(g.contento); valor.textContent = g.contento; valor.style.color = rango.style.accentColor = hab.tono(g.contento); }
  }
}
function ponHabitantes(cambios, fallar) {
  for (const c of cambios) hab.aplicar(habs.grupos, c);
  if (cambios.some(c => !c.antes || !c.despues || ['cantidad', 'color', 'aspecto'].some(k => k in c.despues))) vida.cambiado();
  sucio = true;
  habEnCurso.push(cambios); enVuelo++; estado('Guardando…');
  cola = cola.then(async () => datos.cambiarHabitantes(cambios, await pideHabitantes())).then(() => {
    habEnCurso.splice(habEnCurso.indexOf(cambios), 1);
    if (--enVuelo === 0) estado('Guardado ✓');
  }, e => {
    habEnCurso.splice(habEnCurso.indexOf(cambios), 1); enVuelo--;
    for (const c of cambios.slice().reverse()) hab.aplicar(habs.grupos, hab.inverso(c));
    if (fallar) fallar(); vida.cambiado(); pintaPanel(); pintaBotones();
    estado(MENSAJE[e.code] || 'No se ha podido: ' + (e.code || e.message), true);
  });
}
/* un cambio nuevo (no viene de deshacer) */
function hacerHabitantes(cambio) {
  if (!editor()) return;
  const paso = {habitantes: [cambio], terreno: [], edificios: {}};
  deshacer.push(paso); if (deshacer.length > 60) deshacer.shift();
  rehacer = [];
  ponHabitantes([cambio], () => { const k = deshacer.indexOf(paso); if (k >= 0) deshacer.splice(k, 1); });
  pintaBotones();
}
function cambiaGrupo(id, campo, valor) {
  const g = habs.grupos[id];
  if (!g || g[campo] === valor) return refrescaHabitantes();
  hacerHabitantes({id, antes: {[campo]: g[campo]}, despues: {[campo]: valor}});
  refrescaHabitantes();
}
function aplicarPaso(de, a, haciaAtras) {
  if (!editor() || !de.length) return;
  const p = de[de.length - 1];
  if (p.habitantes) {
    const cambios = haciaAtras ? p.habitantes.map(hab.inverso) : p.habitantes;
    if (!cambios.every(c => hab.cuadra(habs.grupos, c))) { de.pop(); pintaBotones(); return estado('Eso ha cambiado desde entonces; no se puede.', true); }
    de.pop(); a.push(p);
    ponHabitantes(cambios, () => { const k = a.indexOf(p); if (k >= 0) a.splice(k, 1); });
    pintaPanel(); return pintaBotones();
  }
  if (Object.entries(p.edificios).some(([id, [antes, despues]]) => firma(edificios[id]) !== firma(haciaAtras ? despues : antes))) {
    de.pop(); pintaBotones(); return estado('Eso ha cambiado desde entonces; no se puede.', true);
  }
  de.pop(); a.push(p);
  trazo = vaciaTrazo();
  for (const c of p.terreno) celda(c[0], c[1], haciaAtras ? c[2] : c[3]);
  ponEdificios(Object.fromEntries(Object.entries(p.edificios).map(([id, v]) => [id, haciaAtras ? v[0] : v[1]])));
  const t = trazo; trazo = null;
  if (p.registro) obrar(t.edificios, {...p.registro, accion: haciaAtras ? 'deshacer' : 'rehacer', de: p.registro.accion}, () => { const k = a.indexOf(p); if (k >= 0) a.splice(k, 1); });
  else guardar([...t.terreno.values()].map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]])));
  /* la selección se conserva */
  colocando = null; arrastre = null; obra = null; sinFantasma(); marcarSeleccion(); pintaPanel(); mini.cambiado(); pintaBotones();
}

/* ================= herramientas ================= */
let modo = 'ver', sel = null, colocando = null, giroNuevo = 0, arrastre = null, obra = null;
let categoria = '', busqueda = '';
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
  const geo = geoEdificio(t, salvo ? edificios[salvo].nivel : 1, EDIFICIOS[t].muro && t !== 'puerta' ? 'poste' : '');
  verFantasma.ultimo = geo ? null : [t, i, j, g, salvo];      // sin modelo todavía: se repite al llegar
  if (geo) { fantasma.geometry = geo; colocacion(fantasma.matrix, postura(t, i, j, g), i + w / 2, j + h / 2, -g * Math.PI / 2); fantasma.matrix.elements[13] += 0.06; }
  fantasma.visible = !!geo;
  ponMarca(huella, t, i, j, g); huella.material.color.set(motivo ? '#ff5b4a' : '#4fe06a');
  sucio = true;
  return motivo;
}
const sinFantasma = () => { verFantasma.ultimo = null; fantasma.visible = huella.visible = false; sucio = true; };

/* los muros se levantan casilla a casilla mientras se arrastra (y se apuntan juntos al soltar) */
function levantar(p) {
  const t = colocando, [i, j] = esquina(t, giroNuevo, p);
  if (noCabe(t, i, j, giroNuevo)) return;
  if (!trazo) trazo = vaciaTrazo();
  ponEdificio(nuevoId(), {t, i, j, g: giroNuevo, nivel: 1, nombre: EDIFICIOS[t].nombre, desc: ''});
  estado(cuantos(Object.keys(trazo.edificios).length, t));
}
function cerrarMuro() {
  if (!trazo) return;
  const n = Object.keys(trazo.edificios).length;
  if (!n) { trazo = null; return; }
  cerrarTrazo({accion: 'construir', edificio: EDIFICIOS[colocando].nombre + (n > 1 ? ' × ' + n : ''), nivel: 1});
}
/* los demás edificios: se colocan y se confirma */
function situar(p) {
  const [i, j] = esquina(colocando, giroNuevo, p);
  obra = {i, j, motivo: verFantasma(colocando, i, j, giroNuevo)};
}
const motivoObra = () => obra ? obra.motivo : 'Toca donde quieras ponerlo.';
function confirmarObra() {
  if (!colocando || !obra) return;
  obra.motivo = noCabe(colocando, obra.i, obra.j, giroNuevo);
  if (obra.motivo) return estado(obra.motivo, true);
  const t = colocando;
  trazo = vaciaTrazo();
  ponEdificio(nuevoId(), {t, i: obra.i, j: obra.j, g: giroNuevo, nivel: 1, nombre: EDIFICIOS[t].nombre, desc: ''});
  cerrarTrazo({accion: 'construir', edificio: EDIFICIOS[t].nombre, nivel: 1});
  obra = null; sinFantasma();
  if (EDIFICIOS[t].unico) colocando = null;
  pintaPanel();
}

/* ---- niveles: de uno o de muchos a la vez, siempre en un solo paso ---- */
/* modo: {suma: 1 | -1} · {a: n} (exactamente n) */
function destino(e, modo) {
  const n = e.nivel || 1, max = nivelMax(e.t);
  const d = modo.suma ? n + modo.suma : modo.a;
  return Math.max(1, Math.min(max, d));
}
function cambiarNivel(ids, modo) {
  if (!editor()) return;
  ids = ids.filter(id => edificios[id]);
  const nuevos = {}; let tope = LIMITE_CASA_REAL ? nivelReal() : 99, frenados = 0;
  /* con el límite activado, la casa real va primero: su nivel nuevo vale para los demás */
  for (const id of [...ids].sort((a, b) => (edificios[b].t === 'casa_real') - (edificios[a].t === 'casa_real'))) {
    const e = edificios[id], n = e.nivel || 1;
    let d = destino(e, modo);
    if (e.t === 'casa_real') { if (LIMITE_CASA_REAL) tope = d; }
    else if (d > n && d > tope) { d = Math.max(n, tope); frenados++; }
    if (d !== n) nuevos[id] = {...e, nivel: d};
  }
  const k = Object.keys(nuevos).length, resto = ids.length - k;
  const subidos = Object.entries(nuevos).filter(([id, e]) => e.nivel > (edificios[id].nivel || 1)).length;
  let aviso = !k ? 'No ha cambiado nada' : subidos === k ? (k === 1 ? 'Mejorado 1' : 'Mejorados ' + k) : !subidos ? (k === 1 ? 'Bajado 1' : 'Bajados ' + k) : 'Cambiados ' + k;
  if (frenados) aviso += '; ' + frenados + ' no pueden pasar del nivel de la casa real';
  if (resto - frenados > 0) aviso += '; ' + (resto - frenados) + (modo.suma === 1 ? ' ya al máximo' : modo.suma === -1 ? ' ya al mínimo' : ' ya estaban así');
  aviso += '.';
  if (ids.length === 1 && k === 1) aviso = Object.values(nuevos)[0].nombre + ': nivel ' + Object.values(nuevos)[0].nivel + '.';
  if (!k) { estado(aviso, true); return pintaPanel(); }
  const tipos = new Set(Object.values(nuevos).map(e => e.t)), t = [...tipos][0];
  const niveles = new Set(Object.values(nuevos).map(e => e.nivel));
  const que = k === 1 ? Object.values(nuevos)[0].nombre : tipos.size === 1 ? EDIFICIOS[t].nombre + ' × ' + k : k + ' edificios';
  trazo = vaciaTrazo(); ponEdificios(nuevos);
  cerrarTrazo({accion: subidos === k ? 'mejorar' : !subidos ? 'bajar' : 'nivel', edificio: que, nivel: niveles.size === 1 ? [...niveles][0] : 0}, aviso);
  marcarSeleccion(); pintaPanel();
}

/* ---- girar y derribar varios ---- */
function derribar(ids) {
  if (!editor()) return;
  const van = ids.filter(id => edificios[id] && edificios[id].t !== 'casa_real'), queda = ids.length - van.length;
  if (!van.length) return estado('La casa real no se puede derribar.', true);
  const e = edificios[van[0]];
  if (!confirm((van.length === 1 ? '¿Derribar «' + e.nombre + '»?' : '¿Derribar los ' + van.length + ' seleccionados?') + (queda ? ' (La casa real se queda.)' : ''))) return;
  const tipos = new Set(van.map(id => edificios[id].t));
  const que = van.length === 1 ? e.nombre : tipos.size === 1 ? EDIFICIOS[e.t].nombre + ' × ' + van.length : van.length + ' edificios';
  trazo = vaciaTrazo(); ponEdificios(Object.fromEntries(van.map(id => [id, null])));
  cerrarTrazo({accion: 'derribar', edificio: que, nivel: 0});
  marcados.clear(); sel = null; seleccion.visible = false; marcarSeleccion(); pintaPanel();
}
/* cada uno sobre sí mismo; el que no quepa girado se queda como estaba */
function girarCadaUno() {
  if (!editor() || !marcados.size) return;
  trazo = vaciaTrazo(); let no = 0;
  for (const id of marcados) {
    const e = edificios[id], g = (e.g + 1) % 4, [w, h] = medidas(e.t, e.g), [W, H] = medidas(e.t, g);
    const i = Math.round(e.i + (w - W) / 2), j = Math.round(e.j + (h - H) / 2);
    if (noCabe(e.t, i, j, g, id)) { no++; continue; }
    ponEdificio(id, {...e, g, i, j});
  }
  cerrarTrazo(null, no ? no + ' no caben girados y se quedan como estaban.' : '');
  marcarSeleccion(); pintaPanel();
}
/* cambia de sitio a todos los marcados a la vez, o a ninguno */
function recolocar(nuevos) {
  const ids = new Set(Object.keys(nuevos)), usadas = new Set();
  let no = 0, motivo = '';
  for (const e of Object.values(nuevos)) {
    const m = noCabe(e.t, e.i, e.j, e.g, ids), [w, h] = medidas(e.t, e.g);
    let pisa = false;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const c = (e.i + a) + ',' + (e.j + b); if (usadas.has(c)) pisa = true; usadas.add(c); }
    if (m || pisa) { no++; motivo = m || 'Se pisan entre ellos.'; }
  }
  if (no) return estado((no === 1 ? 'Uno no cabe: ' : no + ' no caben. ') + motivo, true);
  trazo = vaciaTrazo(); ponEdificios(nuevos); cerrarTrazo(); marcarSeleccion(); pintaPanel();
}
/* el conjunto entero gira 90° alrededor de su centro */
function girarConjunto() {
  if (!editor() || !marcados.size) return;
  const lista = [...marcados].map(id => [id, edificios[id], medidas(edificios[id].t, edificios[id].g)]);
  const x0 = Math.min(...lista.map(([, e]) => e.i)), z0 = Math.min(...lista.map(([, e]) => e.j));
  const W = Math.max(...lista.map(([, e, m]) => e.i + m[0])) - x0, H = Math.max(...lista.map(([, e, m]) => e.j + m[1])) - z0;
  const X = Math.round(x0 + (W - H) / 2), Z = Math.round(z0 + (H - W) / 2);
  recolocar(Object.fromEntries(lista.map(([id, e, [, h]]) => [id, {...e, g: (e.g + 1) % 4, i: X + H - (e.j - z0) - h, j: Z + (e.i - x0)}])));
}
const desplazados = (di, dj) => Object.fromEntries([...marcados].map(id => [id, {...edificios[id], i: edificios[id].i + di, j: edificios[id].j + dj}]));

/* ---- arrastrar el grupo: se ve una copia translúcida y las huellas en verde o rojo ---- */
const materialCopia = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, transparent: true, opacity: 0.75, depthWrite: false});
function empiezaGrupo(p) {
  const g = {x: Math.round(p.x), z: Math.round(p.z), di: 0, dj: 0, copias: []};
  for (const malla of grupoEd.children) {
    const k = [];
    malla.userData.ids.forEach((id, n) => { if (marcados.has(id)) k.push([n, id]); });
    if (!k.length) continue;
    const copia = new THREE.InstancedMesh(malla.geometry, materialCopia, k.length);
    copia.frustumCulled = false;
    g.copias.push({copia, base: k.map(([n, id]) => { const M = new THREE.Matrix4(); malla.getMatrixAt(n, M); return [id, M]; })});
  }
  return g;
}
function mueveGrupo(g, p) {
  const di = Math.round(p.x) - g.x, dj = Math.round(p.z) - g.z;
  if (di === g.di && dj === g.dj) return;
  g.di = di; g.dj = dj;
  vaciar(grupoArrastre);
  if (!di && !dj) { sucio = true; return; }
  const nuevos = desplazados(di, dj), bien = [], mal = [], alza = {}, T = new THREE.Matrix4();
  for (const [id, e] of Object.entries(nuevos)) {
    const fuera = noCabe(e.t, e.i, e.j, e.g, marcados);
    if (fuera === 'Fuera del mapa.') { alza[id] = 0; continue; }
    (fuera ? mal : bien).push(e);
    const a = edificios[id];
    alza[id] = postura(e.t, e.i, e.j, e.g).y - postura(a.t, a.i, a.j, a.g).y + 0.06;
  }
  for (const {copia, base} of g.copias) {
    const nueva = new THREE.InstancedMesh(copia.geometry, materialCopia, base.length);
    base.forEach(([id, M], n) => nueva.setMatrixAt(n, T.makeTranslation(di, alza[id], dj).multiply(M)));
    nueva.frustumCulled = false; grupoArrastre.add(nueva);
  }
  ponHuellas(grupoArrastre, bien, marcasBien); ponHuellas(grupoArrastre, mal, marcasMal);
  sucio = true;
}
const finGrupo = () => { vaciar(grupoArrastre); sucio = true; };

/* ---- marcar ---- */
function alternar(id) {
  if (!id) return;
  if (marcados.has(id)) marcados.delete(id); else marcados.add(id);
  marcarSeleccion(); pintaPanel();
}
/* al empezar a marcar, lo que estuviera elegido entra en la selección */
function empiezaSeleccion() {
  if (sel && edificios[sel]) marcados.add(sel);
  sel = null; seleccion.visible = false; colocando = null; obra = null; verDatos = verHistorial = verTipos = verHab = false; sinFantasma();
}
function deseleccionar() { marcados.clear(); moverGrupo = false; marcarSeleccion(); pintaPanel(); }
function marcarTipo(t) { empiezaSeleccion(); for (const id of delTipo(t)) marcados.add(id); marcarSeleccion(); pintaPanel(); }
const lazoDiv = document.createElement('div'); lazoDiv.className = 'r-lazo'; lazoDiv.hidden = true; $('#escena').appendChild(lazoDiv);
function pintaLazo(a, e) {
  const r = $('#escena').getBoundingClientRect();
  Object.assign(lazoDiv.style, {left: Math.min(a.x, e.clientX) - r.left + 'px', top: Math.min(a.y, e.clientY) - r.top + 'px', width: Math.abs(e.clientX - a.x) + 'px', height: Math.abs(e.clientY - a.y) + 'px'});
  lazoDiv.hidden = false;
}
/* marca todo lo que tenga el centro dentro del rectángulo de pantalla */
function marcarZona(a, e) {
  const r = lienzo.getBoundingClientRect(), v = new THREE.Vector3();
  const x0 = Math.min(a.x, e.clientX), x1 = Math.max(a.x, e.clientX), y0 = Math.min(a.y, e.clientY), y1 = Math.max(a.y, e.clientY);
  for (const [id, b] of Object.entries(edificios)) {
    if (!EDIFICIOS[b.t]) continue;
    const [w, h] = medidas(b.t, b.g);
    v.set(b.i + w / 2, postura(b.t, b.i, b.j, b.g).y + 0.4, b.j + h / 2).project(cam.camara);
    const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
    if (v.z < 1 && x >= x0 && x <= x1 && y >= y0 && y <= y1) marcados.add(id);
  }
  marcarSeleccion(); pintaPanel();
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
      if (pincel.suelo === CAMINO || (pincel.suelo !== AGUA && mapa.d[k] === PIEDRA_RIO)) celda('d', k, 0);
    } else if (pincel.accion === 'quitar') celda('d', k, 0);
    else if (pincel.adorno === PIEDRA_RIO ? mapa.t[k] === AGUA : mapa.t[k] !== AGUA && mapa.t[k] !== CAMINO) {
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
  if (marcados.size) { marcados.clear(); marcarSeleccion(); }
  pintaPanel(); sucio = true;
}
function soltar() { colocando = null; arrastre = null; obra = null; verHistorial = false; verDatos = false; verTipos = false; verHab = false; varios = false; moverGrupo = false; lazoDiv.hidden = true; finGrupo(); sinFantasma(); seleccionar(null); pintaBotones(); }
function girarSel() {
  if (colocando) { giroNuevo = (giroNuevo + 1) % 4; sucio = true; if (obra) { obra.motivo = verFantasma(colocando, obra.i, obra.j, giroNuevo); pintaPanel(); } return; }
  const e = edificios[sel];
  if (!e || !editor()) return;
  const g = (e.g + 1) % 4, [w, h] = medidas(e.t, e.g), [W, H] = medidas(e.t, g);
  const i = Math.round(e.i + (w - W) / 2), j = Math.round(e.j + (h - H) / 2), motivo = noCabe(e.t, i, j, g, sel);
  if (motivo) return estado('No se puede girar: ' + motivo, true);
  trazo = vaciaTrazo(); ponEdificio(sel, {...e, g, i, j}); cerrarTrazo(); pintaPanel();
}
const herramienta = {
  pulsar(e) {
    if (!editor() || !mapaListo) return false;
    const tecla = e.ctrlKey || e.metaKey || e.shiftKey;
    if (modo !== 'terreno' && !colocando) {
      /* mover el grupo: con «Mover», o arrastrando con el ratón uno ya marcado */
      if (marcados.size && (moverGrupo || (!tecla && e.pointerType === 'mouse' && marcados.has(edificioBajo(e))))) {
        const p = celdaBajo(e);
        if (p) { arrastre = {grupo: empiezaGrupo(p)}; return true; }
      }
      if (varios || tecla) { arrastre = {lazo: {x: e.clientX, y: e.clientY}}; return true; }
    }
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
      if (EDIFICIOS[colocando].tramo) { trazo = null; levantar(p); } else situar(p);
      return true;
    }
    if (modo === 'construir' && sel && edificioBajo(e) === sel) { arrastre = {id: sel, motivo: '', i: null}; return true; }
    return false;
  },
  arrastrar(e) {
    const p = celdaBajo(e);
    if (arrastre && arrastre.lazo) return pintaLazo(arrastre.lazo, e);
    if (!p) return;
    if (arrastre && arrastre.grupo) return mueveGrupo(arrastre.grupo, p);
    if (arrastre) {
      const x = edificios[arrastre.id];
      [arrastre.i, arrastre.j] = esquina(x.t, x.g, p);
      arrastre.motivo = verFantasma(x.t, arrastre.i, arrastre.j, x.g, arrastre.id);
      return;
    }
    puntoPincel = p;
    if (modo === 'terreno') verPincel(p);
    else if (colocando) { if (EDIFICIOS[colocando].tramo) levantar(p); else situar(p); }
  },
  soltar(e, fueToque) {
    clearInterval(golpeando); golpeando = null;
    if (arrastre && arrastre.lazo) {
      const a = arrastre.lazo; arrastre = null; lazoDiv.hidden = true;
      if (!fueToque) { empiezaSeleccion(); return marcarZona(a, e); }
      const id = edificioBajo(e);
      if (id) { empiezaSeleccion(); alternar(id); } else pintaPanel();
      return;
    }
    if (arrastre && arrastre.grupo) {
      const g = arrastre.grupo; arrastre = null; finGrupo();
      if (g.di || g.dj) { moverGrupo = false; recolocar(desplazados(g.di, g.dj)); return pintaPanel(); }
      if (fueToque && !moverGrupo) { if (varios) alternar(edificioBajo(e)); else seleccionar(edificioBajo(e)); }
      return;
    }
    if (modo === 'terreno') { cerrarTrazo(); if (movil) pincelMarca.visible = false; mini.cambiado(); sucio = true; return; }
    if (arrastre) {
      const a = arrastre, x = edificios[a.id]; arrastre = null; sinFantasma();
      if (a.i === null || !x || (a.i === x.i && a.j === x.j)) return;
      if (a.motivo) return estado(a.motivo, true);
      trazo = vaciaTrazo(); ponEdificio(a.id, {...x, i: a.i, j: a.j}); cerrarTrazo(); pintaPanel(); return;
    }
    if (colocando) { if (EDIFICIOS[colocando].tramo) { cerrarMuro(); sinFantasma(); } else pintaPanel(); }
  },
  cancelar() {                          // llega un segundo dedo: se descarta lo que no se haya soltado
    clearInterval(golpeando); golpeando = null; arrastre = null; lazoDiv.hidden = true; finGrupo(); sinFantasma(); pincelMarca.visible = false;
    if (colocando && EDIFICIOS[colocando].tramo) anularTrazo(); else cerrarTrazo();
  },
  toque(e) { if (mapaListo && modo !== 'terreno') seleccionar(edificioBajo(e)); },
  pasar(e) {
    if (!editor() || !mapaListo || e.pointerType !== 'mouse') return;
    if (modo === 'terreno') { puntoPincel = celdaBajo(e); verPincel(puntoPincel); }
    else if (modo === 'construir' && colocando && !obra) { puntoPincel = celdaBajo(e); if (puntoPincel) verFantasma(colocando, ...esquina(colocando, giroNuevo, puntoPincel), giroNuevo); }
  }
};
/* rectángulo que ocupan unos edificios, para encuadrarlos con el teclado numérico */
function marco(ids) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const id of ids) {
    const e = edificios[id]; if (!e || !EDIFICIOS[e.t]) continue;
    const [w, h] = medidas(e.t, e.g);
    x0 = Math.min(x0, e.i); x1 = Math.max(x1, e.i + w); z0 = Math.min(z0, e.j); z1 = Math.max(z1, e.j + h);
  }
  return x0 > x1 ? null : {x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2};
}
const ctrl = gestos(lienzo, cam, herramienta, {aviso: t => estado(t), seleccion: () => marco(marcados.size ? marcados : sel ? [sel] : []), todo: () => marco(Object.keys(edificios)) || {x: 100, z: 101, r: 40}});
ayudaControles($('#escena'), ctrl, {teclado: [['W A S D, flechas', 'Desplazar'], ['Q · E', 'Girar'], ['R', 'Girar lo elegido'], ['Supr', 'Derribar'], ['Ctrl + Z / Y', 'Deshacer y rehacer'], ['Ctrl/Mayús + clic', 'Elegir varios']],
  tactil: 'Con «Terreno», un dedo pinta; al construir, coloca; con «Seleccionar varios», marca una zona. Para moverte entonces, usa dos dedos o el minimapa.'});

/* ================= interfaz ================= */
function pintaBotones() {
  $('#deshacer').disabled = !deshacer.length; $('#rehacer').disabled = !rehacer.length;
  document.body.classList.toggle('es-editor', editor());
  $('#cuadricula').classList.toggle('on', verRejilla);
  $('#varios').classList.toggle('on', varios);
  $('#vida').classList.toggle('on', verVida);
  for (const b of document.querySelectorAll('[data-modo]')) b.classList.toggle('on', b.dataset.modo === modo);
}
function ficha() {
  const e = edificios[sel], c = EDIFICIOS[e.t], [w, h] = medidas(e.t, e.g), n = e.nivel || 1;
  let out = '<div class="cab"><h2>' + esc(e.nombre) + '</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<p class="chico">' + esc(c.nombre) + ' · ' + esc(c.cat) + ' · <b>nivel ' + n + '</b> de ' + nivelMax(e.t) + ' · ' + w + '×' + h + '</p>';
  const suma = textoAporta(aporta(e));
  if (suma) out += '<p class="chico">Aporta al reino: ' + suma + '</p>';
  if (!editor()) return out + '<p>' + (esc(e.desc) || '<span class="chico">Sin descripción.</span>') + '</p>';
  const max = nivelMax(e.t);
  if (max > 1) {
    const frena = LIMITE_CASA_REAL && e.t !== 'casa_real' && n >= nivelReal();
    out += '<div class="mejora">' + imagen(e.t, Math.min(max, n + 1)) + '<div><button type="button" data-a="mejorar"' + (frena || n >= max ? ' disabled' : '') + '>⬆ Mejorar</button>' +
      '<button type="button" data-a="bajar"' + (n <= 1 ? ' disabled' : '') + '>⬇ Bajar nivel</button>' +
      '<select id="f-nivel" aria-label="Nivel">' + [1, 2, 3, 4, 5].map(k => '<option value="' + k + '"' + (k === n ? ' selected' : '') + '>Nivel ' + k + '</option>').join('') + '</select>' +
      (frena && n < max ? '<p class="chico aviso">Antes hay que mejorar la casa real (está en el nivel ' + nivelReal() + ').</p>' : '') +
      (n < max ? (textoAporta(aporta(e, n + 1)) ? '<p class="chico">Con un nivel más: ' + textoAporta(aporta(e, n + 1)) + '</p>' : '') : '<p class="chico">Nivel máximo.</p>') + '</div></div>';
  }
  const grupo = delTipo(e.t).length;
  if (grupo > 1) {
    const nombre = todos(e.t) + esc(plural(e.t).toLowerCase());
    if (max > 1) out += '<div class="fila grupo"><button type="button" data-a="tipo-mejorar">⬆ Mejorar ' + nombre + ' (' + grupo + ')</button>' +
      '<button type="button" data-a="tipo-bajar">⬇ Bajar ' + nombre + '</button><select id="f-destino" aria-label="Poner a nivel ' + nombre + '">' + opcionesNivel.replace('Poner a nivel…', (EDIFICIOS[e.t].fem ? 'Todas' : 'Todos') + ' a nivel…') + '</select></div>';
    out += '<div class="fila"><button type="button" data-a="tipo-marcar">☑ Seleccionar ' + todos(e.t) + 'de este tipo</button></div>';
  }
  out += '<label>Nombre<input id="f-nombre" maxlength="60" value="' + esc(e.nombre) + '"></label><label>Descripción<textarea id="f-desc" rows="2" maxlength="800">' + esc(e.desc) + '</textarea></label>' +
    '<div class="fila"><button type="button" data-a="mover">✥ Mover</button><button type="button" data-a="girar">↻ Girar</button>' +
    (e.t === 'casa_real' ? '' : '<button type="button" class="rojo" data-a="derribar">🗑 Derribar</button>') + '</div>';
  return out;
}
const opcionesNivel = '<option value="">Poner a nivel…</option>' + [1, 2, 3, 4, 5].map(k => '<option value="' + k + '">Nivel ' + k + '</option>').join('');
const cabecera = (titulo, cerrar) => '<div class="cab"><h2>' + titulo + '</h2><button type="button" class="x" data-a="' + (cerrar || 'cerrar') + '" aria-label="Cerrar">✕</button></div>';
function panelSeleccion() {
  const n = marcados.size;
  if (!n) return cabecera('Seleccionar varios') + '<p class="chico">Toca edificios o decoraciones para añadirlos, o arrastra para marcar una zona. Para mover la vista, usa dos dedos, las flechas o el minimapa.</p>';
  const por = {};
  for (const id of marcados) por[edificios[id].t] = (por[edificios[id].t] || 0) + 1;
  return cabecera(n === 1 ? '1 seleccionado' : n + ' seleccionados') +
    '<p class="chico">' + Object.entries(por).sort((a, b) => b[1] - a[1]).map(([t, k]) => cuantos(k, t)).join(', ') + '</p>' +
    '<div class="fila"><button type="button" data-a="sel-subir">⬆ Subir nivel</button><button type="button" data-a="sel-bajar">⬇ Bajar nivel</button><select id="f-sel-nivel" aria-label="Poner a nivel">' + opcionesNivel + '</select></div>' +
    '<div class="fila"><button type="button" data-a="sel-mover" class="' + (moverGrupo ? 'on' : '') + '">✥ Mover</button><button type="button" data-a="sel-girar">↻ Girar cada uno</button>' +
    '<button type="button" data-a="sel-conjunto">⟳ Girar el conjunto</button><button type="button" class="rojo" data-a="sel-derribar">🗑 Derribar</button><button type="button" data-a="sel-nada">Deseleccionar todo</button></div>' +
    (moverGrupo ? '<p class="chico">Arrastra en el mapa para llevar el grupo a su nuevo sitio.</p>' : '');
}
function panelTipos() {
  const por = {};
  for (const e of Object.values(edificios)) if (EDIFICIOS[e.t]) { const p = por[e.t] || (por[e.t] = [0, 0, 0, 0, 0]); p[(e.nivel || 1) - 1]++; }
  const filas = Object.keys(EDIFICIOS).filter(t => por[t]).map(t => {
    const p = por[t], total = p.reduce((a, b) => a + b, 0), uno = nivelMax(t) === 1;
    return '<li data-tipo="' + t + '"><span><b>' + esc(total === 1 ? EDIFICIOS[t].nombre : plural(t)) + '</b> (' + total + ')<small>' +
      (uno ? 'Un solo nivel' : p.map((k, n) => k ? k + ' en nivel ' + (n + 1) : '').filter(Boolean).join(' · ')) + '</small></span>' +
      (editor() ? '<span class="botones">' + (uno ? '' : '<button type="button" data-a="t-subir" title="Subir un nivel ' + todos(t) + 'de este tipo">⬆ +1</button><button type="button" data-a="t-bajar" title="Bajar un nivel ' + todos(t) + 'de este tipo">⬇ −1</button><select data-poner aria-label="Poner a nivel">' + opcionesNivel + '</select>') +
        '<button type="button" data-a="t-marcar" title="Seleccionar ' + todos(t) + 'de este tipo">☑</button></span>' : '') + '</li>';
  });
  return cabecera('Por tipo') + '<ul class="tipos">' + filas.join('') + '</ul>';
}
const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function tarjetas() {
  const q = plano(busqueda.trim());
  const lista = Object.entries(EDIFICIOS).filter(([, x]) => (!categoria || x.cat === categoria) && (!q || plano(x.nombre + ' ' + x.cat).includes(q)));
  return lista.map(([k, x]) => {
    const hecho = x.unico && Object.values(edificios).some(e => e.t === k);
    return '<button type="button" class="obra" data-t="' + k + '"' + (hecho ? ' disabled' : '') + '>' + imagen(k, 1) + '<b>' + x.nombre + '</b><small>' + (hecho ? 'Ya la tenéis' : x.w + '×' + x.h + (x.hab ? ' · ' + x.hab[0] + ' hab.' : '')) + '</small></button>';
  }).join('') || '<p class="chico">Nada con ese nombre.</p>';
}
const VERBO = {construir: 'construyó', mejorar: 'mejoró', bajar: 'bajó de nivel', nivel: 'cambió de nivel', vender: 'vendió', derribar: 'derribó', deshacer: 'deshizo', rehacer: 'rehízo'};
function panelHistorial() {
  return cabecera('Historial de obras') +
    (historial === null ? '<p class="chico">Cargando…</p>' : historial.length ? '<ul class="hist">' + historial.map(h => '<li><span><b>' + esc(h.quien || 'Alguien') + '</b> ' + (VERBO[h.accion] || esc(h.accion)) + (h.de ? ' (' + esc(VERBO[h.de] ? 'lo que ' + VERBO[h.de] : h.de) + ')' : '') + ': ' + esc(h.edificio) + (h.nivel && ['mejorar', 'bajar', 'nivel'].includes(h.accion) ? ' a nivel ' + h.nivel : '') +
      '<small>' + new Date(h.fecha).toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) + '</small></span></li>').join('') + '</ul>' : '<p class="chico">Todavía no hay obras apuntadas.</p>');
}
function pintaPanel() {
  const panel = $('#panel');
  let html = '';
  if (sel && !edificios[sel]) sel = null;
  const e = edificios[sel];
  if (e) ponMarca(seleccion, e.t, e.i, e.j, e.g); else seleccion.visible = false;
  if (editor() && modo === 'terreno') {    const boton = (a, t) => '<button type="button" data-accion="' + a + '" class="' + (pincel.accion === a ? 'on' : '') + '">' + t + '</button>';
    html = '<div class="fila">' + boton('subir', '▲ Subir') + boton('bajar', '▼ Bajar') + boton('aplanar', '▬ Aplanar') + boton('suelo', '🖌 Suelo') + boton('adorno', '🌲 Árboles y rocas') + boton('quitar', '✖ Quitar') + '</div>';
    if (pincel.accion === 'suelo') html += '<div class="fila">' + SUELOS.map((s, k) => '<button type="button" data-suelo="' + k + '" class="' + (pincel.suelo === k ? 'on' : '') + '"><i style="background:' + s[1] + '"></i>' + (k === AGUA ? 'Río / agua' : s[0]) + '</button>').join('') + '</div>';
    if (pincel.accion === 'adorno') html += '<div class="fila">' + ADORNOS.map((n, k) => k ? '<button type="button" data-adorno="' + k + '" class="' + (pincel.adorno === k ? 'on' : '') + '">' + n + '</button>' : '').join('') + '</div>';
    html += '<label class="rango">Pincel <input type="range" id="radio" min="1" max="9" value="' + pincel.radio + '"><b id="radio-v">' + pincel.radio + '</b></label>' +
      '<p class="chico">Arrastra para pintar. Para mover la vista, rueda pulsada (o dos dedos), el minimapa o las flechas.</p>';
  } else if (verHab) html = hab.panelHabitantes(habs, totales().capacidad, editor(), verHabHist);
  else if (verDatos) html = panelDatos();
  else if (verHistorial) html = panelHistorial();
  else if (verTipos) html = panelTipos();
  else if (editor() && (varios || marcados.size)) html = panelSeleccion();
  else if (sel) html = ficha();
  else if (editor() && modo === 'construir' && colocando) {
    const muro = EDIFICIOS[colocando].tramo, motivo = muro ? '' : motivoObra();
    html = '<div class="fila colocando"><b>' + EDIFICIOS[colocando].nombre + '</b>' +
      (muro ? '' : '<button type="button" class="si" data-a="confirmar"' + (motivo ? ' disabled' : '') + '>✔ Construir</button>') +
      '<button type="button" data-a="girar">↻</button><button type="button" data-a="otro">☰ Otro</button><button type="button" data-a="cerrar">✕ Terminar</button></div>' +
      '<p class="chico' + (motivo && obra ? ' aviso' : '') + '">' + (motivo || (muro ? 'Arrastra para ir poniéndolo.' : 'Arrastra para ajustar el sitio y pulsa «Construir».')) + '</p>';
  } else if (editor() && modo === 'construir') {    html = '<input type="search" id="buscar" placeholder="Buscar edificio…" value="' + esc(busqueda) + '" autocomplete="off">' +
      '<div class="cats">' + ['', ...CATEGORIAS].map(c => '<button type="button" data-cat="' + c + '" class="' + (categoria === c ? 'on' : '') + '">' + (c || 'Todo') + '</button>').join('') + '</div>' +
      '<div class="obras" id="obras">' + tarjetas() + '</div>';
  }
  /* al repintar la misma vista no se pierde el desplazamiento de la lista */
  const vista = verHab ? 'hab' : verTipos ? 'tipos' : verHistorial ? 'historial' : '', arriba = vista && panel.dataset.vista === vista ? panel.scrollTop : 0;
  pintaPoblacion();
  panel.innerHTML = html; panel.hidden = !html; panel.dataset.vista = vista; panel.scrollTop = arriba;
  sucio = true;
}
$('#panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.h) {
    const li = b.closest('li.hab'), id = li && li.dataset.g, g = id && habs.grupos[id];
    if (d.h === 'historial') { verHabHist = !verHabHist; return pintaPanel(); }
    if (!editor()) return;
    if (d.h === 'mas' || d.h === 'menos') { if (g) cambiaGrupo(id, 'cantidad', hab.entero(g.cantidad + (d.h === 'mas' ? 1 : -1), hab.MAX_CANTIDAD)); return; }
    if (d.h === 'quitar') { if (!g || !confirm('¿Quitar el grupo «' + g.nombre + '» (' + g.cantidad + ')? Se puede deshacer con ↶.')) return; hacerHabitantes({id, antes: {...g}, despues: null}); }
    if (d.h === 'nuevo') {
      const l = hab.lista(habs.grupos);
      hacerHabitantes({id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), antes: null,
        despues: {nombre: 'Grupo nuevo', cantidad: 0, icono: hab.ICONOS[0], color: hab.COLORES[l.length % hab.COLORES.length], aspecto: 'humano', contento: 50, nota: '', orden: l.reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1}});
    }
    return pintaPanel();
  }
  if ('cat' in d) categoria = d.cat;
  else if (d.accion) pincel.accion = d.accion;
  else if (d.suelo) pincel.suelo = +d.suelo;
  else if (d.adorno) pincel.adorno = +d.adorno;
  else if (d.t) { colocando = d.t; obra = null; }
  else if (d.a === 'otro') { colocando = null; obra = null; sinFantasma(); }
  else if (d.a === 'confirmar') return confirmarObra();
  else if (d.a === 'mejorar') return cambiarNivel([sel], {suma: 1});
  else if (d.a === 'bajar') return cambiarNivel([sel], {suma: -1});
  else if (d.a === 'tipo-mejorar') return cambiarNivel(delTipo(edificios[sel].t), {suma: 1});
  else if (d.a === 'tipo-bajar') return cambiarNivel(delTipo(edificios[sel].t), {suma: -1});
  else if (d.a === 'tipo-marcar') return marcarTipo(edificios[sel].t);
  else if (d.a === 't-subir') return cambiarNivel(delTipo(b.closest('li').dataset.tipo), {suma: 1});
  else if (d.a === 't-bajar') return cambiarNivel(delTipo(b.closest('li').dataset.tipo), {suma: -1});
  else if (d.a === 't-marcar') return marcarTipo(b.closest('li').dataset.tipo);
  else if (d.a === 'sel-subir') return cambiarNivel([...marcados], {suma: 1});
  else if (d.a === 'sel-bajar') return cambiarNivel([...marcados], {suma: -1});
  else if (d.a === 'sel-mover') moverGrupo = !moverGrupo;
  else if (d.a === 'sel-girar') return girarCadaUno();
  else if (d.a === 'sel-conjunto') return girarConjunto();
  else if (d.a === 'sel-derribar') return derribar([...marcados]);
  else if (d.a === 'sel-nada') return deseleccionar();
  else if (d.a === 'cerrar') return soltar();
  else if (d.a === 'girar') return girarSel();
  else if (d.a === 'derribar') return derribar([sel]);
  else if (d.a === 'mover') { modo = 'construir'; pintaBotones(); estado('Arrástralo a su nuevo sitio.'); return; }
  pintaPanel();
});
$('#panel').addEventListener('input', e => {
  if (e.target.dataset.c === 'contento') {          // la cara cambia mientras se arrastra; se guarda al soltar
    const li = e.target.closest('li.hab'), v = +e.target.value;
    li.querySelector('.hab-cara').textContent = hab.cara(v);
    const t = li.querySelector('.hab-valor'); t.textContent = v; t.style.color = e.target.style.accentColor = hab.tono(v);
  }
  if (e.target.id === 'radio') { pincel.radio = +e.target.value; $('#radio-v').textContent = pincel.radio; }
  if (e.target.id === 'buscar') { busqueda = e.target.value; $('#obras').innerHTML = tarjetas(); }
});
$('#panel').addEventListener('change', e => {
  const n = +e.target.value;
  const campo_h = e.target.dataset.c;
  if (campo_h) {
    const id = e.target.closest('li.hab').dataset.g, g = habs.grupos[id];
    if (!g || !editor()) return;
    let v = e.target.value;
    if (campo_h === 'cantidad') v = v.trim() === '' ? g.cantidad : hab.entero(v, hab.MAX_CANTIDAD);
    else if (campo_h === 'contento') v = hab.entero(v, 100);
    else if (campo_h === 'nombre') v = v.trim() || g.nombre;
    else if (campo_h === 'nota') v = v.trim();
    if (campo_h === 'cantidad' || campo_h === 'nombre') e.target.value = v;
    return cambiaGrupo(id, campo_h, v);
  }
  if (e.target.id === 'f-nivel') { cambiarNivel([sel], {a: n}); return; }
  if (e.target.id === 'f-destino') { if (n) cambiarNivel(delTipo(edificios[sel].t), {a: n}); return; }
  if (e.target.id === 'f-sel-nivel') { if (n) cambiarNivel([...marcados], {a: n}); return; }
  if ('poner' in e.target.dataset) { if (n) cambiarNivel(delTipo(e.target.closest('li').dataset.tipo), {a: n}); return; }
  const x = edificios[sel];
  if (!x || (e.target.id !== 'f-nombre' && e.target.id !== 'f-desc')) return;
  const campo = e.target.id === 'f-nombre' ? 'nombre' : 'desc', valor = e.target.value.trim() || (campo === 'nombre' ? EDIFICIOS[x.t].nombre : '');
  trazo = vaciaTrazo(); ponEdificio(sel, {...x, [campo]: valor}); cerrarTrazo();
});
const abreDatos = () => { verDatos = !verDatos; verHistorial = verTipos = verHab = false; if (verDatos) { sel = null; colocando = null; obra = null; sinFantasma(); } pintaPanel(); };
$('#datos').onclick = abreDatos;
const abreHabitantes = () => { verHab = !verHab; verDatos = verHistorial = verTipos = false; if (verHab) { sel = null; colocando = null; obra = null; sinFantasma(); } pintaPanel(); };
$('#poblacion').onclick = abreHabitantes;
$('#gente').onclick = abreHabitantes;
$('#tipos').onclick = () => { verTipos = !verTipos; verDatos = verHistorial = verHab = false; if (verTipos) { sel = null; colocando = null; obra = null; sinFantasma(); } pintaPanel(); };
$('#historial').onclick = () => {
  verHistorial = !verHistorial; verDatos = verTipos = verHab = false;
  if (verHistorial) { sel = null; if (!dejarHistorial) try { dejarHistorial = datos.escucharHistorial(l => { historial = l; if (verHistorial) pintaPanel(); }, e => { estado('No se puede leer el historial (' + (e.code || e.message) + ').', true); }); } catch (e) { historial = []; } }
  pintaPanel();
};
$('#vida').onclick = () => {
  verVida = !verVida; vida.activar(verVida); if (verVida) vida.cambiado();
  try { localStorage.setItem('reino_vida', verVida ? '1' : '0'); } catch (e) {}
  pintaBotones(); sucio = true;
};
$('#varios').onclick = () => {
  if (varios) return soltar();
  if (modo === 'terreno') { modo = 'construir'; pincelMarca.visible = false; }
  empiezaSeleccion(); varios = true; marcarSeleccion(); pintaPanel(); pintaBotones();
};
for (const b of document.querySelectorAll('[data-modo]')) b.onclick = () => { modo = b.dataset.modo; colocando = null; obra = null; verHistorial = verDatos = verTipos = verHab = false; varios = moverGrupo = false; marcados.clear(); marcarSeleccion(); sinFantasma(); pincelMarca.visible = false; if (modo === 'terreno') sel = null; claveRejilla = ''; pintaPanel(); pintaBotones(); };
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
  else if (k === 'enter') confirmarObra();
  else if (k === 'r' && !e.ctrlKey) { if (marcados.size && !colocando) girarConjunto(); else girarSel(); }
  else if (k === 'delete' && (sel || marcados.size)) derribar(marcados.size ? [...marcados] : [sel]);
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
  if (docs.has('habitantes')) cargaHabitantes(docs.get('habitantes'));
  for (const [id, d] of docs) {
    if (id === 'principal') { edificios = d.edificios || {}; version = d.version || 1; }
    else { const m = /^t_(\d+)_(\d+)$/.exec(id); if (m) { pegar(mapa, +m[1], +m[2], d); terreno.todo(); } }
  }
  for (const lote of pendientes) for (const [k, i, v] of lote) mapa[k][i] = v;      // lo mío aún sin confirmar manda
  if (trazo) for (const c of trazo.terreno.values()) mapa[c[0]][c[1]] = c[3];
  if (trazo) for (const [id, v] of Object.entries(trazo.edificios)) { if (v[1]) edificios[id] = v[1]; else delete edificios[id]; }
  for (const o of enObra) for (const [id, v] of Object.entries(o.cambios)) { if (v[1]) edificios[id] = v[1]; else delete edificios[id]; }
  indexar(); if (!mapaListo) return primeraVez(); sucio = edSucios = true; claveRejilla = ''; mini.cambiado();
  if (marcados.size) marcarSeleccion();
  if ((sel || marcados.size || verTipos || verDatos) && !verHab && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) pintaPanel();
}
function cargaHabitantes(d) {
  habs = {grupos: JSON.parse(JSON.stringify(d.grupos || {})), historial: d.historial || []};
  habGuardado = true;
  for (const cambios of habEnCurso) for (const c of cambios) hab.aplicar(habs.grupos, c);      // lo mío aún sin confirmar manda
  if (!mapaListo) return;
  vida.cambiado(); sucio = true; pintaPoblacion();
  if (verHab) { if (/^(INPUT|SELECT)$/.test(document.activeElement.tagName) || document.querySelectorAll('li.hab').length === Object.keys(habs.grupos).length && !verHabHist) refrescaHabitantes(); else pintaPanel(); }
  else if (verDatos) pintaPanel();
}
/* sin documento guardado se enseñan los grupos de partida (de los apuntes) */
async function muestraHabitantes() {
  const x = await pideHabitantes();
  if (habGuardado) return;
  habs = {grupos: JSON.parse(JSON.stringify(x.grupos)), historial: []};
  for (const cambios of habEnCurso) for (const c of cambios) hab.aplicar(habs.grupos, c);
  if (mapaListo) { vida.cambiado(); sucio = true; pintaPoblacion(); if (verHab) pintaPanel(); }
}
let sembrandoHab = false;
async function sembrarHabitantes() {
  if (habGuardado || sembrandoHab || !editor()) return;
  sembrandoHab = true;
  try { await datos.crearHabitantes(await pideHabitantes()); }
  catch (e) { estado('No se han podido crear los grupos: ' + (e.code || e.message), true); }
  finally { sembrandoHab = false; }
}
/* la primera vez se espera a los modelos del pueblo, para que no aparezcan a trozos (8 s como mucho) */
let esperando = false;
async function primeraVez() {
  if (esperando) return;
  esperando = true;
  terreno.actualizar(cam.v, cam.v.dist); montaEdificios();
  await esperar(8000);
  terreno.modelos(); mapaListo = true; sucio = edSucios = true; claveRejilla = ''; mini.cambiado(); pintaPoblacion();
  $('#cargando').hidden = true;
}
cuandoLleguen(() => {
  if (!mapaListo) return;
  terreno.modelos(); rellenar(); sucio = edSucios = true;
  if (verFantasma.ultimo) verFantasma(...verFantasma.ultimo);
});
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
muestraHabitantes();
let habLeido = false;           // ya se sabe (del servidor) si hay grupos guardados
datos.iniciar(() => { pintaSesion(); pintaBotones(); pintaPanel(); claveRejilla = ''; sembrar(); if (habLeido) sembrarHabitantes(); })
  .then(() => datos.escuchar((docs, total, deCache) => {
    if (docs.has('habitantes')) { habGuardado = true; habLeido = true; }
    else if (!deCache && !habGuardado) { habLeido = true; sembrarHabitantes(); }
    if (total && docs.has('principal')) remoto = true;
    if (!remoto && docs.has('habitantes')) cargaHabitantes(docs.get('habitantes'));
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
/* se dibuja cuando algo cambia; con gente en pantalla, además a 30 cuadros por segundo (24 en móvil).
   Con la pestaña oculta el navegador no llama a `cuadro`, así que todo queda en pausa. */
let antes = 0;
function cuadro(ahora = 0) {
  requestAnimationFrame(cuadro);
  if (!mapaListo) return;
  const paso = ahora - antes, anima = !document.hidden && vida.visible(cam.v.dist) && paso >= (movil ? 40 : 31);
  if (!sucio && !anima) return;
  if (anima) antes = ahora;
  const dt = anima ? Math.min(0.1, paso / 1000) : 0;
  if (!sucio) { vida.paso(dt, cam.v.dist); renderer.render(escena, cam.camara); return; }
  sucio = false;
  renderer.shadowMap.needsUpdate = true;
  cam.colocar();
  if (terreno.actualizar(cam.v, cam.v.dist)) sucio = true;
  if (edSucios) { montaEdificios(); edSucios = false; vida.cambiado(); if (sel && edificios[sel]) { const e = edificios[sel]; ponMarca(seleccion, e.t, e.i, e.j, e.g); } }
  montaRejilla();
  const v = cam.v, r = Math.max(20, Math.min(70, v.dist * 0.45));
  sol.target.position.set(v.x, v.y, v.z); sol.position.set(v.x + 35, v.y + 60, v.z + 22);
  Object.assign(sol.shadow.camera, {left: -r, right: r, top: r, bottom: -r, near: 5, far: 180}); sol.shadow.camera.updateProjectionMatrix();
  escena.fog.near = v.dist + 60; escena.fog.far = v.dist + 400;
  vida.paso(dt, cam.v.dist);
  renderer.render(escena, cam.camara);
  mini.dibujar();
}
cam.colocar(); pintaBotones(); ajustar(); cuadro();
window.__reino = {cam, renderer, vida, edificios: () => edificios, marcados};
