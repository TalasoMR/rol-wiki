/* Miniaturas del catálogo: cada edificio se dibuja una vez desde su modelo y se guarda como imagen. */
import * as THREE from 'three';
import {EDIFICIOS} from './catalogo.js';
import {geoEdificio} from './modelos.js';

const LADO = 128, hechas = new Map(), NADA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
/* <img> de una miniatura; si su modelo aún no ha llegado sale vacía y `rellenar` la completa después */
export const imagen = (t, nivel) => '<img data-mini="' + t + '|' + nivel + '" src="' + (miniatura(t, nivel) || NADA) + '" alt="">';
export function rellenar() {
  for (const i of document.querySelectorAll('img[data-mini]')) if (i.src === NADA) { const [t, n] = i.dataset.mini.split('|'), url = miniatura(t, +n); if (url) i.src = url; }
}
let taller = null;
function miniatura(t, nivel) {
  const clave = t + nivel;
  if (hechas.has(clave)) return hechas.get(clave);
  const e = EDIFICIOS[t], muro = e.muro && t !== 'puerta', geos = muro ? [geoEdificio(t, nivel, 'poste'), geoEdificio(t, nivel, 'tramo')] : [geoEdificio(t, nivel)];
  if (geos.includes(null)) return null;
  if (!taller) {
    const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    renderer.setSize(LADO, LADO, false);
    const escena = new THREE.Scene(), sol = new THREE.DirectionalLight('#fff0d4', 2.2);
    sol.position.set(3, 8, 5);
    escena.add(new THREE.HemisphereLight('#ffffff', '#6d7a5a', 1.8), sol);
    taller = {renderer, escena, camara: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100), mat: new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true})};
  }
  const {renderer, escena, camara, mat} = taller, grupo = new THREE.Group();
  if (muro) for (const x of [-1, 0, 1]) {
    const poste = new THREE.Mesh(geos[0], mat); poste.position.x = x; grupo.add(poste);
    for (const giro of [0, Math.PI]) { if ((x === 1 && !giro) || (x === -1 && giro)) continue; const tramo = new THREE.Mesh(geos[1], mat); tramo.position.x = x; tramo.rotation.y = giro; grupo.add(tramo); }
  } else grupo.add(new THREE.Mesh(geos[0], mat));
  escena.add(grupo);
  const caja = new THREE.Box3().setFromObject(grupo), c = caja.getCenter(new THREE.Vector3()), tam = caja.getSize(new THREE.Vector3());
  camara.position.copy(c).add(new THREE.Vector3(1, 0.8, 1.35).normalize().multiplyScalar(30)); camara.lookAt(c);
  const m = Math.max(tam.y * 0.62, Math.hypot(tam.x, tam.z) * 0.46);
  Object.assign(camara, {left: -m, right: m, top: m, bottom: -m}); camara.updateProjectionMatrix();
  renderer.render(escena, camara);
  const url = renderer.domElement.toDataURL();
  escena.remove(grupo);
  hechas.set(clave, url);
  return url;
}
