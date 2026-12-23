/* Edición del interior: cubiertas, habitaciones (ya amuebladas o vacías), muebles y personajes asignados.
   Todo con ratón o dedo sobre la cuadrícula de 1 m de la cubierta elegida. */
import * as THREE from 'three';
import {construirInterior, liberarInterior, contextoInt, salaCabe, sitioLibre, archivoMueble, MURO} from './interior.js';
import {HABITACIONES, salaDe, cabeMueble, huellaM, porMueble, casillasM, moverPared, recolocar, LIMITE_SALA} from './habitaciones.js';
import {MUEBLES} from './muebles.js';
import {CAT_MUEBLES, SUGERIDOS} from './catalogo.js';
import {MAX_SALAS} from './barco.js';
import {crearCatalogo} from './catalogo_ui.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function iniciarInterior(X) {
  const lienzo = X.lienzo, zona = document.getElementById('escena'), barra = document.getElementById('acciones-int');
  let activo = false, cub = null, sala = null, mueble = null, colocando = null, giroNuevo = 0, arr = null, inicio = null, punteros = 0, malla = null;
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
  const salas = () => X.est().salas;
  let catalogo = null;                       // se crea la primera vez que un editor abre una habitación
  let enVista = null;                        // habitación a cuyo catálogo ya se ha bajado el panel (móvil)
  let filtro = '', dibujado = null;         // buscador de habitaciones y zona dibujada con detalle (barcos gigantes)
  const nuevoId = () => (Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6)).replace(/[^a-z0-9]/g, 'x');
  const ctx = () => contextoInt(X.est());
  const cubActual = () => { const c = ctx(), ok = c.decks.some(d => d.c === cub); if (!ok) cub = c.decks[0].c; return cub; };

  /* ---------- geometría del puntero ---------- */
  function celdaBajo(ev) {
    const r = lienzo.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, X.camara);
    const b = X.barco(); b.updateMatrixWorld(true);
    const ray = rc.ray.clone().applyMatrix4(b.matrixWorld.clone().invert());
    const dk = ctx().decks.find(d => d.c === cubActual());
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const t = (dk.y - ray.origin.y) / ray.direction.y;
    if (t <= 0) return null;
    ray.at(t, tmp);
    return {x: tmp.x, z: tmp.z, i: Math.round(tmp.x), j: Math.round(tmp.z)};
  }
  const salaEn = (i, j) => Object.entries(salas()).find(([, s]) => s.c === cubActual() && i >= s.i && i < s.i + s.w && j >= s.j && j < s.j + s.h);
  function muebleEn(id, i, j) {
    const s = salas()[id]; let mejor = -1;
    (s.m || []).forEach((m, k) => { if (casillasM(m).some(([a, b]) => s.i + a === i && s.j + b === j)) { if (mejor < 0 || (porMueble[s.m[mejor].t] && /alfombra/.test(s.m[mejor].t))) mejor = k; } });
    return mejor;
  }

  /* ---------- cambios ---------- */
  const poner = (id, fn) => X.tocarInt(e => { fn(e.salas[id]); });
  function anadirSala(clave) {
    if (!X.editor()) return;
    if (Object.keys(salas()).length >= MAX_SALAS) return X.aviso('Ya hay demasiadas habitaciones.');
    const h = HABITACIONES[clave], c = cubActual(), sitio = sitioLibre(ctx(), c, h.w, h.h, X.foco());
    if (!sitio) return X.aviso('No queda sitio libre en esta cubierta para «' + h.nombre + '».');
    const id = nuevoId();
    X.tocarInt(e => { e.salas[id] = salaDe(clave, c, sitio.i, sitio.j); });
    X.confirmar(); sala = id; mueble = null; colocando = null; refrescar(); X.aviso('«' + h.nombre + '» añadida. Arrástrala para colocarla.');
  }
  function mover(di, dj) {
    const s = salas()[sala]; if (!s) return;
    const n = {...s, i: s.i + di, j: s.j + dj};
    if (!salaCabe(ctx(), n, sala)) return X.aviso('Ahí no cabe: se sale del casco o pisa otra habitación.');
    poner(sala, o => { o.i = n.i; o.j = n.j; }); X.confirmar(); refrescar();
  }
  function tamano(dw, dh) {
    const s = salas()[sala]; if (!s) return;
    const lado = dw ? 'x1' : 'z1', k = dw || dh;
    if (s.w + dw < 1 || s.h + dh < 1 || s.w + dw > LIMITE_SALA || s.h + dh > LIMITE_SALA) return;
    if (!puedeMedir(s, moverPared(s, lado, k).sala, sala, k)) return X.aviso('No hay sitio para agrandarla.');
    cambiarPared(sala, lado, k);
  }
  /* una habitación que ya no cabía (p. ej. al estrechar el barco) se puede encoger igualmente */
  const puedeMedir = (antes, n, id, k) => salaCabe(ctx(), n, id) || (k < 0 && !salaCabe(ctx(), antes, id));

  /* aplica el cambio de una pared; si algo queda fuera, pregunta antes */
  function cambiarPared(id, lado, k) {
    const s = salas()[id]; if (!s || !k) return refrescar();
    const r = moverPared(s, lado, k);
    const aplicar = n => {
      if (!salas()[id]) return;
      poner(id, o => { o.i = n.i; o.j = n.j; o.w = n.w; o.h = n.h; o.m = n.m; });
      X.confirmar(); mueble = null; refrescar();
    };
    if (!r.fuera.length) return aplicar(r.sala);
    const re = recolocar(r.sala, r.fuera), caben = r.fuera.length - re.sin.length;
    const nombres = l => [...l.reduce((c, m) => c.set(m.t, (c.get(m.t) || 0) + 1), new Map())].map(([t, n]) => porMueble[t].nombre.toLowerCase() + (n > 1 ? ' (×' + n + ')' : '')).join(', ');
    const opciones = [];
    if (caben) opciones.push(['Recolocar dentro' + (re.sin.length ? ' (' + re.sin.length + ' no ' + (re.sin.length === 1 ? 'cabe y se quita' : 'caben y se quitan') + ')' : ''), () => aplicar(re.sala), 'btn']);
    opciones.push([r.fuera.length === 1 ? 'Quitarlo' : 'Quitarlos', () => aplicar(r.sala), 'btn sec']);
    opciones.push(['Cancelar', () => refrescar(), 'btn sec']);
    preguntar('La habitación pasa a ' + r.sala.w + ' × ' + r.sala.h + ' m', (r.fuera.length === 1 ? 'Queda fuera: ' : 'Quedan fuera ' + r.fuera.length + ': ') + nombres(r.fuera) + '.' +
      (!caben ? ' No hay sitio dentro para recolocar nada.' : re.sin.length ? ' No cabe dentro: ' + nombres(re.sin) + '.' : ''), opciones);
  }
  let dialogo = null;
  function preguntar(titulo, texto, opciones) {
    cerrarDialogo();
    dialogo = document.createElement('div'); dialogo.className = 'ast-dialogo';
    dialogo.innerHTML = '<div role="alertdialog" aria-modal="true"><h4>' + esc(titulo) + '</h4><p>' + esc(texto) + '</p><p class="botones"></p></div>';
    for (const [rotulo, fn, clase] of opciones) {
      const b = document.createElement('button'); b.type = 'button'; b.className = clase; b.textContent = rotulo;
      b.onclick = () => { cerrarDialogo(); fn(); };
      dialogo.querySelector('.botones').append(b);
    }
    zona.append(dialogo);
  }
  function cerrarDialogo() { if (dialogo) { dialogo.remove(); dialogo = null; } }

  /* ---------- tiradores de las paredes ---------- */
  const LADOS = ['x0', 'x1', 'z0', 'z1'];
  const capa = document.createElement('div'); capa.className = 'ast-tiradores'; capa.hidden = true; zona.append(capa);
  const medida = document.createElement('div'); medida.className = 'ast-medida'; medida.hidden = true; zona.append(medida);
  const tiradores = Object.fromEntries(LADOS.map(l => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ast-tirador'; b.dataset.lado = l;
    b.setAttribute('aria-label', 'Arrastra para mover la pared de ' + {x0: 'popa', x1: 'proa', z0: 'babor', z1: 'estribor'}[l]);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12l6-6v4h8V6l6 6-6 6v-4H8v4z"/></svg>';
    b.addEventListener('pointerdown', ev => empezarPared(ev, l));
    b.addEventListener('contextmenu', ev => ev.preventDefault());
    capa.append(b); return [l, b];
  }));
  function empezarPared(ev, lado) {
    if (!X.editor() || !sala || arr || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const c = celdaBajo(ev); if (!c) return;
    ev.preventDefault();
    arr = {tipo: 'pared', id: sala, lado, x: c.x, z: c.z, k: 0, roja: false, fuera: 0, puntero: ev.pointerId};
    X.control.enabled = false;
    try { tiradores[lado].setPointerCapture(ev.pointerId); } catch (er) { /* sin captura */ }
    refrescar(true);
  }
  function arrastrarPared(ev) {
    const c = celdaBajo(ev), s = salas()[arr.id]; if (!c || !s) return;
    const d = arr.lado[0] === 'x' ? c.x - arr.x : c.z - arr.z, quiere = Math.round(d) * (arr.lado[1] === '0' ? -1 : 1);
    /* la pared avanza casilla a casilla hasta donde quepa */
    const largo = arr.lado[0] === 'x' ? s.w : s.h;
    let k = 0, roja = false;
    for (let q = Math.sign(quiere); q && Math.abs(q) <= Math.abs(quiere); q += Math.sign(quiere)) {
      if (largo + q < 1 || largo + q > LIMITE_SALA || !puedeMedir(s, moverPared(s, arr.lado, q).sala, arr.id, q)) { roja = true; break; }
      k = q;
    }
    if (k === arr.k && roja === arr.roja) return;
    arr.k = k; arr.roja = roja; arr.fuera = moverPared(s, arr.lado, k).fuera.length;
    refrescar(true);
  }
  /* el barco tal y como quedaría, sin tocar el guardado */
  function vistaPrevia() {
    const e = X.est();
    if (!arr || arr.tipo !== 'pared' || !e.salas[arr.id]) return e;
    const r = moverPared(e.salas[arr.id], arr.lado, arr.k);
    return {...e, salas: {...e.salas, [arr.id]: {...r.sala, m: r.sala.m.concat(r.fuera)}}};
  }
  /* cada cuadro: coloca los tiradores en el centro de cada pared y el rótulo con la medida */
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function cuadro() {
    const e = activo && sala && X.editor() && !colocando && !dialogo ? vistaPrevia() : null, s = e && e.salas[sala], b = X.barco();
    if (!s || !b || s.c !== cubActual()) { capa.hidden = true; medida.hidden = true; return; }
    const y = ctx().decks.find(d => d.c === s.c).y + MURO, w = lienzo.clientWidth, h = lienzo.clientHeight;
    const pantalla = (v, x, z) => { v.set(x, y, z).applyMatrix4(b.matrixWorld).project(X.camara); v.x = (v.x + 1) / 2 * w; v.y = (1 - v.y) / 2 * h; return v; };
    const x0 = s.i - 0.5, z0 = s.j - 0.5, x1 = x0 + s.w, z1 = z0 + s.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const paredes = {x0: [x0, cz, -1, 0], x1: [x1, cz, 1, 0], z0: [cx, z0, 0, -1], z1: [cx, z1, 0, 1]};
    const grande = matchMedia('(pointer: coarse)').matches, minimo = grande ? 56 : 42;
    for (const l of LADOS) {
      const [x, z, nx, nz] = paredes[l], [ox, oz] = paredes[{x0: 'x1', x1: 'x0', z0: 'z1', z1: 'z0'}[l]];
      const p = pantalla(vA, x, z), px = p.x, py = p.y, fuera = pantalla(vB, x + nx, z + nz);
      let dx = fuera.x - px, dy = fuera.y - py; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const otra = pantalla(vB, ox, oz), sep = Math.hypot(otra.x - px, otra.y - py);
      const sale = (grande ? 22 : 12) + Math.max(0, (minimo - sep) / 2);       // en habitaciones pequeñas se separan hacia fuera
      const t = tiradores[l];
      t.style.left = px + dx * sale + 'px'; t.style.top = py + dy * sale + 'px';
      t.firstElementChild.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
      const mia = arr && arr.tipo === 'pared' && arr.lado === l;
      t.classList.toggle('activo', !!mia); t.classList.toggle('roja', !!(mia && arr.roja));
    }
    capa.hidden = false;
    if (arr && arr.tipo === 'pared') {
      const p = pantalla(vA, cx, cz);
      medida.textContent = s.w + ' × ' + s.h + ' m' + (arr.roja ? ' · no cabe más' : '') + (arr.fuera ? ' · ⚠ ' + arr.fuera + (arr.fuera === 1 ? ' pieza quedaría fuera' : ' piezas quedarían fuera') : '');
      medida.classList.toggle('roja', arr.roja);
      medida.style.left = Math.max(90, Math.min(w - 90, p.x)) + 'px'; medida.style.top = Math.max(70, p.y - 46) + 'px';
      medida.hidden = false;
    } else medida.hidden = true;
  }

  /* ---------- barcos gigantes: detalle alrededor de donde se mira, y viajar hasta una habitación ---------- */
  function revisarFoco() {
    if (!activo || !dibujado || arr) return;
    const f = X.foco();
    if (Math.hypot(f.x - dibujado.x, f.z - dibujado.z) > dibujado.r / 3 || Math.abs(f.r - dibujado.r) > dibujado.r / 3) { dibujado = f; X.marcarSucioInt(); }
  }
  function elegirSala(id, viajar) {
    const s = salas()[id]; if (!s) return;
    if (s.c !== cubActual()) { cub = s.c; X.cambioCubierta(); }
    sala = id; mueble = null; colocando = null; refrescar();
    if (viajar && X.barco().userData.medidas.grande) X.irPunto(s.i - 0.5 + s.w / 2, s.j - 0.5 + s.h / 2, Math.max(22, Math.max(s.w, s.h) * 2.5));
  }
  const chipSala = ([id, x]) => '<button type="button" class="chip' + (id === sala ? ' on' : '') + '" data-isala="' + id + '">' + esc(x.n || 'Sin nombre') +
    (x.p.length ? ' <small>·' + x.p.length + '👤</small>' : '') + '</button>';
  /* con pocas habitaciones, todas las de la cubierta; con muchas, un buscador que mira en todo el barco */
  function listaSalas(c, cu) {
    const todas = Object.entries(X.est().salas), mias = todas.filter(([, s]) => s.c === cu);
    if (!filtro) return (mias.slice(0, 40).map(chipSala).join('') || '<span class="apagado">Ninguna todavía.</span>') +
      (mias.length > 40 ? '<span class="apagado">… y ' + (mias.length - 40) + ' más: búscalas por nombre.</span>' : '');
    const q = sinTildes(filtro), nombre = n => (c.decks.find(d => d.c === n) || {nombre: ''}).nombre;
    const hay = todas.filter(([, s]) => c.decks.some(d => d.c === s.c) && sinTildes(s.n || 'sin nombre').includes(q));
    return hay.slice(0, 40).map(([id, s]) => chipSala([id, s]).replace('</button>', ' <small>' + esc(nombre(s.c)) + '</small></button>')).join('') || '<span class="apagado">No hay ninguna con ese nombre.</span>';
  }

  function quitarSala() {
    const s = salas()[sala]; if (!s) return;
    if (!confirm('¿Quitar la habitación «' + (s.n || 'sin nombre') + '» con sus muebles? Los personajes no se borran. Se puede deshacer con ↶.')) return;
    const id = sala; sala = null; mueble = null;
    X.tocarInt(e => { delete e.salas[id]; }); X.confirmar(); refrescar();
  }
  function colocarMueble(c) {
    const s = salas()[sala]; if (!s) return X.aviso('Elige o crea primero una habitación.');
    const [wx, wz] = huellaM(colocando, giroNuevo), p = porMueble[colocando];
    const m = {t: colocando, i: Math.round(c.x - (s.i - 0.5) - wx / 2), j: Math.round(c.z - (s.j - 0.5) - wz / 2), g: giroNuevo};
    if (p.pared) { m.i = c.i - s.i; m.j = c.j - s.j; }
    if (!cabeMueble(s, m, -1)) return X.aviso(p.pared ? 'Las piezas de pared van en una casilla del borde de la habitación.' : 'Ahí no cabe: se sale de la habitación o pisa otro mueble.');
    poner(sala, o => { o.m = (o.m || []).concat([m]); }); X.confirmar(); mueble = salas()[sala].m.length - 1; if (catalogo) catalogo.usado(m.t); refrescar();
  }
  function rotar() {
    if (colocando) { giroNuevo = (giroNuevo + 1) % 4; refrescar(); return; }
    const s = salas()[sala], m = s && mueble != null && s.m[mueble]; if (!m) return;
    if (porMueble[m.t].pared) return X.aviso('Las piezas de pared miran siempre hacia dentro.');
    const g = (m.g + 1) % 4, [wx, wz] = huellaM(m.t, m.g), [nx, nz] = huellaM(m.t, g);
    const cand = [{i: Math.round(m.i + (wx - nx) / 2), j: Math.round(m.j + (wz - nz) / 2)}, {i: m.i, j: m.j}, {i: m.i + wx - nx, j: m.j}, {i: m.i, j: m.j + wz - nz}];
    for (const c of cand) {
      const n = {...m, g, i: c.i, j: c.j};
      if (cabeMueble(s, n, mueble)) { const k = mueble; poner(sala, o => { o.m[k] = n; }); X.confirmar(); refrescar(); return; }
    }
    X.aviso('No se puede girar aquí: no cabe.');
  }
  function quitarMueble() {
    const s = salas()[sala]; if (!s || mueble == null || !s.m[mueble]) return;
    const k = mueble; mueble = null; poner(sala, o => { o.m.splice(k, 1); }); X.confirmar(); refrescar();
  }
  function vaciarSala() {
    const s = salas()[sala]; if (!s || !(s.m || []).length) return;
    if (!confirm('¿Quitar todos los muebles de «' + (s.n || 'esta habitación') + '»? Se puede deshacer con ↶.')) return;
    mueble = null; poner(sala, o => { o.m = []; }); X.confirmar(); refrescar();
  }
  function hecho() { if (colocando) { colocando = null; refrescar(); } else if (mueble != null) { mueble = null; refrescar(); } else if (sala) { sala = null; refrescar(); } }

  /* ---------- puntero ---------- */
  zona.addEventListener('pointerdown', ev => {
    punteros++;
    if (!activo || !X.editor() || ev.camara || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    if (punteros > 1) { cancelar(); return; }
    if (ev.target.closest('.ast-barra, .ast-acciones, .ast-tiradores, .ast-dialogo, .c3')) return;
    const c = celdaBajo(ev); inicio = {x: ev.clientX, y: ev.clientY, c};
    if (!c || colocando) return;
    const hit = salaEn(c.i, c.j);
    if (!hit) { inicio.deseleccionar = true; return; }
    const [id, s] = hit, k = muebleEn(id, c.i, c.j);
    sala = id;
    if (k >= 0) { mueble = k; const m = s.m[k]; arr = {tipo: 'mueble', id, k, dx: c.i - (s.i + m.i), dz: c.j - (s.j + m.j), base: m}; }
    else { mueble = null; arr = {tipo: 'sala', id, dx: c.i - s.i, dz: c.j - s.j, base: s}; }
    X.control.enabled = false;
    try { lienzo.setPointerCapture(ev.pointerId); } catch (er) { /* sin captura */ }
    arr.movido = false; refrescar(true);
  }, true);
  window.addEventListener('pointermove', ev => {
    if (!activo || !arr) return;
    if (arr.tipo === 'pared') { if (ev.pointerId === arr.puntero) arrastrarPared(ev); return; }
    const c = celdaBajo(ev); if (!c) return;
    const s = salas()[arr.id]; if (!s) return;
    if (arr.tipo === 'mueble') {
      const m = s.m[arr.k], p = porMueble[m.t];
      const n = {...m, i: c.i - s.i - arr.dx, j: c.j - s.j - arr.dz};
      if ((n.i !== m.i || n.j !== m.j) && cabeMueble(s, n, arr.k)) { arr.movido = true; const k = arr.k; poner(arr.id, o => { o.m[k] = n; }); refrescar(true); }
    } else {
      const n = {...s, i: c.i - arr.dx, j: c.j - arr.dz};
      if ((n.i !== s.i || n.j !== s.j) && salaCabe(ctx(), n, arr.id)) { arr.movido = true; poner(arr.id, o => { o.i = n.i; o.j = n.j; }); refrescar(true); }
    }
  });
  function cancelar() { if (arr) { arr = null; X.control.enabled = true; refrescar(); } }
  function soltar(ev) {
    punteros = Math.max(0, punteros - 1);
    if (!activo) return;
    if (arr && arr.tipo === 'pared') {
      const a = arr; arr = null; X.control.enabled = true; inicio = null;
      if (ev.type === 'pointerup') cambiarPared(a.id, a.lado, a.k); else refrescar();
      return;
    }
    if (arr) { const m = arr.movido; arr = null; X.control.enabled = true; if (m) X.confirmar(); refrescar(); inicio = null; return; }
    if (inicio && ev.type === 'pointerup' && Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < 7) {
      if (colocando && inicio.c) colocarMueble(inicio.c);
      else if (inicio.deseleccionar && (sala || mueble != null)) { sala = null; mueble = null; refrescar(); }
    }
    inicio = null;
  }
  window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
  document.addEventListener('keydown', ev => {
    if (!activo || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (dialogo || (arr && arr.tipo === 'pared')) { if (ev.key === 'Escape') { cerrarDialogo(); cancelar(); refrescar(); } return; }
    if (ev.key === 'r' || ev.key === 'R') rotar();
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); if (mueble != null) quitarMueble(); }
    else if (ev.key === 'Escape') hecho();
  });

  /* ---------- panel ---------- */
  const raiz = () => document.getElementById('int-ui');
  function ui() {
    const el = raiz(); if (!el) return;
    if (document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-iname]') && el.contains(document.activeElement)) return;   // no se pisa lo que se escribe
    const ed = X.editor(), e = X.est(), c = ctx(), cu = cubActual();
    const sinCubierta = Object.values(e.salas).filter(s => !c.decks.some(d => d.c === s.c)).length;
    const s = e.salas[sala];
    if (sala && !s) sala = null;
    /* tres bloques: arriba (cubiertas y habitaciones), el catálogo (que no se repinta) y abajo (ajustes de la habitación) */
    if (!el.querySelector('.int-arriba')) el.innerHTML = '<div class="int-arriba"></div><div class="int-cat"></div><div class="int-abajo"></div>';
    const [arriba, hueco, abajo] = el.children;
    const previo = arriba.querySelector('.int-add'), abierto = previo && previo.dataset.sala === (sala || '') ? previo.open : !s;
    let h = c.decks.length <= 8 ? '<div class="int-cubs">' + c.decks.map(d => '<button type="button" class="chip' + (d.c === cu ? ' on' : '') + '" data-icub="' + d.c + '">' + esc(d.nombre) + '</button>').join('') + '</div>'
      : '<div class="int-cubs"><button type="button" class="chip" data-ipaso="-1" aria-label="Cubierta de arriba">▲</button><select data-icubsel aria-label="Cubierta">' + c.decks.map(d => '<option value="' + d.c + '"' + (d.c === cu ? ' selected' : '') + '>' + esc(d.nombre) + '</option>').join('') + '</select><button type="button" class="chip" data-ipaso="1" aria-label="Cubierta de abajo">▼</button></div>';
    if (sinCubierta) h += '<p class="ast-nota">Hay ' + sinCubierta + ' habitación(es) en cubiertas que este barco ya no tiene; no se pierden: vuelve a subir las cubiertas para verlas.</p>';
    h += '<h4>Habitaciones de esta cubierta</h4>';
    if (filtro || Object.keys(e.salas).length > 12) h += '<input type="search" data-ibusca placeholder="Buscar habitación en todo el barco…" value="' + esc(filtro) + '">';
    h += '<div class="int-lista">' + listaSalas(c, cu) + '</div>';
    if (ed) {
      h += '<details class="int-add" data-sala="' + (sala || '') + '"' + (abierto ? ' open' : '') + '><summary>＋ Añadir habitación</summary><div class="int-presets">' +
        Object.entries(HABITACIONES).map(([k, x]) => '<button type="button" class="chip" data-ihab="' + k + '" title="' + x.w + '×' + x.h + ' casillas' + (x.m.length ? ', con muebles' : '') + '">' + esc(x.nombre) + '</button>').join('') + '</div></details>';
    }
    if (s && ed) h += '<h4 class="int-titulo">Muebles para «' + esc(s.n || 'Sin nombre') + '»</h4>';
    arriba.innerHTML = h;

    if (s && ed) {
      if (!catalogo) {
        catalogo = crearCatalogo({clave: 'muebles', atributo: 'data-imue', items: MUEBLES, categorias: CAT_MUEBLES, archivo: archivoMueble, marcado: () => colocando});
        hueco.append(catalogo.el);
      }
      catalogo.contexto(sala + ':' + s.t, SUGERIDOS[s.t]); catalogo.marcar();
    }
    hueco.hidden = !(s && ed);

    let b = '';
    if (s && ed) {
      b = '<div class="int-sala"><h4>' + esc(s.n || 'Sin nombre') + ' <small>' + s.w + '×' + s.h + '</small></h4>' +
        '<label class="fila"><span>Nombre</span><input type="text" data-iname maxlength="40" value="' + esc(s.n) + '"></label>' +
        '<div class="int-mando"><span>Ancho</span><button type="button" data-itam="-1,0">−</button><b>' + s.w + '</b><button type="button" data-itam="1,0">+</button>' +
        '<span>Largo</span><button type="button" data-itam="0,-1">−</button><b>' + s.h + '</b><button type="button" data-itam="0,1">+</button></div>' +
        '<div class="int-mando"><span>Mover</span><button type="button" data-imov="-1,0" title="Hacia popa">◀</button><button type="button" data-imov="1,0" title="Hacia proa">▶</button>' +
        '<button type="button" data-imov="0,-1" title="A babor">▲</button><button type="button" data-imov="0,1" title="A estribor">▼</button></div>' +
        '<div class="colores"><label><input type="color" data-icol="cp" value="' + s.cp + '"><span>Paredes</span></label><label><input type="color" data-icol="cs" value="' + s.cs + '"><span>Suelo</span></label>' +
        '<label><input type="color" data-icol="cd" value="' + s.cd + '"><span>Detalles</span></label></div>' +
        '<p><button type="button" class="btn sec" data-ivaciar>Quitar los muebles</button> <button type="button" class="btn sec" data-iquitar>🗑 Quitar la habitación</button></p>' +
        '<h4>Personajes</h4><div class="int-gente">' + gente(s) + '</div></div>';
    } else if (s) b = '<div class="int-sala"><h4>' + esc(s.n || 'Sin nombre') + '</h4><div class="int-gente">' + gente(s) + '</div></div>';
    else b = '<p class="ast-nota">' + (ed ? 'Toca una habitación para amueblarla, o añade una. Arrástrala para moverla, tira de sus flechas para cambiar su tamaño y arrastra un mueble para cambiarlo de sitio.' : 'Toca una habitación para ver quién está dentro.') + '</p>';
    abajo.innerHTML = b; el.classList.toggle('lectura', !ed);
    if (activo && s && ed && enVista !== sala && matchMedia('(max-width:899px)').matches) {    // en el móvil, al elegir habitación se baja hasta sus muebles
      const panel = document.getElementById('panel');
      panel.scrollTop += arriba.querySelector('.int-titulo').getBoundingClientRect().top - panel.getBoundingClientRect().top - 6;
    }
    enVista = activo ? sala : null;
    barra.hidden = !(activo && ed);
    const m = s && mueble != null && s.m[mueble];
    barra.querySelector('.ast-acc-txt').textContent = colocando ? 'Colocar: ' + porMueble[colocando].nombre + ' — toca la habitación' : m ? porMueble[m.t].nombre : s ? 'Arrastra un mueble o elige uno del catálogo' : 'Elige una habitación';
    barra.querySelector('[data-b=girar]').disabled = !colocando && !m;
    barra.querySelector('[data-b=quitar]').disabled = !m || !!colocando;
  }
  const gente = s => {
    const P = X.personas();
    if (!P.size) return '<span class="apagado">' + (X.personasListas() ? 'La tripulación no tiene personajes.' : 'Cargando personajes…') + '</span>';
    return [...P].map(([id, p]) => '<label class="asignar"><input type="checkbox" data-ipj="' + esc(id) + '"' + (s.p.includes(id) ? ' checked' : '') + (X.editor() ? '' : ' disabled') + '>' +
      (p.retrato ? '<img class="avatar sm" src="' + esc(p.retrato) + '" alt="">' : '<span class="avatar sm">🧑</span>') + '<span>' + esc(p.nombre) + '</span></label>').join('');
  };
  const pan = () => document.getElementById('panel');
  pan().addEventListener('click', ev => {
    const t = ev.target;
    const b = (a) => t.closest('[' + a + ']');
    let x;
    if ((x = b('data-icub'))) { cub = +x.dataset.icub; sala = null; mueble = null; colocando = null; X.cambioCubierta(); refrescar(); return; }
    if ((x = b('data-isala'))) { elegirSala(x.dataset.isala, true); return; }
    if (!X.editor()) return;
    if ((x = b('data-ihab'))) return anadirSala(x.dataset.ihab);
    if ((x = b('data-itam'))) { const [a, c] = x.dataset.itam.split(',').map(Number); return tamano(a, c); }
    if ((x = b('data-imov'))) { const [a, c] = x.dataset.imov.split(',').map(Number); return mover(a, c); }
    if ((x = b('data-imue'))) { colocando = colocando === x.dataset.imue ? null : x.dataset.imue; giroNuevo = 0; mueble = null; refrescar(); if (colocando) X.aviso('Toca la habitación para colocar: ' + porMueble[colocando].nombre); return; }
    if (b('data-ipaso')) { const l = ctx().decks, i = l.findIndex(d => d.c === cubActual()) + +b('data-ipaso').dataset.ipaso; if (l[i]) irCubierta(l[i].c); return; }
    if (b('data-ivaciar')) return vaciarSala();
    if (b('data-iquitar')) return quitarSala();
  });
  function irCubierta(c) { cub = c; sala = null; mueble = null; colocando = null; X.cambioCubierta(); ui(); }
  pan().addEventListener('input', ev => {
    const t = ev.target;
    if (t.matches('[data-ibusca]')) { filtro = t.value; raiz().querySelector('.int-lista').innerHTML = listaSalas(ctx(), cubActual()); return; }
    if (!X.editor() || !sala) return;
    if (t.matches('[data-iname]')) X.tocarInt(e => { e.salas[sala].n = t.value.slice(0, 40); });
    else if (t.matches('[data-icol]')) X.tocarInt(e => { e.salas[sala][t.dataset.icol] = t.value; });
  });
  pan().addEventListener('change', ev => {
    const t = ev.target;
    if (t.matches('[data-icubsel]')) irCubierta(+t.value);
    else if (t.matches('[data-iname],[data-icol]')) { X.confirmar(); ui(); }
    else if (t.matches('[data-ipj]') && X.editor() && sala) {
      const id = t.dataset.ipj, on = t.checked;
      X.tocarInt(e => { const p = e.salas[sala].p, k = p.indexOf(id); if (on && k < 0) p.push(id); else if (!on && k >= 0) p.splice(k, 1); });
      X.confirmar(); ui();
    }
  });
  barra.addEventListener('click', ev => {
    const b = ev.target.closest('[data-b]'); if (!b) return;
    if (b.dataset.b === 'girar') rotar(); else if (b.dataset.b === 'quitar') quitarMueble(); else hecho();
  });

  function refrescar(rapido) { X.marcarSucioInt(); if (!rapido) ui(); }

  /* dónde está lo elegido (coordenadas del barco), para encuadrarlo */
  function punto() {
    const s = sala && salas()[sala];
    if (!s) return null;
    const dk = ctx().decks.find(k => k.c === s.c), m = mueble != null && s.m[mueble];
    const y = (dk ? dk.y : X.barco().userData.medidas.deckY) + 0.6;
    return m ? {x: s.i + m.i, y, z: s.j + m.j, r: 2.5} : {x: s.i - 0.5 + s.w / 2, y, z: s.j - 0.5 + s.h / 2, r: Math.max(3, s.w, s.h) * 0.6};
  }
  return {
    punto,
    activo: () => activo,
    activar(v) { activo = !!v; if (!activo) { colocando = null; arr = null; X.control.enabled = true; barra.hidden = true; cerrarDialogo(); cuadro(); } else { cubActual(); } ui(); },
    cuadro, revisarFoco, elegirSala, seleccionada: () => sala,
    cubierta: () => cubActual(),
    ui,
    /* grupo del interior de la cubierta elegida (lo añade main al barco) */
    construir() {
      dibujado = X.barco().userData.medidas.grande ? X.foco() : null;
      return construirInterior(vistaPrevia(), {foco: dibujado, c: cubActual(), sala, mueble: arr && arr.tipo === 'pared' ? null : mueble, pared: arr && arr.tipo === 'pared' ? {sala: arr.id, lado: arr.lado, roja: arr.roja} : null, personas: X.personas(), alCargar: X.marcarSucioInt});
    },
    liberar: liberarInterior,
    alReconstruir() { if (sala && !salas()[sala]) { sala = null; mueble = null; } }
  };
}
