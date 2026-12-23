/* Modelos .glb del reino (hechos en Blender, ver MODELOS_REINO_EXPORTADOS.md). Cada archivo se lee una vez y se
   convierte en una sola geometría con color por vértice, para dibujar todas sus copias con una malla instanciada.
   Mientras un modelo no ha llegado, las funciones geo… devuelven null y lo piden; al llegar se avisa con `cuandoLleguen`.
   Cada edificio: centrado en su huella, con el suelo en y = 0 y la fachada mirando a +z. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EDIFICIOS, nivelMax} from './catalogo.js';

const RUTA = new URL('../modelos/', import.meta.url).href, VERSION = '?v=1';   // subir VERSION al cambiar algún .glb
const CARPETA = {Defensa: 'defensa', Viviendas: 'viviendas', Gobierno: 'gobierno', Servicios: 'servicios', Comercio: 'comercio', 'Producción': 'produccion', Decoraciones: 'decoraciones'};
const cargador = new GLTFLoader();
const piezas = new Map();              // 'carpeta/archivo' -> geometría | Promise
const intentos = new Map();
let avisar = () => {};
export const cuandoLleguen = f => { avisar = f; };

function geometria(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
/* une todas las mallas del archivo (también las aspas del molino) en una */
function leer(escena) {
  const pos = [], col = [], v = new THREE.Vector3();
  escena.updateMatrixWorld(true);
  escena.traverse(n => {
    if (!n.isMesh) return;
    const p = n.geometry.attributes.position, idx = n.geometry.index, c = n.material.color;
    for (let k = 0, t = idx ? idx.count : p.count; k < t; k++) {
      v.fromBufferAttribute(p, idx ? idx.getX(k) : k).applyMatrix4(n.matrixWorld);
      pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b);
    }
  });
  return geometria(pos, col);
}
/* bloque sencillo para un modelo que no se ha podido descargar: así el edificio se sigue viendo y se puede tocar */
function bloque(w, h) {
  const g = new THREE.BoxGeometry(w * 0.8, 0.9, h * 0.8).translate(0, 0.45, 0).toNonIndexed(), n = g.attributes.position.count;
  return geometria([...g.attributes.position.array], new Array(n).fill([0.33, 0.3, 0.27]).flat());
}
/* la geometría si ya está; si no, la pide y devuelve null */
function pieza(nombre, w = 1, h = 1) {
  const hay = piezas.get(nombre);
  if (hay) return hay instanceof Promise ? null : hay;
  piezas.set(nombre, cargador.loadAsync(RUTA + nombre + '.glb' + VERSION).then(x => leer(x.scene), () => {
    const n = (intentos.get(nombre) || 0) + 1; intentos.set(nombre, n);
    if (n < 4) setTimeout(() => { piezas.delete(nombre); avisar(); }, 4000 * n);
    else console.warn('No se ha podido cargar el modelo ' + nombre);
    return bloque(w, h);
  }).then(g => { piezas.set(nombre, g); avisar(); }));
  return null;
}
/* espera a lo que se haya pedido hasta ahora (como mucho `ms`) */
export const esperar = ms => Promise.race([Promise.all([...piezas.values()].filter(p => p instanceof Promise)), new Promise(ok => setTimeout(ok, ms))]);

/* geometría de un edificio en un nivel; en los muros, parte = 'poste' | 'tramo' */
export function geoEdificio(tipo, nivel, parte) {
  const e = EDIFICIOS[tipo], n = Math.max(1, Math.min(nivelMax(tipo), nivel || 1));
  const carpeta = e.carpeta || (e.suelo ? 'suelos' : CARPETA[e.cat]);
  return pieza(carpeta + '/' + tipo + (parte ? '_' + parte : '') + (nivelMax(tipo) > 1 ? '_n' + n : ''), e.w, e.h);
}

