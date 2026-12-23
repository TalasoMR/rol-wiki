/* Cámara casi isométrica: girar, inclinar, acercar y desplazar. Teclas propias: W A S D / flechas, Q y E. */
import * as THREE from 'three';
import {N, alturaEn} from './mundo.js';
import {crearControles, proyeccion} from '../../js/controles3d.js';

export function crearCamara(lienzo, mapa, alCambiar) {
  const camara = new THREE.PerspectiveCamera(28, 1, 1, 2500);
  const v = {x: 100, z: 101, y: 9, dist: 115, giro: Math.PI / 4, incl: 0.68};
  const lente = proyeccion(camara, () => v.dist);
  const lim = () => {
    v.x = Math.max(2, Math.min(N - 2, v.x)); v.z = Math.max(2, Math.min(N - 2, v.z));
    v.dist = Math.max(14, Math.min(300, v.dist)); v.incl = Math.max(0, Math.min(Math.PI / 2 - 0.001, v.incl));
  };
  function colocar() {
    lim();
    v.y = alturaEn(mapa, v.x, v.z);
    const h = Math.cos(v.incl) * v.dist;
    camara.position.set(v.x + Math.sin(v.giro) * h, v.y + Math.sin(v.incl) * v.dist, v.z + Math.cos(v.giro) * h);
    const p = camara.position;
    if (!lente.orto && p.x > 0 && p.z > 0 && p.x < N && p.z < N) p.y = Math.max(p.y, alturaEn(mapa, p.x, p.z) + 4);
    camara.lookAt(v.x, v.y, v.z);
    camara.updateMatrixWorld();
    if (lente.orto) camara.updateProjectionMatrix();
  }
  const cambiar = () => { colocar(); alCambiar(); };
  /* desplaza lo que se mira según lo arrastrado en pantalla */
  function mover(dx, dy) {
    const k = 2 * v.dist * Math.tan(camara.fov * Math.PI / 360) / lienzo.clientHeight;
    const s = Math.sin(v.giro), c = Math.cos(v.giro), fondo = dy * k / Math.max(0.35, Math.sin(v.incl));
    v.x -= c * dx * k + s * fondo; v.z -= -s * dx * k + c * fondo;
    cambiar();
  }
  const zoom = f => { v.dist *= f; cambiar(); };
  const girar = (a, i) => { v.giro += a; v.incl += i || 0; cambiar(); };
  addEventListener('keydown', e => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase(), paso = 60;
    if (k === 'w' || k === 'arrowup') mover(0, paso);
    else if (k === 's' || k === 'arrowdown') mover(0, -paso);
    else if (k === 'a' || k === 'arrowleft') mover(paso, 0);
    else if (k === 'd' || k === 'arrowright') mover(-paso, 0);
    else if (k === 'q') girar(-Math.PI / 12);
    else if (k === 'e') girar(Math.PI / 12);
    else return;
    e.preventDefault();
  });
  return {camara, lente, v, colocar, cambiar, mover, zoom, girar};
}

/* Ratón, teclado numérico y dedos como en Blender (js/controles3d.js). `herramienta` se queda el clic izquierdo (o el dedo) cuando pulsar(e) → true.
   `extra` = {aviso, seleccion() → {x, z, r} | null, todo() → {x, z, r}} para encuadrar. */
export function gestos(lienzo, cam, herramienta, extra) {
  const v = cam.v, tope = Math.PI / 2 - 0.001;
  const VISTAS = {frente: [0, 0], atras: [Math.PI, 0], derecha: [Math.PI / 2, 0], izquierda: [-Math.PI / 2, 0], planta: [0, tope], abajo: [Math.PI, tope]};     // el terreno no se ve desde abajo: la contraria de la planta es la planta girada
  const girarA = (giro, incl) => { v.giro = giro; v.incl = incl; cam.cambiar(); };
  return crearControles(lienzo, {
    herramienta,
    orbitar(dx, dy) { cam.lente.alOrbitar(); cam.girar(-dx * 0.006, dy * 0.005); },
    girar(a, e) { cam.lente.alOrbitar(); cam.girar(a, e); },
    desplazar: cam.mover,
    acercar: cam.zoom,
    vista(n) { cam.lente.deVista(); girarA(...VISTAS[n]); },
    opuesta() { girarA(v.giro + Math.PI, v.incl); },
    orto() { cam.lente.alternar(); cam.cambiar(); extra.aviso(cam.lente.orto ? 'Vista ortográfica' : 'Vista en perspectiva'); },
    encuadrar(todo) {
      const p = (!todo && extra.seleccion()) || extra.todo();
      v.x = p.x; v.z = p.z; v.dist = p.r * 2.6 / Math.min(1, cam.camara.aspect) + 14; cam.cambiar();
    }
  });
}
