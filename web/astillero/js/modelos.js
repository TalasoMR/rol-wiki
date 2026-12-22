/* Mascarones que son modelos 3D libres (ver créditos). Se cargan una sola vez; mientras llegan se usa la versión hecha por código. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

/* dim: eje que se ajusta ('x' largo, 'y' alto) y su tamaño en unidades de mascarón; incl: inclinación hacia delante;
   todos los modelos miran hacia +Z de origen, y se giran para mirar a +X */
export const MODELOS = {
  leon: {archivo: 'leon.glb', alto: 1.6, dim: 'x', tam: 2.7, incl: 0.12, peana: 2.4},
  aguila: {archivo: 'aguila.glb', alto: 2.3, dim: 'y', tam: 2.3, incl: 0.12, peana: 1.2},
  doncella: {archivo: 'doncella.glb', alto: 2.9, dim: 'y', tam: 2.9, incl: 0.25, peana: 0},
  /* modelos propios (Blender, ver ENCARGO_MODELOS.md): ya vienen con origen en el apoyo del tajamar, mirando a +X, con su pose
     y hechos para un barco de 20 m; no se normalizan ni se inclinan. alto = altura en unidades de mascarón (2,85 m / 1,5) */
  sirena: {archivo: 'mascarones/mascaron_sirena.glb', propio: true, alto: 1.9, incl: 0, peana: 0}
};
const ESC_BASE = 0.7 + 0.04 * 20;      // escala del mascarón en un barco de 20 m, para el que se modelan los propios
const COLOR_DE = {casco: 'casco', franjas: 'franjas', madera: 'madera', velas: 'velas', barandillas: 'barandillas', adornos: 'adornos'};
const cargados = new Map();       // tipo -> Object3D normalizado | Promise
let alCargar = () => {};
export const cuandoLleguen = f => { alCargar = f; };
const cargador = new GLTFLoader();

function normalizar(raiz, conf) {
  const g = new THREE.Group();
  const cuerpo = raiz;
  cuerpo.rotation.y = Math.PI / 2;                     // de mirar a +Z a mirar a +X
  g.add(cuerpo); g.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(g), tam = caja.getSize(new THREE.Vector3());
  const k = conf.tam / (conf.dim === 'x' ? tam.x : tam.y);
  const c = caja.getCenter(new THREE.Vector3());
  cuerpo.scale.multiplyScalar(k);
  // la espalda del modelo queda en x = 0 (se apoya en el tajamar), la base en y = 0 y centrado en z
  cuerpo.position.set(-caja.min.x * k, -caja.min.y * k, -c.z * k);
  return g;
}
export function cargar(tipo) {
  const conf = MODELOS[tipo];
  if (!conf) return Promise.resolve(null);
  if (!cargados.has(tipo)) {
    cargados.set(tipo, new Promise(ok => cargador.load(new URL('../modelos/' + conf.archivo, import.meta.url).href, gltf => {
      const m = conf.propio ? gltf.scene : normalizar(gltf.scene, conf); cargados.set(tipo, m); alCargar(); ok(m);
    }, undefined, () => ok(null))));
  }
  return Promise.resolve(cargados.get(tipo));
}
/* copia lista para meter en el barco, teñida hacia el color elegido (conserva luces y sombras del modelo) */
export function instancia(tipo, hex, escala, pos, incl, colores) {
  const m = cargados.get(tipo), conf = MODELOS[tipo];
  if (!m || m instanceof Promise) { cargar(tipo); return null; }
  const o = clone(m), tinte = new THREE.Color(hex || '#ffffff');
  if (conf.propio) return instanciaPropia(o, hex, colores || {}, escala, pos, incl || 0);
  o.traverse(n => {
    if (!n.isMesh && !n.isSkinnedMesh) return;
    const orig = Array.isArray(n.material) ? n.material[0] : n.material;
    const base = orig.color ? orig.color.clone() : new THREE.Color('#999999');
    const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11;
    const col = hex ? tinte.clone().multiplyScalar(0.2 + 1.0 * lum).lerp(base, 0.2) : base;
    n.material = new THREE.MeshLambertMaterial({color: col, flatShading: true, vertexColors: !!n.geometry.attributes.color});
    n.castShadow = true; n.frustumCulled = false;
  });
  const g = new THREE.Group();
  g.add(o); g.position.set(...pos); g.scale.setScalar(escala); g.rotation.z = -(incl != null ? incl : conf.incl);
  g.userData.modelo = true;
  return g;
}
export const hayModelo = tipo => !!MODELOS[tipo];
export const peanaDe = tipo => (MODELOS[tipo] || {}).peana || 0;
export const altoDe = tipo => (MODELOS[tipo] || {}).alto || 2;

/* modelo propio: los materiales se recolorean por su nombre (Mascaron, Casco, Madera... y sufijos _claro/_oscuro); Fijo_* y desconocidos conservan su color */
function instanciaPropia(o, hex, colores, escala, pos, incl) {
  const tabla = hex ? {mascaron: hex} : {};   // sin color elegido, el mascarón conserva los colores del modelo
  for (const k in COLOR_DE) if (colores[k]) tabla[k] = colores[k];
  const cache = new Map();
  const mat = orig => {
    const nombre = (orig.name || '').toLowerCase().replace(/\.\d+$/, '');
    const f = nombre.match(/^(.*?)(?:_(claro|oscuro))?$/), base = f[1], var_ = f[2];
    const k = tabla[base];
    const clave = k ? base + '|' + (var_ || '') : orig.uuid;
    if (cache.has(clave)) return cache.get(clave);
    const col = orig.color ? orig.color.clone() : new THREE.Color('#999999');
    if (k) {
      col.set(k);
      if (var_ === 'claro') col.lerp(new THREE.Color('#ffffff'), 0.25);
      if (var_ === 'oscuro') col.lerp(new THREE.Color('#000000'), 0.25);
    }
    const mt = new THREE.MeshLambertMaterial({color: col, flatShading: true, side: THREE.DoubleSide, vertexColors: false});
    cache.set(clave, mt); return mt;
  };
  o.traverse(n => {
    if (!n.isMesh && !n.isSkinnedMesh) return;
    n.material = Array.isArray(n.material) ? n.material.map(mat) : mat(n.material);
    n.castShadow = true; n.frustumCulled = false;
  });
  const g = new THREE.Group();
  g.add(o); g.position.set(...pos); g.scale.setScalar(escala / ESC_BASE); g.rotation.z = -incl;
  g.userData.modelo = true;
  return g;
}
export const propioDe = tipo => !!(MODELOS[tipo] || {}).propio;
