/* Minimapa de los barcos grandes: planta del casco con mástiles, habitaciones o elementos y el punto al que se mira.
   Tocar o arrastrar sobre él lleva la cámara allí. */
import {babor, mastilesG} from './gigante.js';
import {medidas} from './barco.js';

export function iniciarMinimapa(X) {
  const c = document.createElement('canvas'); c.className = 'ast-minimapa'; c.hidden = true;
  c.setAttribute('aria-label', 'Minimapa del barco: toca para ir a un sitio');
  X.zona.append(c);
  let esc = 1, ox = 0, oy = 0, firma = '', arrastrando = false;
  function dibujar() {
    const e = X.est();
    c.hidden = e.eslora <= 60;
    if (c.hidden) return;
    const d = medidas(e);
    if (!d.grande) { c.hidden = true; return; }
    const t = X.control.target, dentro = X.vista() === 'interior', cub = dentro ? X.cubierta() : null, sel = dentro ? X.sala() : null;
    const nueva = [Math.round(t.x), Math.round(t.z), Math.round(X.camara.position.x), Math.round(X.camara.position.z), dentro, cub, sel, X.version(), c.clientWidth].join();
    if (nueva === firma) return;
    firma = nueva;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight;
    if (!W) return;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const pts = babor(d), x0 = pts[0][0], x1 = pts[pts.length - 1][0];
    esc = Math.min((W - 8) / (x1 - x0), (H - 8) / d.B); ox = W / 2 - (x0 + x1) / 2 * esc; oy = H / 2;
    const P = (x, z) => [ox + x * esc, oy + z * esc];
    g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...P(x, -z))); for (let i = pts.length - 1; i >= 0; i--) g.lineTo(...P(pts[i][0], pts[i][1])); g.closePath();
    g.fillStyle = '#c69a62'; g.fill(); g.lineWidth = 2; g.strokeStyle = e.colores.casco; g.stroke();
    if (dentro) {
      for (const [id, s] of Object.entries(e.salas)) if (s.c === cub) {
        g.fillStyle = id === sel ? '#ffd54a' : s.cs; const [a, b] = P(s.i - 0.5, s.j - 0.5);
        g.fillRect(a, b, Math.max(2, s.w * esc), Math.max(2, s.h * esc));
      }
    } else {
      g.fillStyle = '#4a2c17';
      for (const m of mastilesG(e, d)) { g.beginPath(); g.arc(...P(m.x, m.z), Math.max(1.6, m.rm * esc), 0, 7); g.fill(); }
      for (const el of Object.values(e.elementos)) g.fillRect(...P(el.i + (el.z === 'c' ? d.xF : d.xP), el.j), 2, 2);
    }
    /* dónde se mira y desde dónde */
    const [mx, my] = P(t.x, t.z), a = Math.atan2(t.z - X.camara.position.z, t.x - X.camara.position.x);
    g.fillStyle = '#d63b2a88'; g.beginPath(); g.moveTo(mx, my); g.arc(mx, my, 16, a - Math.PI - 0.5, a - Math.PI + 0.5); g.fill();
    g.fillStyle = '#d63b2a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx, my, 4, 0, 7); g.fill(); g.stroke();
  }
  function ir(ev) {
    const r = c.getBoundingClientRect();
    X.mover((ev.clientX - r.left - ox) / esc, (ev.clientY - r.top - oy) / esc);
  }
  c.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); arrastrando = true; c.setPointerCapture(ev.pointerId); ir(ev); });
  c.addEventListener('pointermove', ev => { if (arrastrando) ir(ev); });
  for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { arrastrando = false; });
  return {dibujar};
}
