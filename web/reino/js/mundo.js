/* Formato del mapa del reino (sin DOM ni Three: también lo usa scripts/generar_reino.mjs).
   Casilla = 1 m de escena. Alturas por vértice (0-255, en escalones de 0,35). Suelo y adornos por casilla. */
export const N = 200;                 // casillas por lado
export const V = N + 1;               // vértices por lado
export const ESCALON = 0.35;
export const TROZO = 40;              // casillas por lado de cada documento guardado
export const NT = N / TROZO;          // documentos por lado
export const SUELOS = [['Hierba', '#7ba24a'], ['Roca', '#8d8a84'], ['Tierra', '#a07a4f'], ['Nieve', '#eef3f6'], ['Camino', '#c6ab78'], ['Agua', '#3f8fb5']];
export const AGUA = 5, CAMINO = 4, NIEVE = 3, ROCA = 1;
export const ADORNOS = ['', 'Pino', 'Pino alto', 'Roca', 'Peñasco', 'Arbusto', 'Piedra de río'];
export const PIEDRA_RIO = 6;          // la única que va dentro del agua

/* los vértices del borde derecho e inferior van en el último trozo */
export const anchoV = c => c === NT - 1 ? TROZO + 1 : TROZO;
export const trozoV = (vx, vz) => [Math.min(NT - 1, Math.floor(vx / TROZO)), Math.min(NT - 1, Math.floor(vz / TROZO))];
export const trozoC = (i, j) => [Math.floor(i / TROZO), Math.floor(j / TROZO)];
export const idTrozo = (cx, cz) => 't_' + cx + '_' + cz;

export function a64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
export function de64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

export const vacio = () => ({h: new Uint8Array(V * V), t: new Uint8Array(N * N), d: new Uint8Array(N * N)});
/* recorre los índices de un trozo: fn(local, global) */
function recorre(cx, cz, vertices, fn) {
  const w = vertices ? anchoV(cx) : TROZO, alto = vertices ? anchoV(cz) : TROZO, paso = vertices ? V : N;
  for (let z = 0; z < alto; z++) for (let x = 0; x < w; x++) fn(z * w + x, (cz * TROZO + z) * paso + cx * TROZO + x);
}
export function cortar(m, cx, cz) {
  const out = {};
  for (const k of ['h', 't', 'd']) {
    const w = k === 'h' ? anchoV(cx) * anchoV(cz) : TROZO * TROZO, u = new Uint8Array(w);
    recorre(cx, cz, k === 'h', (l, g) => { u[l] = m[k][g]; });
    out[k] = a64(u);
  }
  return out;
}
export function pegar(m, cx, cz, doc) {
  for (const k of ['h', 't', 'd']) {
    if (typeof doc[k] !== 'string') continue;
    const u = de64(doc[k]);
    recorre(cx, cz, k === 'h', (l, g) => { if (l < u.length) m[k][g] = u[l]; });
  }
}

/* altura (en unidades de escena) en un punto cualquiera */
export function alturaEn(m, x, z) {
  const i = Math.max(0, Math.min(N - 1, Math.floor(x))), j = Math.max(0, Math.min(N - 1, Math.floor(z)));
  const u = Math.max(0, Math.min(1, x - i)), v = Math.max(0, Math.min(1, z - j)), a = j * V + i;
  const h00 = m.h[a], h10 = m.h[a + 1], h01 = m.h[a + V], h11 = m.h[a + V + 1];
  return ((h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v) * ESCALON;
}

/* huella de un reino guardado (terreno y edificios), sin depender del orden de las claves */
export function huella(trozos, edificios) {
  const orden = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(c => [c, v[c]])) : v);
  const t = orden(trozos) + orden(edificios);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16);
}
