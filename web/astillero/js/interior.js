/* Interior del barco: cubiertas interiores (1,7 m de suelo a suelo), casillas válidas dentro del casco,
   dibujo de habitaciones (suelo y paredes) y muebles (piezas .glb de modelos/interior/). */
import * as THREE from 'three';
import {Sopa, color, caja} from './sopa.js';
import {poner, matriz, paleta} from './piezas.js';
import {medidas, normalizar, corteCasco} from './barco.js';
import {sueloG} from './gigante.js';
import {porMueble, casillasM, huellaM, giroPared} from './habitaciones.js';

export const PISO = 1.7;
export const MURO = 0.9;           // altura de las paredes en el corte (para ver dentro)

/* cubiertas interiores de arriba abajo; c = 0 es la bodega (la base del casco) */
export function cubiertasInt(e) {
  const d = medidas(e), r = [];
  for (let n = 1; n <= e.cubiertas; n++) r.push({c: n, nombre: 'Cubierta ' + n, y: d.deckY - PISO * n, techo: d.deckY - PISO * (n - 1)});
  const techo = d.deckY - PISO * e.cubiertas;       // la bodega es la base del casco: su suelo queda una cubierta (1,7 m) bajo el techo, donde ya hay anchura
  r.push({c: 0, nombre: 'Bodega', y: Math.max(techo - PISO, d.keelY + 0.4), techo});
  return r;
}
export function contextoInt(est) {
  const e = normalizar(est), d = medidas(e), decks = cubiertasInt(e), memo = new Map();
  const valida = (c, i, j) => {
    const k = c + '|' + i + '|' + j;
    if (memo.has(k)) return memo.get(k);
    const dk = decks.find(x => x.c === c);
    let ok = !!dk;
    if (ok) {
      const y = dk.y + 0.6;
      for (const dx of [-0.5, 0, 0.5]) if (corteCasco(e, i + dx, y) < Math.abs(j) + 0.5 + 0.2) { ok = false; break; }
    }
    memo.set(k, ok); return ok;
  };
  return {e, d, decks, valida};
}
export const celdasDe = s => { const r = []; for (let a = 0; a < s.w; a++) for (let b = 0; b < s.h; b++) r.push([s.i + a, s.j + b]); return r; };
/* todas las casillas válidas de una cubierta */
export function casillasCubierta(ctx, c) {
  const r = [], L = Math.ceil(ctx.d.L / 2) + 1, B = Math.ceil(ctx.d.B / 2) + 1;
  for (let i = -L; i <= L; i++) for (let j = -B; j <= B; j++) if (ctx.valida(c, i, j)) r.push([i, j]);
  return r;
}
/* ¿cabe la sala s (con id) en su cubierta? dentro del casco y sin pisar otra */
export function salaCabe(ctx, s, id) {
  if (!ctx.decks.some(x => x.c === s.c) || s.w < 1 || s.h < 1) return false;
  /* el casco es simétrico y sin entrantes: basta mirar las dos casillas de cada fila más alejadas de la crujía */
  for (let a = 0; a < s.w; a++) if (!ctx.valida(s.c, s.i + a, s.j) || !ctx.valida(s.c, s.i + a, s.j + s.h - 1)) return false;
  for (const [oid, o] of Object.entries(ctx.e.salas)) {
    if (oid === id || o.c !== s.c) continue;
    if (s.i < o.i + o.w && o.i < s.i + s.w && s.j < o.j + o.h && o.j < s.j + s.h) return false;
  }
  return true;
}
/* primer sitio libre de la cubierta para una sala de w×h (de popa a proa) */
export function sitioLibre(ctx, c, w, h, cerca) {
  if (ctx.d.grande) {          // barcos gigantes: en anillos alrededor de donde se está mirando
    const x = Math.round((cerca ? cerca.x : 0) - w / 2), z = Math.round((cerca ? cerca.z : 0) - h / 2);
    for (let r = 0; r <= 400; r += r < 40 ? 1 : 4) {
      const paso = r < 40 ? 1 : 4;
      for (let a = -r; a <= r; a += paso) for (const [i, j] of [[x + a, z - r], [x + a, z + r], [x - r, z + a], [x + r, z + a]])
        if (salaCabe(ctx, {c, i, j, w, h}, null)) return {i, j};
    }
    return null;
  }
  const L = Math.ceil(ctx.d.L / 2) + 1, B = Math.ceil(ctx.d.B / 2);
  const cand = [];
  for (let i = -L; i <= L; i++) for (let j = -B; j <= B; j++) cand.push([i, j]);
  cand.sort((a, b) => Math.abs(a[0]) * 0.6 + Math.abs(a[1]) * 1.5 - (Math.abs(b[0]) * 0.6 + Math.abs(b[1]) * 1.5));
  for (const [i, j] of cand) if (salaCabe(ctx, {c, i, j, w, h}, null)) return {i, j};
  return null;
}

