/* Constructor del reino: escena, herramientas, deshacer/rehacer y guardado. */
import * as THREE from 'three';
import {N, V, ESCALON, SUELOS, ADORNOS, AGUA, CAMINO, PIEDRA_RIO, NT, vacio, pegar, alturaEn} from './mundo.js';
import {EDIFICIOS, CATEGORIAS, nivelMax, medidas} from './catalogo.js';
import {COSTES, REEMBOLSO} from '../costes.js';
import {imagen, rellenar} from './miniaturas.js';
import {geoEdificio, geoSuelos, cuandoLleguen, esperar} from './modelos.js';
import {PUNTOS, NIVELES_REINO} from '../estadisticas.js';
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
/* ---- oro ---- */
let oro = null, enObra = [], historial = null, dejarHistorial = null, verHistorial = false, verDatos = false;
const disponible = () => (oro || 0) + enObra.reduce((a, o) => a + o.oro, 0);
const num = n => Number(n).toLocaleString('es-ES');
const coste = (t, nivel) => (COSTES[t] || [])[nivel - 1] || 0;
const reembolso = e => Math.floor((e.inv || 0) * REEMBOLSO);
const nivelReal = () => Math.max(1, ...Object.values(edificios).filter(e => e.t === 'casa_real').map(e => e.nivel || 1));
const firma = e => e ? JSON.stringify([e.t, e.i, e.j, e.g, e.nivel || 1, e.inv || 0]) : '';
const faltaOro = c => c > disponible() ? 'Te faltan ' + num(c - disponible()) + ' de oro.' : '';
/* ---- estadísticas: salen solo de lo que hay construido ---- */
const aporta = (e, nivel) => {
  const n = nivel || e.nivel || 1, c = EDIFICIOS[e.t], r = {población: c && c.hab ? c.hab[n - 1] : 0};
  for (const k of Object.keys(PUNTOS)) r[k] = (PUNTOS[k][e.t] || 0) * n;
  return r;
};
const cifra = v => Number(Math.round(v * 10) / 10).toLocaleString('es-ES');
const textoAporta = r => Object.entries(r).filter(([, v]) => v).map(([k, v]) => '+' + cifra(v) + ' ' + k).join(' · ');
function totales() {
  const t = {población: 0, defensa: 0, felicidad: 0, comercio: 0}, por = {población: {}, defensa: {}, felicidad: {}, comercio: {}};
  for (const e of Object.values(edificios)) {
    if (!EDIFICIOS[e.t]) continue;
    for (const [k, v] of Object.entries(aporta(e))) if (v) { t[k] += v; por[k][e.t] = (por[k][e.t] || 0) + v; }
  }
  for (const k in t) t[k] = Math.round(t[k]);
  const puntos = t.población + t.defensa + t.felicidad + t.comercio;
  let nivel = 0; while (nivel + 1 < NIVELES_REINO.length && puntos >= NIVELES_REINO[nivel + 1][0]) nivel++;
  return {t, por, puntos, nivel};
}
function pintaPoblacion() { $('#poblacion b').textContent = num(totales().t.población); $('#poblacion').hidden = !mapaListo; }
function panelDatos() {
  const {t, por, puntos, nivel} = totales(), sig = NIVELES_REINO[nivel + 1], base = NIVELES_REINO[nivel][0];
  const ICONOS = {población: '👥', defensa: '🛡', felicidad: '😊', comercio: '💰'};
  return '<div class="cab"><h2>Nivel ' + (nivel + 1) + ' · ' + NIVELES_REINO[nivel][1] + '</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<div class="progreso"><i style="width:' + (sig ? Math.min(100, (puntos - base) / (sig[0] - base) * 100) : 100) + '%"></i></div>' +
    '<p class="chico">' + (sig ? num(puntos) + ' puntos · faltan ' + num(sig[0] - puntos) + ' para ser ' + sig[1].toLowerCase() + '.' : num(puntos) + ' puntos · nivel máximo.') + '</p>' +
    '<div class="datos-reino">' + Object.keys(t).map(k => '<div><span>' + ICONOS[k] + ' ' + k[0].toUpperCase() + k.slice(1) + '</span><b>' + num(t[k]) + '</b><small>' +
      (Object.entries(por[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tipo, v]) => EDIFICIOS[tipo].nombre + ' ' + cifra(v)).join(', ') || 'Nada todavía') + '</small></div>').join('') + '</div>' +
    '<p class="chico">Solo informativo: no genera oro ni cambia nada solo.</p>';
}
function pintaOro() { $('#oro').hidden = oro === null; $('#oro b').textContent = num(disponible()); }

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
  pintaPoblacion();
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

