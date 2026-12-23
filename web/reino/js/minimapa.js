/* Minimapa: relieve, edificios y lo que se está viendo. Tocar o arrastrar lleva la cámara allí. */
import {N, V, SUELOS} from './mundo.js';
import {EDIFICIOS, medidas} from './catalogo.js';

const RGB = SUELOS.map(s => [1, 3, 5].map(k => parseInt(s[1].slice(k, k + 2), 16)));

export function crearMinimapa(lienzo, mapa, cam, edificios) {
  lienzo.width = lienzo.height = N;
  const ctx = lienzo.getContext('2d');
  const fondo = document.createElement('canvas'); fondo.width = fondo.height = N;
  let sucio = true;
  function pintaFondo() {
    const f = fondo.getContext('2d'), img = f.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const h = mapa.h[j * V + i], luz = 0.8 + h / 220 + (h - mapa.h[(j + 1) * V + i + 1]) * 0.035, a = mapa.d[j * N + i];
      const c = a === 1 || a === 2 || a === 5 ? [52, 92, 50] : a ? [105, 101, 96] : RGB[mapa.t[j * N + i]];
      const k = (j * N + i) * 4;
      img.data[k] = c[0] * luz; img.data[k + 1] = c[1] * luz; img.data[k + 2] = c[2] * luz; img.data[k + 3] = 255;
    }
    f.putImageData(img, 0, 0);
  }
  function dibujar() {
    if (sucio) { pintaFondo(); sucio = false; }
    ctx.drawImage(fondo, 0, 0);
    for (const e of Object.values(edificios())) {
      const [w, h] = medidas(e.t, e.g);
      ctx.fillStyle = EDIFICIOS[e.t] && EDIFICIOS[e.t].suelo ? '#e8cf98' : EDIFICIOS[e.t] && EDIFICIOS[e.t].muro ? '#6b4629' : e.t === 'casa_real' ? '#ffd35a' : '#e8553d';
      ctx.fillRect(e.i, e.j, w, h);
    }
    const v = cam.v, r = v.dist * 0.27, s = Math.sin(v.giro), c = Math.cos(v.giro);
    ctx.save(); ctx.translate(v.x, v.z); ctx.rotate(Math.atan2(-s, c));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-r * 1.2, -r, r * 2.4, r * 2);
    ctx.beginPath(); ctx.moveTo(-6, r + 1); ctx.lineTo(6, r + 1); ctx.lineTo(0, r + 9); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
  }
  let pulsado = false;
  const ir = e => {
    const r = lienzo.getBoundingClientRect();
    cam.v.x = (e.clientX - r.left) / r.width * N; cam.v.z = (e.clientY - r.top) / r.height * N; cam.cambiar();
  };
  lienzo.addEventListener('pointerdown', e => { pulsado = true; lienzo.setPointerCapture(e.pointerId); ir(e); });
  lienzo.addEventListener('pointermove', e => { if (pulsado) ir(e); });
  lienzo.addEventListener('pointerup', () => { pulsado = false; });
  lienzo.addEventListener('pointercancel', () => { pulsado = false; });
  return {dibujar, cambiado() { sucio = true; }};
}