/* árboles y rocas del terreno (los números de ADORNOS en mundo.js); nivel 1 = versión simple para lejos */
const ADORNO = [null, 'naturaleza/pino', 'naturaleza/pino_alto', 'naturaleza/roca', 'naturaleza/penasco', 'naturaleza/arbusto', 'terreno/roca_rio'];
const VARIANTES = {1: ['', '_b', '_c'], 3: ['', '_b', '_c']};
export const variantes = t => (VARIANTES[t] || ['']).length;
export const geoAdorno = (t, nivel, variante = 0) => pieza(ADORNO[t] + (VARIANTES[t] || [''])[variante] + (nivel === 1 && t !== 6 ? '_lejos' : ''));

/* caminos y plazas: los triángulos de la loseta se cortan por las casillas y por su diagonal, y se posan en el terreno.
   `suelo(i, j)` da las alturas de las cuatro esquinas de una casilla: [y00, y10, y01, y11] */
const ALZA = 0.03;                     // separación con el terreno, para que no parpadeen
function cortar(poli, f) {             // parte del polígono con f >= 0
  const out = [];
  for (let k = 0; k < poli.length; k++) {
    const a = poli[k], b = poli[(k + 1) % poli.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) { const t = fa / (fa - fb); out.push([0, 1, 2].map(q => a[q] + (b[q] - a[q]) * t)); }
  }
  return out;
}
export function geoSuelos(lista, suelo) {
  const pos = [], col = [];
  for (const e of lista) {
    const g = geoEdificio(e.t, e.nivel);
    if (!g) continue;
    const p = g.attributes.position.array, c = g.attributes.color.array, cx = e.i + e.w / 2, cz = e.j + e.h / 2;
    const casillas = new Map();
    const casilla = (i, j) => {
      const k = i + ',' + j; let r = casillas.get(k);
      if (!r) {
        const [y00, y10, y01, y11] = suelo(i, j), una = Math.abs(y00 - y11) <= Math.abs(y10 - y01);     // misma diagonal que el terreno
        const lado = una ? q => (q[0] - i) - (q[2] - j) : q => 1 - (q[0] - i) - (q[2] - j);
        const altura = q => { const u = q[0] - i, v = q[2] - j, m = lado(q) >= 0;
          return una ? (m ? y00 + (y10 - y00) * u + (y11 - y10) * v : y00 + (y11 - y01) * u + (y01 - y00) * v)
            : (m ? y00 + (y10 - y00) * u + (y01 - y00) * v : y11 + (y01 - y11) * (1 - u) + (y10 - y11) * (1 - v)); };
        r = {lado, altura, llana: Math.abs(y00 + y11 - y10 - y01) < 1e-6}; casillas.set(k, r);
      }
      return r;
    };
    for (let k = 0; k < p.length; k += 9) {
      const tri = [0, 3, 6].map(q => [p[k + q] + cx, p[k + q + 1], p[k + q + 2] + cz]);
      const X = tri.map(q => q[0]), Z = tri.map(q => q[2]);
      const i0 = Math.max(e.i, Math.floor(Math.min(...X) + 1e-4)), i1 = Math.min(e.i + e.w - 1, Math.ceil(Math.max(...X) - 1e-4) - 1);
      const j0 = Math.max(e.j, Math.floor(Math.min(...Z) + 1e-4)), j1 = Math.min(e.j + e.h - 1, Math.ceil(Math.max(...Z) - 1e-4) - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        let poli = tri;
        if (i0 !== i1) { poli = cortar(poli, q => q[0] - i); poli = cortar(poli, q => i + 1 - q[0]); }
        if (j0 !== j1) { poli = cortar(poli, q => q[2] - j); poli = cortar(poli, q => j + 1 - q[2]); }
        const s = casilla(i, j);
        for (const trozo of s.llana ? [poli] : [cortar(poli, s.lado), cortar(poli, q => -s.lado(q))]) {
          if (trozo.length < 3) continue;
          const v = trozo.map(q => [q[0], s.altura(q) + q[1] + ALZA, q[2]]);
          for (let n = 1; n + 1 < v.length; n++) { pos.push(...v[0], ...v[n], ...v[n + 1]); for (let r = 0; r < 3; r++) col.push(c[k], c[k + 1], c[k + 2]); }
        }
      }
    }
  }
  return geometria(pos, col);
}
