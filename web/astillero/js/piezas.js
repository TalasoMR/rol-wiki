/* Piezas .glb propias (Blender, ver ENCARGO_MODELOS.md): casco, aparejo, mascarones, elementos de cubierta y muebles.
   Cada pieza se lee una sola vez y se guarda como triángulos con su material; poner() la mete, con una matriz y la paleta del barco,
   en la «sopa» de triángulos con color por vértice (así todo el barco sigue siendo unas pocas mallas ligeras).
   Colores: los materiales Casco, Franjas, Madera, Velas, Barandillas, Adornos, Mascaron y Detalle se recolorean por su nombre
   (con sufijo _claro / _oscuro = ±25 %); Fijo_* y cualquier otro conservan el color del modelo. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const RUTA = new URL('../modelos/', import.meta.url).href;
const cargador = new GLTFLoader();
const piezas = new Map();            // 'carpeta/archivo' -> {partes, anclas} | Promise | null (no existe)
let alCargar = () => {};
export const cuandoLleguen = f => { alCargar = f; };

/* triángulos de la pieza agrupados por material (y por nodo, para las piezas con varios nodos como obenques.glb) */
function leer(escena) {
  const partes = [], anclas = {};
  escena.updateMatrixWorld(true);
  escena.traverse(n => {
    if (/^ANCLA_/.test(n.name)) { anclas[n.name] = new THREE.Vector3().setFromMatrixPosition(n.matrixWorld); return; }
    if (!n.isMesh) return;
    const g = n.geometry, pos = g.attributes.position, idx = g.index, mats = Array.isArray(n.material) ? n.material : [n.material];
    const grupos = g.groups && g.groups.length ? g.groups : [{start: 0, count: idx ? idx.count : pos.count, materialIndex: 0}];
    const v = new THREE.Vector3();
    for (const gr of grupos) {
      const mt = mats[gr.materialIndex] || mats[0], out = new Float32Array(gr.count * 3);
      for (let k = 0; k < gr.count; k++) {
        v.fromBufferAttribute(pos, idx ? idx.getX(gr.start + k) : gr.start + k).applyMatrix4(n.matrixWorld);
        out.set([v.x, v.y, v.z], k * 3);
      }
      partes.push({nodo: n.name, mat: (mt.name || '').replace(/\.\d+$/, ''), base: mt.color ? mt.color.clone() : new THREE.Color('#999999'), pos: out});
    }
  });
  return {partes, anclas};
}

export function pedir(nombre) {
  if (!piezas.has(nombre)) {
    piezas.set(nombre, new Promise(ok => cargador.load(RUTA + nombre + '.glb', gltf => {
      const p = leer(gltf.scene); piezas.set(nombre, p); alCargar(); ok(p);
    }, undefined, () => { piezas.set(nombre, null); ok(null); })));
  }
  const p = piezas.get(nombre);
  return p instanceof Promise ? p : Promise.resolve(p);
}
export const pedirTodas = nombres => Promise.all([...new Set(nombres)].map(pedir));
export const listas = nombres => nombres.every(n => { const p = piezas.get(n); return p === null || (p !== undefined && !(p instanceof Promise)); });
/* la pieza si ya está lista; si no, la pide y devuelve null (cuando llegue se vuelve a dibujar) */
export function pieza(nombre) {
  const p = piezas.get(nombre);
  if (p && !(p instanceof Promise)) return p;
  if (p === undefined) pedir(nombre);
  return null;
}
export const anclaDe = (nombre, ancla) => { const p = pieza(nombre); return p && p.anclas[ancla] ? p.anclas[ancla].clone() : null; };

/* ---------- color ---------- */
const BASES = ['casco', 'franjas', 'madera', 'velas', 'barandillas', 'adornos', 'mascaron', 'detalle'];
const BLANCO = new THREE.Color('#ffffff'), NEGRO = new THREE.Color('#000000');
/* paleta: {base: Color} a partir de los colores del barco (hex), el del mascarón y el detalle de una sala (si los hay) */
export function paleta(colores, extra = {}) {
  const p = {};
  for (const k of BASES) { const h = extra[k] || colores[k]; if (h) p[k] = new THREE.Color(h); }
  p._c = new Map();
  return p;
}
function colorDe(parte, pal) {
  const clave = parte.mat;
  let c = pal._c.get(clave);
  if (c) return c;
  const f = clave.toLowerCase().match(/^(.*?)(?:_(claro|oscuro))?$/), base = pal[f[1]];
  if (base) {
    c = base.clone();
    if (f[2] === 'claro') c.lerp(BLANCO, 0.25); else if (f[2] === 'oscuro') c.lerp(NEGRO, 0.25);
  } else c = parte.base;
  pal._c.set(clave, c); return c;
}
/* color de un material de una pieza tal como viene en el modelo (para el selector de color del mascarón) */
export const colorOriginal = (nombre, mat) => { const p = pieza(nombre), x = p && p.partes.find(q => q.mat === mat); return x ? '#' + x.base.getHexString() : null; };

/* ---------- colocar ---------- */
const v4 = new THREE.Vector3();
/* S: sopa normal; V: sopa de las velas (materiales Velas*); m: Matrix4; nodo: solo ese nodo de la pieza; devuelve false si la pieza aún no ha llegado */
export function poner(S, V, nombre, m, pal, nodo) {
  const p = pieza(nombre);
  if (!p) return false;
  const e = m.elements;
  for (const q of p.partes) {
    if (nodo && q.nodo !== nodo) continue;
    const c = colorDe(q, pal), D = V && /^velas/i.test(q.mat) ? V : S, a = q.pos;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      D.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      D.c.push(c.r, c.g, c.b);
    }
  }
  return true;
}
/* matriz de colocar: posición, giro sobre Y (radianes, positivo = de +X hacia -Z) y escala por ejes */
export const matriz = (x, y, z, giro = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(v4.set(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), giro), new THREE.Vector3(sx, sy, sz));
