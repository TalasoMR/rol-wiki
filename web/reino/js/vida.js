/* La vida del pueblo: aldeanos, guardias y animales. Solo decoración: nada se guarda ni cuenta en las estadísticas.
   La gente anda por caminos, plazas y puentes (más el paso justo hasta cada puerta); los guardias, además, junto a la muralla. */
import * as THREE from 'three';
import {N, V, ESCALON, CAMINO, AGUA, alturaEn} from './mundo.js';
import {EDIFICIOS, medidas} from './catalogo.js';
import {piezasGente, piezasAnimales, CADERA, HOMBRO, CUELLO} from './figuras.js';

const ROPA = ['#b9423a', '#3d6a8c', '#4f8a45', '#c99a2e', '#7a4f8f', '#2f8c84', '#b86b2b', '#8c3b5e', '#566b2f', '#d8cdb4'];
const PANTALON = ['#4a3a2a', '#35424f', '#5b5348', '#6b4629'];
const PIEL = ['#f1c9a5', '#dfa97e', '#b97c52', '#8a5a3a'], PIEL_TIEFLING = ['#b4484a', '#a63d3f', '#c2604e', '#98373f'];
/* cómo se ve cada aspecto de grupo: piel, alto, ancho y piezas propias */
const RAZAS = {
  humano: {piel: PIEL}, tiefling: {piel: PIEL_TIEFLING, cuernos: true, cola: true}, elfo: {piel: ['#f6d9bd', '#e8c39c'], alto: 1.1, ancho: 0.92, orejas: true},
  enano: {piel: PIEL, alto: 0.74, ancho: 1.18, barba: true}, orco: {piel: ['#6f8f4a', '#5d7d40'], alto: 1.14, ancho: 1.2}, goblin: {piel: ['#8aa84e', '#9cb85a'], alto: 0.7, ancho: 0.9, orejas: true}
};
const claro = new THREE.Color();
/* reparte n figuras entre los grupos según su cantidad; los que tienen a alguien salen al menos con una */
export function reparto(grupos, n) {
  const l = grupos.filter(g => g.cantidad > 0).sort((a, b) => b.cantidad - a.cantidad).slice(0, n), t = l.reduce((s, g) => s + g.cantidad, 0);
  if (!l.length) return [];
  const partes = l.map(g => ({g, k: 1, resto: (n - l.length) * g.cantidad / t}));
  let libres = n - l.length;
  for (const p of partes) { const e = Math.floor(p.resto); p.k += e; p.resto -= e; libres -= e; }
  partes.sort((a, b) => b.resto - a.resto);
  for (let k = 0; k < libres; k++) partes[k % partes.length].k++;
  return partes.flatMap(p => Array(p.k).fill(p.g));
}
const PELO = ['#2b1d0e', '#6b4629', '#a8661f', '#d9b25a', '#9a9a9a', '#1d1d24'];
const TIENDAS = ['tienda', 'herreria', 'armeria', 'panaderia', 'alquimista', 'sastre', 'mercado'];
const CASAS = ['casa_p', 'casa_m', 'casa_g', 'casa_real'];
const VECINAS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const MAX_PIEZAS = 260;

const azar = (a, b) => a + Math.random() * (b - a);
const uno = l => l[Math.floor(Math.random() * l.length)];
const idx = (i, j) => j * N + i;