/* ================== muebles ================== */
/* cada mueble es un .glb (modelos/interior/); nueve piezas de la cubierta (barriles, cajas, cofres...) se reutilizan como muebles */
const PRESTADAS = new Set(['barril', 'pila_barriles', 'caja', 'pila_cajas', 'sacos', 'cofre', 'cofre_grande', 'rollo_cuerda', 'cubo_agua']);
export const archivoMueble = t => (PRESTADAS.has(t) ? 'cubierta/' : 'interior/') + t;
/* altura del tablero de las mesas, para subir el farol de mesa encima */
const SOBRE = {mesa: 0.78, mesa_comedor: 0.78, mesa_redonda: 0.78, escritorio: 0.77, mesa_cartas: 0.80, banco_trabajo: 0.82};
const PARED_X = -0.43;        // las piezas de pared tienen su plano X = 0 en la cara de la pared, a 7 cm del borde de la casilla

function amueblar(S, e, s, pal) {
  for (const m of s.m || []) {
    const p = porMueble[m.t]; if (!p) continue;
    const g = p.pared ? giroPared(s, m) : m.g, [wx, wz] = huellaM(m.t, m.g);
    const cx = s.i + m.i - 0.5 + (p.pared ? 0.5 : wx / 2), cz = s.j + m.j - 0.5 + (p.pared ? 0.5 : wz / 2);
    let y = s.y0 + 0.04;
    if (m.t === 'farol_mesa') {                                   // va sobre el tablero de la mesa que tenga debajo
      const bajo = (s.m || []).find(o => SOBRE[o.t] && casillasM(o).some(([i, j]) => i === m.i && j === m.j));
      if (bajo) y += SOBRE[bajo.t];
    }
    const M = matriz(cx, y, cz, -g * Math.PI / 2);
    if (p.pared) M.multiply(new THREE.Matrix4().makeTranslation(PARED_X, 0, 0));
    poner(S, null, archivoMueble(m.t), M, pal);
  }
}

/* ================== etiquetas y retratos ================== */
const texturas = new Map();
function textoTextura(txt) {
  if (texturas.has(txt)) return texturas.get(txt);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = 'bold 44px Georgia, serif';
  const w = Math.ceil(x.measureText(txt).width) + 40; c.width = w; c.height = 72;
  x.font = 'bold 44px Georgia, serif'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(11,30,45,.78)'; x.beginPath(); x.roundRect(0, 6, w, 60, 18); x.fill();
  x.fillStyle = '#f6e3b0'; x.fillText(txt, 20, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const r = {t, ratio: w / 72}; texturas.set(txt, r); return r;
}
const retratos = new Map();
export function retratoTextura(url, alCargar) {
  if (retratos.has(url)) return retratos.get(url);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const dibujar = img => {
    const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128);
    x.save(); x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.clip();
    if (img) { const k = Math.max(128 / img.width, 128 / img.height); x.drawImage(img, 64 - img.width * k / 2, 64 - img.height * k / 2, img.width * k, img.height * k); }
    else { x.fillStyle = '#5b6b78'; x.fillRect(0, 0, 128, 128); x.font = '70px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🧑', 64, 70); }
    x.restore(); x.lineWidth = 7; x.strokeStyle = '#e0b43c'; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.stroke();
    t.needsUpdate = true;
  };
  dibujar(null);
  if (url) { const im = new Image(); im.onload = () => { dibujar(im); if (alCargar) alCargar(); }; im.src = url; }
  retratos.set(url, t); return t;
}
const sprite = (tex, w, h, y, x, z) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, depthTest: false, transparent: true}));
  s.scale.set(w, h, 1); s.position.set(x, y, z); s.renderOrder = 10; return s;
};

