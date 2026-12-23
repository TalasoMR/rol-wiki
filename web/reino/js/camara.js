/* Cámara casi isométrica: girar, inclinar, acercar y desplazar con ratón, dedos y teclado. */
import * as THREE from 'three';
import {N, alturaEn} from './mundo.js';

export function crearCamara(lienzo, mapa, alCambiar) {
  const camara = new THREE.PerspectiveCamera(28, 1, 1, 2500);
  const v = {x: 100, z: 101, y: 9, dist: 115, giro: Math.PI / 4, incl: 0.68};
  const lim = () => {
    v.x = Math.max(2, Math.min(N - 2, v.x)); v.z = Math.max(2, Math.min(N - 2, v.z));
    v.dist = Math.max(14, Math.min(300, v.dist)); v.incl = Math.max(0.17, Math.min(1.45, v.incl));
  };
  function colocar() {
    lim();
    v.y = alturaEn(mapa, v.x, v.z);
    const h = Math.cos(v.incl) * v.dist;
    camara.position.set(v.x + Math.sin(v.giro) * h, v.y + Math.sin(v.incl) * v.dist, v.z + Math.cos(v.giro) * h);
    const p = camara.position;
    if (p.x > 0 && p.z > 0 && p.x < N && p.z < N) p.y = Math.max(p.y, alturaEn(mapa, p.x, p.z) + 4);
    camara.lookAt(v.x, v.y, v.z);
    camara.updateMatrixWorld();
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
    else if (k === '+') zoom(0.85);
    else if (k === '-') zoom(1.18);
    else return;
    e.preventDefault();
  });
  return {camara, v, colocar, cambiar, mover, zoom, girar};
}

/* Gestos sobre el lienzo. `herramienta` responde a: pulsar(e) → true si se queda el arrastre; arrastrar(e); soltar(e, fueToque); cancelar(); pasar(e) */
export function gestos(lienzo, cam, herramienta) {
  const dedos = new Map();
  let modo = null, movido = 0, previo = null;
  const dos = () => { const [a, b] = [...dedos.values()]; return {d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };
  lienzo.addEventListener('pointerdown', e => {
    lienzo.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (dedos.size === 2) { if (modo === 'herramienta') herramienta.cancelar(); modo = 'dos'; previo = dos(); return; }
    if (dedos.size > 2) return;
    movido = 0;
    if (e.button === 2 || e.button === 1 || e.shiftKey) modo = 'girar';
    else modo = herramienta.pulsar(e) ? 'herramienta' : 'mover';
  });
  lienzo.addEventListener('pointermove', e => {
    const p = dedos.get(e.pointerId);
    if (!p) { herramienta.pasar(e); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; movido += Math.abs(dx) + Math.abs(dy);
    if (modo === 'dos' && dedos.size >= 2) {
      const q = dos();
      let giro = q.a - previo.a; if (giro > Math.PI) giro -= 2 * Math.PI; if (giro < -Math.PI) giro += 2 * Math.PI;
      cam.v.dist *= previo.d / Math.max(10, q.d); cam.v.giro += giro;
      /* los dos dedos juntos hacia arriba o abajo inclinan la vista */
      cam.v.incl += (q.y - previo.y) * 0.004;
      cam.mover(q.x - previo.x, 0); previo = q;
    } else if (modo === 'girar') cam.girar(-dx * 0.006, dy * 0.005);
    else if (modo === 'mover') cam.mover(dx, dy);
    else if (modo === 'herramienta') herramienta.arrastrar(e);
  });
  const fin = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (modo === 'herramienta') herramienta.soltar(e, movido < 8);
    else if (modo === 'mover' && movido < 8 && e.type === 'pointerup') herramienta.toque(e);
    if (!dedos.size) modo = null; else if (modo === 'dos') modo = 'nada';
  };
  lienzo.addEventListener('pointerup', fin);
  lienzo.addEventListener('pointercancel', fin);
  lienzo.addEventListener('contextmenu', e => e.preventDefault());
  lienzo.addEventListener('wheel', e => { e.preventDefault(); cam.zoom(Math.exp(e.deltaY * 0.0012)); }, {passive: false});
}