/* el puente apoya sus dos extremos en tierra con agua en medio; la cascada va en un escalón del río */
function noCabeEnRio(t, i, j, g, salvo) {
  const [w, h] = medidas(t, g), e = EDIFICIOS[t], p = postura(t, i, j, g);
  let agua = 0;
  for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
    const k = (j + b) * N + i + a, otro = enCelda.get((i + a) + ',' + (j + b)), l = g % 2 ? a : b, mojada = mapa.t[k] === AGUA;
    if (otro && otro !== salvo) return 'Ahí ya hay otro edificio.';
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
    if (otro && otro !== salvo) return 'Ahí ya hay otro edificio.';
  }
  return '';
}

/* ================= cambios, deshacer y guardado ================= */
let deshacer = [], rehacer = [], trazo = null;
let pendientes = [], cola = Promise.resolve(), enVuelo = 0;
const estado = (t, malo) => { const e = $('#estado'); e.textContent = t; e.classList.toggle('malo', !!malo); if (t && !malo) { clearTimeout(estado.t); estado.t = setTimeout(() => { e.textContent = ''; }, 3500); } };
const vaciaTrazo = () => ({terreno: new Map(), edificios: {}, oro: 0});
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
const MENSAJE = {'sin-oro': 'No hay oro suficiente.', cambiado: 'Otro editor ha cambiado ese edificio; no se ha hecho.', 'permission-denied': 'No tienes permiso.', 'sin-reino': 'El reino aún no está guardado; recarga la página.'};
/* obra con oro: se ve al momento y se deshace en pantalla si el servidor la rechaza */
function obrar(cambios, delta, registro, alFallar) {
  const o = {cambios, oro: delta};
  enObra.push(o); enVuelo++; pintaOro(); estado('Guardando…');
  cola = cola.then(() => datos.operar(cambios, delta, registro)).then(() => {
    enObra.splice(enObra.indexOf(o), 1); pintaOro();
    if (--enVuelo === 0) estado('Guardado ✓');
  }, e => {
    enObra.splice(enObra.indexOf(o), 1); enVuelo--;
    for (const [id, [antes, despues]] of Object.entries(cambios)) if (firma(edificios[id]) === firma(despues)) { if (antes) edificios[id] = antes; else delete edificios[id]; }
    indexar(); sucio = edSucios = true; pintaOro(); if (alFallar) alFallar(); pintaPanel(); pintaBotones();
    estado(e.code === 'sin-oro' ? 'Faltan ' + num(e.faltan) + ' de oro.' : MENSAJE[e.code] || 'No se ha podido: ' + (e.code || e.message), true);
  });
}
/* cierra el gesto en curso; con `registro` es una obra que mueve oro (trazo.oro) y queda en el historial */
function cerrarTrazo(registro) {
  const t = trazo; trazo = null;
  if (!t || (!t.terreno.size && !Object.keys(t.edificios).length)) return;
  const lista = [...t.terreno.values()].filter(c => c[2] !== c[3]);
  const paso = {terreno: lista, edificios: t.edificios, oro: t.oro, registro};
  deshacer.push(paso); if (deshacer.length > 60) deshacer.shift();
  rehacer = [];
  if (registro) obrar(t.edificios, t.oro, registro, () => { const k = deshacer.indexOf(paso); if (k >= 0) deshacer.splice(k, 1); });
  else guardar(lista.map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]])));
  mini.cambiado(); pintaBotones();
}
/* descarta el gesto en curso sin guardarlo */
function anularTrazo() {
  const t = trazo; trazo = null;
  if (!t) return;
  for (const [id, [antes]] of Object.entries(t.edificios)) { if (antes) edificios[id] = antes; else delete edificios[id]; }
  indexar(); sucio = edSucios = true;
}
function aplicarPaso(de, a, haciaAtras) {
  if (!editor() || !de.length) return;
  const p = de[de.length - 1], delta = haciaAtras ? -p.oro : p.oro;
  if (Object.entries(p.edificios).some(([id, [antes, despues]]) => firma(edificios[id]) !== firma(haciaAtras ? despues : antes))) {
    de.pop(); pintaBotones(); return estado('Ese edificio ha cambiado desde entonces; no se puede.', true);
  }
  if (p.registro && delta < 0 && faltaOro(-delta)) return estado(faltaOro(-delta), true);
  de.pop(); a.push(p);
  trazo = vaciaTrazo();
  for (const c of p.terreno) celda(c[0], c[1], haciaAtras ? c[2] : c[3]);
  for (const [id, v] of Object.entries(p.edificios)) ponEdificio(id, haciaAtras ? v[0] : v[1]);
  const t = trazo; trazo = null;
  if (p.registro) obrar(t.edificios, delta, {...p.registro, accion: haciaAtras ? 'deshacer' : 'rehacer', de: p.registro.accion}, () => { const k = a.indexOf(p); if (k >= 0) a.splice(k, 1); });
  else guardar([...t.terreno.values()].map(c => [c[0], c[1], c[3]]), Object.fromEntries(Object.entries(t.edificios).map(([id, v]) => [id, v[1]])));
  soltar(); mini.cambiado(); pintaBotones();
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

/* los muros se levantan casilla a casilla mientras se arrastra (y se cobran juntos al soltar) */
function levantar(p) {
  const t = colocando, [i, j] = esquina(t, giroNuevo, p);
  if (noCabe(t, i, j, giroNuevo)) return;
  if (!trazo) trazo = vaciaTrazo();
  const c = coste(t, 1);
  if (c > disponible() + trazo.oro) return estado('Te faltan ' + num(c - disponible() - trazo.oro) + ' de oro para otro tramo.', true);
  trazo.oro -= c;
  ponEdificio(nuevoId(), {t, i, j, g: giroNuevo, nivel: 1, nombre: EDIFICIOS[t].nombre, desc: '', inv: c});
  estado(Object.keys(trazo.edificios).length + ' × ' + num(c) + ' = ' + num(-trazo.oro) + ' de oro');
}
function cobrarMuro() {
  if (!trazo) return;
  const n = Object.keys(trazo.edificios).length, total = -trazo.oro;
  if (!n) { trazo = null; return; }
  const unidad = EDIFICIOS[colocando].suelo ? 'casilla' : 'tramo';
  if (!confirm('¿Poner ' + n + ' ' + unidad + (n > 1 ? 's' : '') + ' de ' + EDIFICIOS[colocando].nombre.toLowerCase() + ' por ' + num(total) + ' de oro?')) return anularTrazo();
  cerrarTrazo({accion: 'construir', edificio: EDIFICIOS[colocando].nombre + (n > 1 ? ' × ' + n : ''), nivel: 1});
}
/* los demás edificios: se colocan, se ve el precio y se confirma */
function situar(p) {
  const [i, j] = esquina(colocando, giroNuevo, p);
  obra = {i, j, motivo: verFantasma(colocando, i, j, giroNuevo)};
}
function motivoObra() {
  if (!obra) return 'Toca donde quieras ponerlo.';
  return obra.motivo || faltaOro(coste(colocando, 1));
}
function confirmarObra() {
  if (!colocando || !obra) return;
  obra.motivo = noCabe(colocando, obra.i, obra.j, giroNuevo);
  const motivo = motivoObra();
  if (motivo) return estado(motivo, true);
  const t = colocando, c = coste(t, 1);
  trazo = vaciaTrazo(); trazo.oro = -c;
  ponEdificio(nuevoId(), {t, i: obra.i, j: obra.j, g: giroNuevo, nivel: 1, nombre: EDIFICIOS[t].nombre, desc: '', inv: c});
  cerrarTrazo({accion: 'construir', edificio: EDIFICIOS[t].nombre, nivel: 1});
  obra = null; sinFantasma();
  if (EDIFICIOS[t].unico) colocando = null;
  pintaPanel();
}
/* por qué no se puede subir de nivel (o '') */
function topeMejora(e) {
  const n = e.nivel || 1;
  if (n >= nivelMax(e.t)) return 'Ya está al nivel máximo.';
  if (e.t !== 'casa_real' && n >= nivelReal()) return 'Antes hay que mejorar la casa real (está en el nivel ' + nivelReal() + ').';
  return faltaOro(coste(e.t, n + 1));
}
function mejorar(ids) {
  const e = edificios[ids[0]];
  if (!e || !editor() || topeMejora(e)) return;
  const n = (e.nivel || 1) + 1, c = coste(e.t, n), total = c * ids.length;
  if (faltaOro(total)) return estado(faltaOro(total), true);
  const que = ids.length > 1 ? EDIFICIOS[e.t].nombre + ' × ' + ids.length : e.nombre;
  if (!confirm('¿Mejorar ' + que + ' al nivel ' + n + ' por ' + num(total) + ' de oro?')) return;
  trazo = vaciaTrazo(); trazo.oro = -total;
  for (const id of ids) ponEdificio(id, {...edificios[id], nivel: n, inv: (edificios[id].inv || 0) + c});
  cerrarTrazo({accion: 'mejorar', edificio: que, nivel: n}); pintaPanel();
}
const iguales = e => Object.keys(edificios).filter(k => edificios[k].t === e.t && (edificios[k].nivel || 1) === (e.nivel || 1));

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
  pintaPanel(); sucio = true;
}
function soltar() { colocando = null; arrastre = null; obra = null; verHistorial = false; verDatos = false; sinFantasma(); seleccionar(null); }
function girarSel() {
  if (colocando) { giroNuevo = (giroNuevo + 1) % 4; sucio = true; if (obra) { obra.motivo = verFantasma(colocando, obra.i, obra.j, giroNuevo); pintaPanel(); } return; }
  const e = edificios[sel];
  if (!e || !editor()) return;
  const g = (e.g + 1) % 4, [w, h] = medidas(e.t, e.g), [W, H] = medidas(e.t, g);
  const i = Math.round(e.i + (w - W) / 2), j = Math.round(e.j + (h - H) / 2), motivo = noCabe(e.t, i, j, g, sel);
  if (motivo) return estado('No se puede girar: ' + motivo, true);
  trazo = vaciaTrazo(); ponEdificio(sel, {...e, g, i, j}); cerrarTrazo(); pintaPanel();
}
function quitarSel() {
  const e = edificios[sel];
  if (!e || !editor()) return;
  if (e.t === 'casa_real') return estado('La casa real no se puede derribar.', true);
  const r = reembolso(e);
  if (!confirm('¿Derribar «' + e.nombre + '»? ' + (r ? 'Se recuperan ' + num(r) + ' de oro.' : 'No se recupera oro (no se pagó con el oro del reino).'))) return;
  trazo = vaciaTrazo(); trazo.oro = r; ponEdificio(sel, null); cerrarTrazo({accion: r ? 'vender' : 'derribar', edificio: e.nombre, nivel: e.nivel || 1}); seleccionar(null);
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
      if (EDIFICIOS[colocando].tramo) { trazo = null; levantar(p); } else situar(p);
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
    else if (colocando) { if (EDIFICIOS[colocando].tramo) levantar(p); else situar(p); }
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
    if (colocando) { if (EDIFICIOS[colocando].tramo) { cobrarMuro(); sinFantasma(); } else pintaPanel(); }
  },
  cancelar() {                          // llega un segundo dedo: se descarta lo que no se haya soltado
    clearInterval(golpeando); golpeando = null; arrastre = null; sinFantasma(); pincelMarca.visible = false;
    if (colocando && EDIFICIOS[colocando].tramo) anularTrazo(); else cerrarTrazo();
  },
  toque(e) { if (mapaListo && modo !== 'terreno') seleccionar(edificioBajo(e)); },
  pasar(e) {
    if (!editor() || !mapaListo || e.pointerType !== 'mouse') return;
    if (modo === 'terreno') { puntoPincel = celdaBajo(e); verPincel(puntoPincel); }
    else if (modo === 'construir' && colocando && !obra) { puntoPincel = celdaBajo(e); if (puntoPincel) verFantasma(colocando, ...esquina(colocando, giroNuevo, puntoPincel), giroNuevo); }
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
  const e = edificios[sel], c = EDIFICIOS[e.t], [w, h] = medidas(e.t, e.g), n = e.nivel || 1;
  let out = '<div class="cab"><h2>' + esc(e.nombre) + '</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<p class="chico">' + esc(c.nombre) + ' · ' + esc(c.cat) + ' · <b>nivel ' + n + '</b> de ' + nivelMax(e.t) + ' · ' + w + '×' + h + '</p>';
  const suma = textoAporta(aporta(e));
  if (suma) out += '<p class="chico">Aporta al reino: ' + suma + '</p>';
  if (!editor()) return out + '<p>' + (esc(e.desc) || '<span class="chico">Sin descripción.</span>') + '</p>';
  if (n < nivelMax(e.t)) {
    const tope = topeMejora(e), precio = coste(e.t, n + 1);
    out += '<div class="mejora">' + imagen(e.t, n + 1) + '<div><button type="button" data-a="mejorar"' + (tope ? ' disabled' : '') + '>⬆ Nivel ' + (n + 1) + ' · ' + num(precio) + ' 🪙</button>';
    const todos = c.tramo ? iguales(e) : [];
    if (todos.length > 1) out += '<button type="button" data-a="mejorar-todos"' + (tope || faltaOro(precio * todos.length) ? ' disabled' : '') + '>' + (c.suelo ? 'Las ' + todos.length + ' casillas · ' : 'Los ' + todos.length + ' tramos · ') + num(precio * todos.length) + ' 🪙</button>';
    out += (tope ? '<p class="chico aviso">' + esc(tope) + '</p>' : '') + (textoAporta(aporta(e, n + 1)) ? '<p class="chico">Pasaría a: ' + textoAporta(aporta(e, n + 1)) + '</p>' : '') + '</div></div>';
  } else if (n > 1) out += '<p class="chico">Nivel máximo.</p>';
  out += '<label>Nombre<input id="f-nombre" maxlength="60" value="' + esc(e.nombre) + '"></label><label>Descripción<textarea id="f-desc" rows="2" maxlength="800">' + esc(e.desc) + '</textarea></label>' +
    '<div class="fila"><button type="button" data-a="mover">✥ Mover</button><button type="button" data-a="girar">↻ Girar</button>' +
    (e.t === 'casa_real' ? '' : '<button type="button" class="rojo" data-a="derribar">🗑 Derribar' + (reembolso(e) ? ' · +' + num(reembolso(e)) + ' 🪙' : '') + '</button>') + '</div>';
  return out;
}
const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function tarjetas() {
  const q = plano(busqueda.trim());
  const lista = Object.entries(EDIFICIOS).filter(([, x]) => (!categoria || x.cat === categoria) && (!q || plano(x.nombre + ' ' + x.cat).includes(q)));
  return lista.map(([k, x]) => {
    const c = coste(k, 1), hecho = x.unico && Object.values(edificios).some(e => e.t === k), falta = faltaOro(c);
    return '<button type="button" class="obra' + (falta || hecho ? ' no' : '') + '" data-t="' + k + '"' + (hecho ? ' disabled' : '') + '>' + imagen(k, 1) + '<b>' + x.nombre + '</b><small>' + x.w + '×' + x.h + (x.hab ? ' · ' + x.hab[0] + ' hab.' : '') + '</small>' +
      '<small class="precio">' + (hecho ? 'Ya la tenéis' : num(c) + ' 🪙' + (falta ? ' · faltan ' + num(c - disponible()) : '')) + '</small></button>';
  }).join('') || '<p class="chico">Nada con ese nombre.</p>';
}
const VERBO = {construir: 'construyó', mejorar: 'mejoró', vender: 'vendió', derribar: 'derribó', deshacer: 'deshizo', rehacer: 'rehízo'};
function panelHistorial() {
  return '<div class="cab"><h2>Historial de obras</h2><button type="button" class="x" data-a="cerrar" aria-label="Cerrar">✕</button></div>' +
    (historial === null ? '<p class="chico">Cargando…</p>' : historial.length ? '<ul class="hist">' + historial.map(h => '<li><span><b>' + esc(h.quien || 'Alguien') + '</b> ' + (VERBO[h.accion] || esc(h.accion)) + (h.de ? ' (' + esc(h.de) + ')' : '') + ': ' + esc(h.edificio) + (h.accion === 'mejorar' ? ' a nivel ' + h.nivel : '') +
      '<small>' + new Date(h.fecha).toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) + (h.saldo === undefined ? '' : ' · quedaron ' + num(h.saldo)) + '</small></span><em class="' + (h.oro < 0 ? 'gasto' : 'ingreso') + '">' + (h.oro > 0 ? '+' : '') + num(h.oro) + '</em></li>').join('') + '</ul>' : '<p class="chico">Todavía no se ha gastado ni recuperado oro.</p>');
}
function pintaPanel() {
  const panel = $('#panel');
  let html = '';
  const e = edificios[sel];
  if (e) ponMarca(seleccion, e.t, e.i, e.j, e.g); else { sel = null; seleccion.visible = false; }
  if (editor() && modo === 'terreno') {
    const boton = (a, t) => '<button type="button" data-accion="' + a + '" class="' + (pincel.accion === a ? 'on' : '') + '">' + t + '</button>';
    html = '<div class="fila">' + boton('subir', '▲ Subir') + boton('bajar', '▼ Bajar') + boton('aplanar', '▬ Aplanar') + boton('suelo', '🖌 Suelo') + boton('adorno', '🌲 Árboles y rocas') + boton('quitar', '✖ Quitar') + '</div>';
    if (pincel.accion === 'suelo') html += '<div class="fila">' + SUELOS.map((s, k) => '<button type="button" data-suelo="' + k + '" class="' + (pincel.suelo === k ? 'on' : '') + '"><i style="background:' + s[1] + '"></i>' + (k === AGUA ? 'Río / agua' : s[0]) + '</button>').join('') + '</div>';
    if (pincel.accion === 'adorno') html += '<div class="fila">' + ADORNOS.map((n, k) => k ? '<button type="button" data-adorno="' + k + '" class="' + (pincel.adorno === k ? 'on' : '') + '">' + n + '</button>' : '').join('') + '</div>';
    html += '<label class="rango">Pincel <input type="range" id="radio" min="1" max="9" value="' + pincel.radio + '"><b id="radio-v">' + pincel.radio + '</b></label>' +
      '<p class="chico">Arrastra para pintar. Para mover la vista usa dos dedos, el minimapa o las flechas; botón derecho para girar.</p>';
  } else if (verDatos) html = panelDatos();
  else if (verHistorial) html = panelHistorial();
  else if (sel) html = ficha();
  else if (editor() && modo === 'construir' && colocando) {
    const muro = EDIFICIOS[colocando].tramo, c = coste(colocando, 1), motivo = muro ? faltaOro(c) : motivoObra();
    html = '<div class="fila colocando"><b>' + EDIFICIOS[colocando].nombre + ' · ' + num(c) + ' 🪙' + (muro ? (EDIFICIOS[colocando].suelo ? ' por casilla' : ' por tramo') : '') + '</b>' +
      (muro ? '' : '<button type="button" class="si" data-a="confirmar"' + (motivo ? ' disabled' : '') + '>✔ Construir</button>') +
      '<button type="button" data-a="girar">↻</button><button type="button" data-a="otro">☰ Otro</button><button type="button" data-a="cerrar">✕ Terminar</button></div>' +
      '<p class="chico' + (motivo && (muro || obra) ? ' aviso' : '') + '">' + (motivo || (muro ? 'Arrastra para ir poniéndolo.' : 'Arrastra para ajustar el sitio y pulsa «Construir».')) + '</p>';
  } else if (editor() && modo === 'construir') {
    html = '<input type="search" id="buscar" placeholder="Buscar edificio…" value="' + esc(busqueda) + '" autocomplete="off">' +
      '<div class="cats">' + ['', ...CATEGORIAS].map(c => '<button type="button" data-cat="' + c + '" class="' + (categoria === c ? 'on' : '') + '">' + (c || 'Todo') + '</button>').join('') + '</div>' +
      '<div class="obras" id="obras">' + tarjetas() + '</div>';
  }
  panel.innerHTML = html; panel.hidden = !html;
  sucio = true;
}
$('#panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if ('cat' in d) categoria = d.cat;
  else if (d.accion) pincel.accion = d.accion;
  else if (d.suelo) pincel.suelo = +d.suelo;
  else if (d.adorno) pincel.adorno = +d.adorno;
  else if (d.t) { colocando = d.t; obra = null; }
  else if (d.a === 'otro') { colocando = null; obra = null; sinFantasma(); }
  else if (d.a === 'confirmar') return confirmarObra();
  else if (d.a === 'mejorar') return mejorar([sel]);
  else if (d.a === 'mejorar-todos') return mejorar(iguales(edificios[sel]));
  else if (d.a === 'cerrar') return soltar();
  else if (d.a === 'girar') return girarSel();
  else if (d.a === 'derribar') return quitarSel();
  else if (d.a === 'mover') { modo = 'construir'; pintaBotones(); estado('Arrástralo a su nuevo sitio.'); return; }
  pintaPanel();
});
$('#panel').addEventListener('input', e => {
  if (e.target.id === 'radio') { pincel.radio = +e.target.value; $('#radio-v').textContent = pincel.radio; }
  if (e.target.id === 'buscar') { busqueda = e.target.value; $('#obras').innerHTML = tarjetas(); }
});
$('#panel').addEventListener('change', e => {
  const x = edificios[sel];
  if (!x || (e.target.id !== 'f-nombre' && e.target.id !== 'f-desc')) return;
  const campo = e.target.id === 'f-nombre' ? 'nombre' : 'desc', valor = e.target.value.trim() || (campo === 'nombre' ? EDIFICIOS[x.t].nombre : '');
  trazo = vaciaTrazo(); ponEdificio(sel, {...x, [campo]: valor}); cerrarTrazo();
});
const abreDatos = () => { verDatos = !verDatos; verHistorial = false; if (verDatos) { sel = null; colocando = null; obra = null; sinFantasma(); } pintaPanel(); };
$('#datos').onclick = abreDatos;
$('#poblacion').onclick = abreDatos;
$('#historial').onclick = () => {
  verHistorial = !verHistorial; verDatos = false;
  if (verHistorial) { sel = null; if (!dejarHistorial) try { dejarHistorial = datos.escucharHistorial(l => { historial = l; if (verHistorial) pintaPanel(); }, e => { estado('No se puede leer el historial (' + (e.code || e.message) + ').', true); }); } catch (e) { historial = []; } }
  pintaPanel();
};
for (const b of document.querySelectorAll('[data-modo]')) b.onclick = () => { modo = b.dataset.modo; colocando = null; obra = null; verHistorial = false; verDatos = false; sinFantasma(); pincelMarca.visible = false; if (modo === 'terreno') sel = null; claveRejilla = ''; pintaPanel(); pintaBotones(); };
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
  if (trazo) for (const [id, v] of Object.entries(trazo.edificios)) { if (v[1]) edificios[id] = v[1]; else delete edificios[id]; }
  for (const o of enObra) for (const [id, v] of Object.entries(o.cambios)) { if (v[1]) edificios[id] = v[1]; else delete edificios[id]; }
  indexar(); if (!mapaListo) return primeraVez(); sucio = edSucios = true; claveRejilla = ''; mini.cambiado();
  if (sel && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) pintaPanel();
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
datos.iniciar(() => { pintaSesion(); pintaBotones(); pintaPanel(); claveRejilla = ''; sembrar(); })
  .then(() => datos.escucharOro(v => { oro = v; pintaOro(); if (!/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) pintaPanel(); }))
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
  if (edSucios) { montaEdificios(); edSucios = false; if (sel && edificios[sel]) { const e = edificios[sel]; ponMarca(seleccion, e.t, e.i, e.j, e.g); } }
  montaRejilla();
  const v = cam.v, r = Math.max(20, Math.min(70, v.dist * 0.45));
  sol.target.position.set(v.x, v.y, v.z); sol.position.set(v.x + 35, v.y + 60, v.z + 22);
  Object.assign(sol.shadow.camera, {left: -r, right: r, top: r, bottom: -r, near: 5, far: 180}); sol.shadow.camera.updateProjectionMatrix();
  escena.fog.near = v.dist + 60; escena.fog.far = v.dist + 400;
  renderer.render(escena, cam.camara);
  mini.dibujar();
}
cam.colocar(); pintaBotones(); ajustar(); cuadro();
window.__reino = {cam, renderer, edificios: () => edificios};