/* ================== el interior de una cubierta ================== */
/* o = {c: cubierta que se ve, sala: id seleccionada, mueble: índice, personas: Map id → {nombre, retrato}, alCargar} */
export function construirInterior(est, o) {
  const ctx = contextoInt(est), e = ctx.e, dk = ctx.decks.find(x => x.c === o.c) || ctx.decks[0];
  const grupo = new THREE.Group(), S = new Sopa(), info = {salas: [], muebles: [], y0: dk.y, c: dk.c};
  const sueloLibre = color(e.colores.madera, -0.12);
  const ocupadas = new Set();
  const salas = Object.entries(e.salas).filter(([, s]) => s.c === dk.c);
  for (const [, s] of salas) for (const [i, j] of celdasDe(s)) ocupadas.add(i + ',' + j);
  const foco = ctx.d.grande ? o.foco || {x: 0, z: 0, r: 40} : null;
  if (!foco) for (const [i, j] of casillasCubierta(ctx, dk.c)) if (!ocupadas.has(i + ',' + j)) caja(S, [i, dk.y - 0.03, j], [0.95, 0.06, 0.95], sueloLibre);
  if (foco) {          // suelo entero de una pieza y casillas solo alrededor de donde se mira
    sueloG(S, ctx.d, dk.y - 0.09, sueloLibre);
    const claro = color(e.colores.madera, -0.02), R = Math.min(foco.r, 40);
    for (let i = Math.floor(foco.x - R); i <= foco.x + R; i++) for (let j = Math.floor(foco.z - R); j <= foco.z + R; j++)
      if (!ocupadas.has(i + ',' + j) && ctx.valida(dk.c, i, j)) caja(S, [i, dk.y - 0.05, j], [0.92, 0.04, 0.92], claro);
  }
  /* lejos de donde se mira, las habitaciones son rectángulos con su color */
  const lejania = s => foco ? Math.hypot(Math.max(s.i - foco.x, 0, foco.x - s.i - s.w), Math.max(s.j - foco.z, 0, foco.z - s.j - s.h)) : 0;
  let detalladas = 0;
  const conDetalle = new Set(salas.slice().sort((a, b) => lejania(a[1]) - lejania(b[1])).filter(([id, s]) => !foco || id === o.sala || (lejania(s) < foco.r && detalladas++ < 60)).map(x => x[0]));
  for (const [id, s0] of salas) {
    const s = {...s0, y0: dk.y}, ok = salaCabe(ctx, s0, id);
    const K = {suelo: color(s.cs), pared: color(s.cp)}, pal = paleta(e.colores, {detalle: s.cd});
    const x0 = s.i - 0.5, z0 = s.j - 0.5, x1 = x0 + s.w, z1 = z0 + s.h;
    caja(S, [(x0 + x1) / 2, dk.y - 0.02, (z0 + z1) / 2], [s.w, 0.08, s.h], ok ? K.suelo : color('#a04040'));
    const cerca = conDetalle.has(id);
    for (const [cx, cz, sx, sz] of [[(x0 + x1) / 2, z0, s.w + 0.14, 0.14], [(x0 + x1) / 2, z1, s.w + 0.14, 0.14], [x0, (z0 + z1) / 2, 0.14, s.h], [x1, (z0 + z1) / 2, 0.14, s.h]])
      caja(S, [cx, dk.y + (cerca ? MURO : 0.2) / 2, cz], [sx, cerca ? MURO : 0.2, sz], K.pared);
    if (cerca) amueblar(S, e, s, pal);
    info.salas.push({id, caja: new THREE.Box3(new THREE.Vector3(x0, dk.y, z0), new THREE.Vector3(x1, dk.y + 1.5, z1)), valida: ok});
    (s.m || []).forEach((m, idx) => {
      const p = porMueble[m.t]; if (!p) return;
      const [wx, wz] = huellaM(m.t, m.g);
      info.muebles.push({sala: id, idx, caja: new THREE.Box3(new THREE.Vector3(s.i + m.i - 0.5, dk.y, s.j + m.j - 0.5), new THREE.Vector3(s.i + m.i - 0.5 + wx, dk.y + Math.max(0.4, p.alto), s.j + m.j - 0.5 + wz))});
    });
  }
  /* la pared que se está arrastrando, en amarillo (en rojo si ya no puede ir más allá) */
  const tirada = o.pared && salas.find(([id]) => id === o.pared.sala);
  if (tirada) {
    const s = tirada[1], x0 = s.i - 0.5, z0 = s.j - 0.5, x1 = x0 + s.w, z1 = z0 + s.h, l = o.pared.lado;
    const pos = l[0] === 'x' ? [l === 'x0' ? x0 : x1, dk.y + MURO / 2 + 0.03, (z0 + z1) / 2] : [(x0 + x1) / 2, dk.y + MURO / 2 + 0.03, l === 'z0' ? z0 : z1];
    caja(S, pos, l[0] === 'x' ? [0.2, MURO + 0.08, s.h + 0.16] : [s.w + 0.16, MURO + 0.08, 0.2], color(o.pared.roja ? '#e0392b' : '#ffd54a'));
  }
  const malla = new THREE.Mesh(S.geometria(), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide}));
  grupo.add(malla);
  /* nombres y retratos */
  for (const [id, s] of salas) {
    if (!conDetalle.has(id)) continue;
    const cx = s.i - 0.5 + s.w / 2, cz = s.j - 0.5 + s.h / 2, tx = textoTextura(s.n || 'Sin nombre');
    grupo.add(sprite(tx.t, 0.42 * tx.ratio, 0.42, dk.y + 1.3, cx, cz));
    const gente = (s.p || []).filter(pid => o.personas && o.personas.has(pid));
    gente.slice(0, 6).forEach((pid, k, a) => {
      const pe = o.personas.get(pid);
      grupo.add(sprite(retratoTextura(pe.retrato, o.alCargar), 0.8, 0.8, dk.y + 0.85, cx + (k - (a.length - 1) / 2) * 0.86, cz));
    });
  }
  /* selección */
  const marco = (b, col) => { const h = new THREE.Box3Helper(b, col); h.renderOrder = 11; h.material.depthTest = false; grupo.add(h); };
  const ss = o.sala && info.salas.find(x => x.id === o.sala);
  if (ss) marco(new THREE.Box3(new THREE.Vector3(ss.caja.min.x, dk.y + 0.02, ss.caja.min.z), new THREE.Vector3(ss.caja.max.x, dk.y + MURO, ss.caja.max.z)), new THREE.Color('#ffd54a'));
  const sm = o.sala && o.mueble != null && info.muebles.find(x => x.sala === o.sala && x.idx === o.mueble);
  if (sm) marco(sm.caja, new THREE.Color('#7dff8a'));
  grupo.userData = {info, ctx};
  return grupo;
}
export function liberarInterior(g) {   // las texturas de nombres y retratos se guardan para reutilizarlas
  g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.isSprite) o.material.dispose(); });
}
