/* Miniaturas del catálogo: cada pieza .glb se dibuja una vez en un lienzo aparte y se guarda como imagen.
   Se hacen de una en una para no atascar el móvil; salen de los propios modelos, así que no hay imágenes que mantener. */
import * as THREE from 'three';
import {Sopa} from './sopa.js';
import {pedir, poner, paleta} from './piezas.js';
import {POR_DEFECTO} from './barco.js';

const LADO = 160;
let taller = null, cola = Promise.resolve();
const hechas = new Map();            // 'carpeta/archivo' -> Promise<dataURL | null>

function montar() {
  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
  renderer.setSize(LADO, LADO, false);
  const escena = new THREE.Scene(), sol = new THREE.DirectionalLight('#fff0d4', 2.3);
  sol.position.set(4, 8, 5);
  escena.add(new THREE.HemisphereLight('#ffffff', '#8a7a66', 1.9), sol);
  return {renderer, escena, camara: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), pal: paleta(POR_DEFECTO().colores, {detalle: '#a33b3b'})};
}

function dibujar(nombre, dePared) {
  if (!taller) taller = montar();
  const {renderer, escena, camara, pal} = taller;
  const S = new Sopa();
  if (!poner(S, null, nombre, new THREE.Matrix4(), pal) || !S.p.length) return null;
  const malla = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide}));
  escena.add(malla);
  /* encuadre ajustado: se proyectan los vértices sobre el plano de la cámara (las piezas miran hacia +X) */
  const dir = new THREE.Vector3(...(dePared ? [1, 0.3, 0.55] : [0.85, 0.75, 0.9])).normalize();
  malla.geometry.computeBoundingBox();
  const c = malla.geometry.boundingBox.getCenter(new THREE.Vector3());
  camara.position.copy(c).addScaledVector(dir, 20); camara.lookAt(c); camara.updateMatrixWorld();
  const a = malla.geometry.attributes.position, v = new THREE.Vector3(), min = [1e9, 1e9], max = [-1e9, -1e9];
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(camara.matrixWorldInverse);
    min[0] = Math.min(min[0], v.x); max[0] = Math.max(max[0], v.x); min[1] = Math.min(min[1], v.y); max[1] = Math.max(max[1], v.y);
  }
  const x = (min[0] + max[0]) / 2, y = (min[1] + max[1]) / 2, m = Math.max(max[0] - min[0], max[1] - min[1]) * 0.54 || 1;
  camara.left = x - m; camara.right = x + m; camara.top = y + m; camara.bottom = y - m; camara.updateProjectionMatrix();
  renderer.render(escena, camara);
  const url = renderer.domElement.toDataURL('image/png');
  escena.remove(malla); malla.geometry.dispose(); malla.material.dispose();
  return url;
}

export function miniatura(nombre, dePared) {
  if (!hechas.has(nombre)) {
    const lista = pedir(nombre);                                  // las descargas van en paralelo; el dibujo, en cola
    const p = cola.then(() => lista).then(() => new Promise(ok => setTimeout(() => {
      try { ok(dibujar(nombre, dePared)); } catch (e) { ok(null); }
    }, 0)));
    cola = p; hechas.set(nombre, p);
  }
  return hechas.get(nombre);
}