export function crearVida(escena, mapa, edificios, postura, grupos, movil) {
  const MAX_GENTE = movil ? 35 : 80, MAX_GUARDIAS = movil ? 9 : 16, MAX_ANIMALES = movil ? 12 : 30;
  const grupo = new THREE.Group(); escena.add(grupo);
  const mat = new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true});
  const matSombra = new THREE.MeshBasicMaterial({color: '#000000', transparent: true, opacity: 0.22, depthWrite: false});
  const piezas = Object.assign(piezasGente(), piezasAnimales()), mallas = {};
  for (const [nombre, g] of Object.entries(piezas)) {
    const m = new THREE.InstancedMesh(g, nombre === 'sombra' ? matSombra : mat, MAX_PIEZAS);
    if (nombre !== 'sombra') for (let k = 0; k < MAX_PIEZAS; k++) m.setColorAt(k, new THREE.Color('#ffffff'));
    m.count = 0; m.frustumCulled = false; grupo.add(m); mallas[nombre] = m;
  }

  /* ================= por dónde se puede andar ================= */
  const libre = new Uint8Array(N * N), anda = new Uint8Array(N * N), ronda = new Uint8Array(N * N);
  const zona = new Int32Array(N * N), previo = new Int32Array(N * N), visto = new Int32Array(N * N), cola = new Int32Array(N * N);
  let marca = 0, puentes = new Map(), sitios = {casa: [], tienda: [], entrar: [], reunion: [], paseo: []};
  let puestos = [], vigilancia = [], granjas = [];

  const altura = (x, z) => {
    const p = puentes.get(idx(Math.floor(x), Math.floor(z)));
    if (!p) return alturaEn(mapa, x, z);
    const l = Math.max(0, Math.min(p.largo, p.eje ? z - p.j : x - p.i));
    return (p.A + (p.B - p.A) * l / p.largo) * ESCALON + 0.08;
  };
  const paso = (a, b) => Math.abs(altura(a % N + 0.5, Math.floor(a / N) + 0.5) - altura(b % N + 0.5, Math.floor(b / N) + 0.5)) <= 0.75;
  /* vecinas a las que se puede pasar desde c dentro de `en`, sin recortar esquinas */
  function vecinas(c, en, fn) {
    const i = c % N, j = Math.floor(c / N);
    for (const [a, b] of VECINAS) {
      const x = i + a, z = j + b;
      if (x < 0 || z < 0 || x >= N || z >= N) continue;
      const d = idx(x, z);
      if (!en[d] || (a && b && (!en[idx(x, j)] || !en[idx(i, z)])) || !paso(c, d)) continue;
      fn(d);
    }
  }
  /* camino más corto entre dos casillas de `en` (lista de casillas) o null */
  function ruta(desde, hasta, en) {
    if (!en[desde] || !en[hasta]) return null;
    marca++; let a = 0, b = 0; cola[b++] = desde; visto[desde] = marca;
    while (a < b) {
      const c = cola[a++];
      if (c === hasta) { const out = [c]; let x = c; while (x !== desde) { x = previo[x]; out.push(x); } return out.reverse(); }
      vecinas(c, en, d => { if (visto[d] !== marca) { visto[d] = marca; previo[d] = c; cola[b++] = d; } });
    }
    return null;
  }

  function analizar() {
    const eds = Object.values(edificios()).filter(e => EDIFICIOS[e.t]);
    puentes = new Map();
    const muros = new Set(), puertas = new Set();
    for (let k = 0; k < N * N; k++) { libre[k] = mapa.t[k] !== AGUA && !mapa.d[k] ? 1 : 0; anda[k] = libre[k] && mapa.t[k] === CAMINO ? 1 : 0; ronda[k] = 0; }
    const huella = (e, fn) => { const [w, h] = medidas(e.t, e.g); for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) fn(idx(e.i + a, e.j + b)); };
    for (const e of eds) {
      const c = EDIFICIOS[e.t];
      if (c.cruza) {
        const p = postura(e.t, e.i, e.j, e.g), eje = e.g % 2 ? 0 : 1;
        huella(e, k => { puentes.set(k, {i: e.i, j: e.j, A: p.A, B: p.B, eje, largo: c.h}); libre[k] = anda[k] = 1; });
      } else if (c.suelo) huella(e, k => { if (libre[k]) anda[k] = 1; });
      else if (e.t === 'puerta') { const k = idx(e.i, e.j); puertas.add(k); libre[k] = anda[k] = 1; }
      else huella(e, k => { libre[k] = anda[k] = 0; if (c.muro) muros.add(k); });
    }
    /* la casilla de delante de cada edificio (si no, la de otro lado) y el punto de su fachada */
    const entrada = e => {
      const [w, h] = medidas(e.t, e.g), frente = [[0, 1], [-1, 0], [0, -1], [1, 0]][e.g % 4];
      const lados = [frente, ...[[0, 1], [1, 0], [0, -1], [-1, 0]].filter(l => l[0] !== frente[0] || l[1] !== frente[1])];
      for (const [a, b] of lados) {
        const largo = a ? h : w;
        for (let q = 0; q < largo; q++) {
          const s = Math.floor(largo / 2) + (q % 2 ? (q + 1) / 2 : -q / 2);
          const i = a ? (a > 0 ? e.i + w : e.i - 1) : e.i + s, j = b ? (b > 0 ? e.j + h : e.j - 1) : e.j + s;
          if (s >= 0 && s < largo && i >= 0 && j >= 0 && i < N && j < N && libre[idx(i, j)]) return {c: idx(i, j), x: i + 0.5 - a * 0.48, z: j + 0.5 - b * 0.48, mira: [a, b]};
        }
      }
      return null;
    };
    const s = {casa: [], tienda: [], entrar: [], reunion: [], paseo: []}, deGuardia = [], torres = [];
    granjas = [];
    const corro = (cx, cz, r) => {
      for (let j = Math.floor(cz - r); j <= cz + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++)
        if (i >= 0 && j >= 0 && i < N && j < N && libre[idx(i, j)]) s.reunion.push({c: idx(i, j), foco: [cx, cz]});
    };
    for (const e of eds) {
      const c = EDIFICIOS[e.t];
      if (c.muro || c.cruza || c.salto) continue;
      const [w, h] = medidas(e.t, e.g), cx = e.i + w / 2, cz = e.j + h / 2;
      if (e.t === 'plaza') { huella(e, k => { if (libre[k]) s.reunion.push({c: k, foco: [cx, cz]}); }); continue; }
      if (c.suelo) continue;
      if (e.t === 'pozo' || e.t === 'fuente' || e.t === 'estatua') corro(cx, cz, w / 2 + 1.4);
      const d = entrada(e);
      if (!d) continue;
      if (CASAS.includes(e.t)) for (let k = 0; k < Math.max(1, Math.round((c.hab ? c.hab[(e.nivel || 1) - 1] : 8) / 4)); k++) s.casa.push(d);
      else if (TIENDAS.includes(e.t)) { s.tienda.push(d); if (e.t === 'mercado') corro(cx, cz + h / 2 + 1, 2); }
      else if (e.t === 'taberna' || e.t === 'posada' || e.t === 'templo' || e.t === 'hospital') s.entrar.push(d);
      else if (e.t === 'torre' || e.t === 'torre_arq') torres.push(d);
      if (e.t === 'granja' || e.t === 'establo') granjas.push({t: e.t, c: d.c});
    }
    /* accesos: el paso más corto (10 casillas como mucho) desde los caminos hasta cada puerta */
    const lejos = new Int16Array(N * N).fill(-1), padre = new Int32Array(N * N);
    let a = 0, b = 0;
    for (let k = 0; k < N * N; k++) if (anda[k]) { lejos[k] = 0; cola[b++] = k; }
    while (a < b) {
      const c = cola[a++];
      if (lejos[c] >= 10) continue;
      vecinas(c, libre, d => { if (lejos[d] < 0) { lejos[d] = lejos[c] + 1; padre[d] = c; cola[b++] = d; } });
    }
    const unir = c => { let n = 0; while (lejos[c] > 0 && n++ < 12) { anda[c] = 1; c = padre[c]; } };
    for (const d of [...s.casa, ...s.tienda, ...s.entrar, ...torres]) unir(d.c);
    for (const r of s.reunion) if (lejos[r.c] >= 0 && lejos[r.c] <= 3) unir(r.c);

    /* guardias: dentro del recinto, junto a la muralla */
    const real = eds.find(e => e.t === 'casa_real'), centro = real ? [real.i + 3, real.j + 3] : [100, 100];
    const dentro = new Uint8Array(N * N);
    let cerrado = muros.size > 0;
    const inicio = real ? entrada(real) : null;
    if (inicio && cerrado) {
      a = 0; b = 0; cola[b++] = inicio.c; dentro[inicio.c] = 1;
      while (a < b) {
        const c = cola[a++], i = c % N, j = Math.floor(c / N);
        if (i === 0 || j === 0 || i === N - 1 || j === N - 1) { cerrado = false; break; }
        for (const d of [c + 1, c - 1, c + N, c - N]) if (!dentro[d] && !muros.has(d) && !puertas.has(d)) { dentro[d] = 1; cola[b++] = d; }
      }
    } else cerrado = false;
    const lejosDe = (i, j) => Math.hypot(i + 0.5 - centro[0], j + 0.5 - centro[1]);
    const interior = (c, muro) => cerrado ? dentro[c] === 1 : lejosDe(c % N, Math.floor(c / N)) < lejosDe(muro % N, Math.floor(muro / N));
    const junto = [];
    for (const m of [...muros, ...puertas]) for (const [x, z] of VECINAS) {
      const d = m + z * N + x;
      if (d >= 0 && d < N * N && libre[d] && !muros.has(d) && !puertas.has(d) && interior(d, m) && !ronda[d]) { ronda[d] = 1; junto.push(d); }
    }
    for (const k of puertas) ronda[k] = 1;
    for (const k of puertas) {
      const sitio = [1, -1, N, -N].map(d => k + d).find(d => libre[d] && !muros.has(d) && !puertas.has(d) && interior(d, k));
      if (sitio !== undefined) deGuardia.push({c: sitio, mira: Math.atan2(k % N - sitio % N, Math.floor(k / N) - Math.floor(sitio / N)), puerta: true});
    }
    for (const t of torres) deGuardia.push({c: t.c, mira: Math.atan2(t.mira[0], t.mira[1])});
    puestos = deGuardia; vigilancia = junto;

    /* zonas conectadas, para no elegir destinos a los que no se llega */
    zona.fill(0);
    let z = 0;
    for (let k = 0; k < N * N; k++) {
      if (!anda[k] || zona[k]) continue;
      z++; a = 0; b = 0; cola[b++] = k; zona[k] = z;
      while (a < b) vecinas(cola[a++], anda, d => { if (!zona[d]) { zona[d] = z; cola[b++] = d; } });
    }
    for (let k = 0; k < N * N; k++) if (anda[k]) s.paseo.push({c: k});
    for (const k in s) s[k] = s[k].filter(x => anda[x.c]);
    sitios = s;
  }

  /* ================= quién hay ================= */
  let gente = [], guardias = [], animales = [];
  const centroDe = c => [c % N + 0.5, Math.floor(c / N) + 0.5];
  const nueva = (c, mas) => {
    const [x, z] = centroDe(c);
    return Object.assign({c, x, z, giro: azar(0, 6.28), fase: azar(0, 6.28), ruta: [], estado: 'parado', t: azar(0, 3), ox: azar(-0.2, 0.2), oz: azar(-0.2, 0.2)}, mas);
  };
  const aldeano = c => {
    const nino = Math.random() < 0.2;
    return nueva(c, {escala: nino ? 0.68 : azar(0.95, 1.06), nino, falda: Math.random() < 0.4, vel: nino ? 1.05 : azar(0.6, 0.85),
      ropa: uno(ROPA), pantalon: uno(PANTALON), piel: uno(PIEL), pelo: uno(PELO)});
  };
  /* le pone a una figura el aspecto de su grupo (la ropa, del color del grupo) */
  function vestir(p, g) {
    const r = RAZAS[g.aspecto] || RAZAS.humano;
    if (p.grupo !== g.id || p.aspecto !== g.aspecto) p.piel = uno(r.piel);
    if (p.grupo !== g.id || p.color !== g.color) p.ropa = '#' + claro.set(g.color || uno(ROPA)).offsetHSL(azar(-0.02, 0.02), 0, azar(-0.08, 0.12)).getHexString();
    return Object.assign(p, {grupo: g.id, aspecto: g.aspecto, color: g.color, raza: r});
  }
  /* los guardias son tieflings mientras haya tieflings (así lo cuentan los apuntes) */
  const guardia = (c, mas, tiefling) => nueva(c, Object.assign({escala: 1.12, vel: 0.55, guardia: true, ropa: '#7d2b2b', pantalon: '#3a3f47', raza: tiefling ? RAZAS.tiefling : RAZAS.humano, piel: uno(tiefling ? PIEL_TIEFLING : PIEL), pelo: uno(PELO)}, mas));

  /* lleva a `p` por las casillas de `en`; `fin` = punto exacto al final */
  function mandar(p, hasta, en, fin) {
    const r = ruta(p.c, hasta, en);
    if (!r) return false;
    p.ruta = r.slice(1).map(c => { const [x, z] = centroDe(c); return {c, x: x + p.ox, z: z + p.oz}; });
    if (fin) p.ruta.push({c: hasta, x: fin[0], z: fin[1]});
    p.estado = 'andar';
    return true;
  }
  function decide(p) {
    const r = Math.random();
    const tipo = r < 0.3 ? 'casa' : r < 0.55 ? 'tienda' : r < 0.8 ? 'reunion' : r < 0.92 ? 'entrar' : 'paseo';
    const lista = [tipo, 'reunion', 'paseo'].map(t => sitios[t].filter(x => zona[x.c] === zona[p.c] && x.c !== p.c)).find(l => l.length);
    if (!lista) { p.estado = 'parado'; p.t = azar(2, 6); return; }
    const d = uno(lista);
    p.meta = d.foco ? {foco: d.foco} : d.x !== undefined ? {entra: tipo} : null;
    if (!mandar(p, d.c, anda, d.x !== undefined ? [d.x, d.z] : null)) { p.estado = 'parado'; p.t = azar(1, 4); }
  }
  function llega(p) {
    const m = p.meta; p.meta = null;
    if (m && m.entra) { p.estado = 'dentro'; p.t = m.entra === 'entrar' ? azar(12, 30) : m.entra === 'casa' ? azar(6, 25) : azar(3, 9); return; }
    if (m && m.foco) {
      p.estado = 'charla'; p.t = azar(7, 18);
      const otro = gente.find(q => q !== p && q.estado === 'charla' && Math.hypot(q.x - p.x, q.z - p.z) < 1.4);
      if (otro) { p.giro = Math.atan2(otro.x - p.x, otro.z - p.z); otro.giro = p.giro + Math.PI; }
      else p.giro = Math.atan2(m.foco[0] - p.x, m.foco[1] - p.z);
      return;
    }
    p.estado = 'parado'; p.t = azar(1, 5);
  }

  function repoblar() {
    analizar();
    /* aldeanos: uno por cada 5 habitantes, repartidos entre los grupos */
    const gs = grupos(), hay = gs.reduce((s, g) => s + (g.cantidad || 0), 0);
    const n = sitios.paseo.length && hay ? Math.min(MAX_GENTE, Math.max(1, Math.round(hay / 5), gs.filter(g => g.cantidad > 0).length)) : 0;
    const tiefling = gs.some(g => g.aspecto === 'tiefling' && g.cantidad > 0);
    gente = gente.slice(0, n).map(p => anda[p.c] ? Object.assign(p, {ruta: [], meta: null, estado: p.estado === 'dentro' ? 'dentro' : 'parado', t: azar(0, 2)}) : aldeano(uno(sitios.paseo).c));
    while (gente.length < n) {
      const p = aldeano(uno(sitios.paseo).c);
      p.t = azar(0, 1.5);
      gente.push(p);
    }
    reparto(gs, n).forEach((g, k) => vestir(gente[k], g));
    /* guardias: uno en cada puerta y torre, y rondas según lo que haya de muralla */
    const fijos = puestos.slice(0, MAX_GUARDIAS - 2).map(s => guardia(s.c, {puesto: s, giro: s.mira, ox: 0, oz: 0}, tiefling));
    const rondas = vigilancia.length ? Math.min(MAX_GUARDIAS - fijos.length, Math.max(2, Math.round(vigilancia.length / 40))) : 0;
    guardias = fijos;
    for (let k = 0; k < rondas; k++) guardias.push(guardia(uno(vigilancia), {ronda: true, ox: azar(-0.1, 0.1), oz: azar(-0.1, 0.1)}, tiefling));
    /* animales alrededor de granjas y establos */
    animales = [];
    for (const g of granjas) {
      for (const t of g.t === 'granja' ? ['gallina', 'gallina', 'gallina', 'gallina', 'cerdo', 'cerdo'] : ['caballo', 'gallina', 'gallina']) {
        if (animales.length >= MAX_ANIMALES) break;
        animales.push(nueva(g.c, {animal: t, casa: g.c, vel: t === 'gallina' ? 0.45 : t === 'cerdo' ? 0.3 : 0.5}));
      }
    }
  }

  /* un animal va a una casilla libre cercana a su granja, en pasos sueltos */
  function paseaAnimal(p) {
    for (let k = 0; k < 8; k++) {
      const i = p.casa % N + Math.round(azar(-4, 4)), j = Math.floor(p.casa / N) + Math.round(azar(-4, 4));
      if (i < 0 || j < 0 || i >= N || j >= N || !libre[idx(i, j)]) continue;
      if (mandar(p, idx(i, j), libre)) { if (p.ruta.length <= 8) return; p.ruta = []; }
    }
    p.estado = 'parado'; p.t = azar(1, 4);
  }

  function avanza(p, dt) {
    if (p.estado === 'andar') {
      let resto = p.vel * dt;
      while (resto > 0 && p.ruta.length) {
        const q = p.ruta[0], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d > 0.001) p.giro = Math.atan2(dx, dz);
        if (d <= resto) { p.x = q.x; p.z = q.z; p.c = q.c; p.ruta.shift(); resto -= d; }
        else {
          p.x += dx / d * resto; p.z += dz / d * resto; resto = 0;
          const c = idx(Math.floor(p.x), Math.floor(p.z));
          if (c === q.c) p.c = c;
        }
      }
      p.fase += dt * p.vel * (p.animal ? 16 : 11);
      if (!p.ruta.length) { if (p.animal || p.guardia) { p.estado = 'parado'; p.t = p.animal ? azar(1.5, 6) : azar(1, 4); } else llega(p); }
      return;
    }
    p.fase += dt * 4;
    p.t -= dt;
    if (p.t > 0) return;
    if (p.animal) return paseaAnimal(p);
    if (p.puesto) { p.giro = p.puesto.mira + azar(-0.9, 0.9); p.t = azar(3, 8); return; }
    if (p.ronda) { if (!mandar(p, uno(vigilancia), ronda)) p.t = 2; return; }
    decide(p);
  }

  /* ================= dibujo ================= */
  const M = new THREE.Matrix4(), B = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), color = new THREE.Color(), cuenta = {};
  /* pone una pieza relativa a la figura: posición, balanceo (x), apertura (z) y escala */
  function pon(nombre, tinte, x, y, z, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = mallas[nombre], k = cuenta[nombre] || 0;
    if (k >= MAX_PIEZAS) return;
    M.makeRotationX(rx);
    if (rz) M.premultiply(R.makeRotationZ(rz));
    M.scale(S.set(sx, sy, sz)); M.setPosition(x, y, z); M.premultiply(B);
    m.setMatrixAt(k, M);
    if (tinte) m.setColorAt(k, color.set(tinte));
    cuenta[nombre] = k + 1;
  }
  function base(p, y, escala) { const r = p.raza || {}, a = r.ancho || 1; B.compose(P.set(p.x, y, p.z), Q.setFromAxisAngle(Y, p.giro), S.set(escala * a, escala * (r.alto || 1), escala * a)); }

  function dibujaPersona(p, detalle) {
    const andando = p.estado === 'andar', y = altura(p.x, p.z), bote = andando ? Math.abs(Math.sin(p.fase)) * 0.025 : 0;
    base(p, y + bote, p.escala);
    pon('sombra', null, 0, 0.02 - bote, 0);
    const cabeza = p.nino ? 1.18 : 1, charla = p.estado === 'charla';
    if (!detalle) {                      // de lejos: cuerpo entero en una pieza y cabeza
      pon('torso', p.ropa, 0, 0, 0, 0, 0, 1, 1.95, 1);
      pon('cabeza', p.piel, 0, CUELLO, 0, 0, 0, cabeza);
      return;
    }
    const zancada = andando ? Math.sin(p.fase) * 0.65 : 0;
    pon('pierna', p.pantalon, -0.065, CADERA, 0, zancada);
    pon('pierna', p.pantalon, 0.065, CADERA, 0, -zancada);
    const respira = andando ? 1 : 1 + Math.sin(p.fase * 0.6) * 0.02;
    pon('torso', p.ropa, 0, CADERA, 0, 0, 0, 1, respira, 1);
    if (p.falda && !p.guardia) pon('falda', p.ropa, 0, CADERA, 0);
    const gesto = charla && Math.sin(p.fase * 0.45 + p.ox * 30) > 0.2 ? -0.9 + Math.sin(p.fase * 2) * 0.35 : 0;
    pon('brazo', p.ropa, -0.165, HOMBRO, 0, -zancada * 0.8, -0.12);
    pon('brazo', p.ropa, 0.165, HOMBRO, 0, p.guardia ? -0.35 : zancada * 0.8 + gesto, 0.12);
    const asiente = charla && !gesto ? Math.sin(p.fase * 1.3) * 0.12 : 0;
    pon('cabeza', p.piel, 0, CUELLO, 0, asiente, 0, cabeza);
    pon('pelo', p.pelo, 0, CUELLO, 0, asiente, 0, cabeza);
    const r = p.raza || {};
    if (r.cuernos) pon('cuernos', '#2b2024', 0, CUELLO, 0, 0, 0, cabeza);
    if (r.cola) pon('cola', p.piel, 0, CADERA + 0.04, -0.1, 0.75 + Math.sin(p.fase * 0.7) * 0.15);
    if (r.orejas) pon('orejas', p.piel, 0, CUELLO, 0, asiente, 0, cabeza);
    if (r.barba && !p.nino) pon('barba', p.pelo, 0, CUELLO, 0, asiente);
    if (p.guardia) pon('lanza', '#ffffff', 0.23, 0.02, 0.1);
  }
  function dibujaAnimal(p, detalle) {
    const andando = p.estado === 'andar', y = altura(p.x, p.z), t = p.animal;
    const bote = andando ? Math.abs(Math.sin(p.fase)) * (t === 'gallina' ? 0.035 : 0.015) : 0;
    base(p, y + bote, 1);
    pon('sombra', null, 0, 0.02 - bote, 0, 0, 0, t === 'caballo' ? 1.7 : t === 'cerdo' ? 1.2 : 0.6);
    const picotea = !andando && t === 'gallina' && Math.sin(p.fase * 1.7 + p.ox * 40) > 0.3 ? 0.55 : 0;
    pon(t, '#ffffff', 0, 0, 0, picotea);
    if (!detalle || t === 'gallina') return;
    const caballo = t === 'caballo', dx = caballo ? 0.09 : 0.08, dz = caballo ? 0.2 : 0.12, alto = caballo ? 0.39 : 0.13, grueso = caballo ? 0.065 : 0.055;
    const z = andando ? Math.sin(p.fase) * 0.5 : 0;
    for (const [a, b, s] of [[-1, 1, 1], [1, 1, -1], [-1, -1, -1], [1, -1, 1]]) pon('pata', caballo ? '#5e3d24' : '#d4807e', a * dx, alto, b * dz, z * s, 0, grueso, alto, grueso);
  }

  let activa = true, sucio = true, espera = 0;
  function dibuja(dist) {
    for (const k in cuenta) cuenta[k] = 0;
    const lejos = dist > 90, fuera = !activa || dist > 230;
    if (!fuera) {
      /* de lejos se dibujan menos y con menos piezas */
      const cuantos = lejos ? Math.ceil(gente.length * (movil ? 0.5 : 0.65)) : gente.length;
      for (let k = 0; k < cuantos; k++) if (gente[k].estado !== 'dentro') dibujaPersona(gente[k], !lejos);
      for (const p of guardias) dibujaPersona(p, !lejos);
      for (const p of animales) dibujaAnimal(p, !lejos);
    }
    for (const [nombre, m] of Object.entries(mallas)) {
      m.count = cuenta[nombre] || 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  return {
    /* han cambiado edificios o terreno: se rehacen las rutas en cuanto pare de cambiar */
    cambiado() { sucio = true; espera = 0.5; },
    activar(si) { activa = si; grupo.visible = si; },
    get activa() { return activa; },
    /* hay algo moviéndose que merezca volver a dibujar */
    visible: dist => activa && dist <= 230 && (sucio || gente.length + guardias.length + animales.length > 0),
    paso(dt, dist) {
      if (!activa) return;
      if (sucio) { espera -= dt; if (espera <= 0) { sucio = false; repoblar(); } }
      if (!sucio) { for (const p of gente) avanza(p, dt); for (const p of guardias) avanza(p, dt); for (const p of animales) avanza(p, dt); }
      dibuja(dist);
    },
    /* para probar: cuántos hay y si alguno está donde no debe */
    resumen() {
      const mal = [...gente.filter(p => p.estado !== 'dentro' && !anda[p.c]), ...guardias.filter(p => !(ronda[p.c] || anda[p.c] || libre[p.c])), ...animales.filter(p => !libre[p.c])].length;
      return {gente: gente.length, ninos: gente.filter(p => p.nino).length, guardias: guardias.length, animales: animales.length, mal,
        dentro: gente.filter(p => p.estado === 'dentro').length, andando: gente.filter(p => p.estado === 'andar').length, charlando: gente.filter(p => p.estado === 'charla').length};
    },
    posiciones: () => gente.map(p => [p.x, p.z, p.estado]),
    grupos: () => gente.reduce((o, p) => (o[p.grupo] = (o[p.grupo] || 0) + 1, o), {})
  };
}
