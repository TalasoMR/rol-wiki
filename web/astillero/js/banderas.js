/* Banderas: textura dibujada en un canvas (forma, fondo y símbolo de game-icons o imagen propia)
   sobre una malla que ondea. */
import * as THREE from 'three';

export const FORMAS = [['rect', 'Rectangular', 1.6, 1], ['cuadrada', 'Cuadrada', 1.1, 1.1], ['banderin', 'Banderín', 2.4, 0.8],
  ['golondrina', 'Cola de golondrina', 1.7, 1], ['estandarte', 'Estandarte', 0.8, 1.4], ['redonda', 'Redonda', 1.1, 1.1]];
const medida = f => FORMAS.find(x => x[0] === f) || FORMAS[0];

const iconos = new Map();      // «icono|color» -> canvas ya coloreado (o null mientras carga)
const texturas = new Map();    // clave completa -> {tex, canvas}
let alCargar = () => {};
export const cuandoCargue = f => { alCargar = f; };

/* dibuja el símbolo, tintado, en un canvas cuadrado */
function simbolo(icono, col) {
  const k = icono + '|' + col;
  if (iconos.has(k)) return iconos.get(k);
  iconos.set(k, null);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 192;
    const x = c.getContext('2d');
    const nw = img.naturalWidth || 192, nh = img.naturalHeight || 192, r = Math.min(192 / nw, 192 / nh);
    const w = nw * r, h = nh * r;
    x.drawImage(img, (192 - w) / 2, (192 - h) / 2, w, h);
    if (!icono.startsWith('data:')) { x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, 192, 192); }
    iconos.set(k, c);
    for (const [clave, t] of texturas) if (clave.includes(k)) { pintar(t.canvas, t.b); t.tex.needsUpdate = true; }
    alCargar();
  };
  img.onerror = () => { iconos.set(k, 'x'); };
  // los SVG de game-icons no traen tamaño: se pide uno explícito para que el canvas los escale bien
  img.src = icono.startsWith('data:') ? icono : 'icons/' + icono + '.svg';
  return null;
}

function trazado(x, forma, w, h) {
  x.beginPath();
  if (forma === 'banderin') { x.moveTo(0, 0); x.lineTo(w, h / 2); x.lineTo(0, h); }
  else if (forma === 'golondrina') { x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w * 0.78, h / 2); x.lineTo(w, h); x.lineTo(0, h); }
  else if (forma === 'estandarte') { x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h * 0.82); x.lineTo(w / 2, h); x.lineTo(0, h * 0.82); }
  else if (forma === 'redonda') x.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else x.rect(0, 0, w, h);
  x.closePath();
}
function pintar(canvas, b) {
  const x = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  x.clearRect(0, 0, w, h);
  x.save(); trazado(x, b.forma, w, h); x.clip();
  x.fillStyle = b.fondo; x.fillRect(0, 0, w, h);
  const s = simbolo(b.icono, b.color);
  const lado = Math.min(w, h) * (b.forma === 'banderin' ? 0.62 : 0.66);
  const cx = b.forma === 'banderin' ? w * 0.3 : w * 0.5, cy = b.forma === 'estandarte' ? h * 0.42 : h * 0.5;
  if (s && s !== 'x') x.drawImage(s, cx - lado / 2, cy - lado / 2, lado, lado);
  x.restore();
  x.save(); trazado(x, b.forma, w, h); x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.28)'; x.stroke(); x.restore();
}
function textura(b) {
  const clave = [b.forma, b.fondo, b.icono.length > 60 ? b.icono.length + b.icono.slice(-24) : b.icono, b.color].join('|');
  let t = texturas.get(clave + '|' + b.icono + '|' + b.color);
  if (!t) {
    const [, , ancho, alto] = medida(b.forma);
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = Math.round(256 * alto / ancho);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    t = {tex, canvas, b: {...b}};
    texturas.set(clave + '|' + b.icono + '|' + b.color, t);
    pintar(canvas, t.b); tex.needsUpdate = true;
  }
  return t.tex;
}

/* Bandera que ondea: devuelve {malla, actualizar(t)}. El mástil está en x=0 y la tela se va hacia -x. */
export function crearBandera(b, alto) {
  const [, , ancho0, alto0] = medida(b.forma);
  const h = alto, w = h * ancho0 / alto0;
  const g = new THREE.PlaneGeometry(w, h, 10, 4);
  g.translate(w / 2, 0, 0);
  const base = g.attributes.position.array.slice();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({map: textura(b), side: THREE.DoubleSide, alphaTest: 0.5}));
  m.rotation.y = Math.PI;
  m.castShadow = true;
  const pos = g.attributes.position;
  return {
    malla: m,
    actualizar(t) {
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], k = x / w;
        pos.setZ(i, Math.sin(x * 2.4 / h * 1.6 - t * 5) * 0.22 * h * k + Math.sin(t * 2.1 + y) * 0.03 * h * k);
        pos.setY(i, y + Math.sin(x * 1.5 - t * 4) * 0.05 * h * k);
      }
      pos.needsUpdate = true; g.computeVertexNormals();
    }
  };
}
