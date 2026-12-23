/* Edición de la cubierta superior: colocar, arrastrar, girar y quitar elementos sobre una cuadrícula, con ratón o dedo. */
import * as THREE from 'three';
import {contexto, casillasValidas, cabe, centro, huella, construirFantasma, porTipo, ZONAS} from './cubierta.js';

export function iniciarEdicion(X) {
  const lienzo = X.lienzo, caja = document.getElementById('escena');
  let activo = false, colocando = null, giroNuevo = 0, sel = null, arr = null, fantasma = null, capa = null, inicio = null;
  const opciones = {ocultar: null};
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
  const nuevoId = () => (Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6)).replace(/[^a-z0-9]/g, 'x');
  const els = () => X.est().elementos;
  let punteros = 0;

  /* ---------- geometría del puntero ---------- */
  function rayo(ev) {
    const r = lienzo.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, X.camara);
    const b = X.barco(); b.updateMatrixWorld(true);
    return rc.ray.clone().applyMatrix4(b.matrixWorld.clone().invert());
  }
  /* punto de la cubierta (de la zona más cercana a la cámara) bajo el puntero */
  function bajoPuntero(ray) {
    const ctx = contexto(X.est()), hw = ctx.d.B / 2 + 0.5;
    let mejor = null, cerca = null;       // mejor: la zona de más cerca cuyo rango contiene el punto; cerca: con 0,6 m de margen (por si se apunta al borde)
    for (const zid of ['a', 'p', 'c']) {
      const z = ctx.Z[zid];
      if (Math.abs(ray.direction.y) < 1e-6) continue;
      const t = (z.y - ray.origin.y) / ray.direction.y;
      if (t <= 0) continue;
      ray.at(t, tmp);
      if (Math.abs(tmp.z) > hw) continue;
      const r = {zona: zid, x: tmp.x, z: tmp.z, t, ctx};
      if (tmp.x >= z.min && tmp.x <= z.max && (!mejor || t < mejor.t)) mejor = r;
      if (tmp.x >= z.min - 0.6 && tmp.x <= z.max + 0.6 && (!cerca || t < cerca.t)) cerca = r;
    }
    if (!mejor) mejor = cerca;
    return mejor;
  }
  const celdaPara = (p, tipo, g, dx = 0, dz = 0) => {
    const [wx, wz] = huella(tipo, g), z = p.ctx.Z[p.zona];
    return {i: Math.round(p.x - dx - z.ancla - wx / 2), j: Math.round(p.z - dz - wz / 2)};
  };
  function elementoBajo(ray) {
    let mejor = null;
    for (const inf of X.barco().userData.elementos || []) {
      if (!ray.intersectBox(inf.caja, tmp)) continue;
      const t = tmp.distanceTo(ray.origin);
      if (!mejor || t < mejor.t) mejor = {id: inf.id, t};
    }
    return mejor;
  }

  /* ---------- capa visual: cuadrícula, selección y elementos fuera de la cubierta ---------- */
  function dibujarCapa() {
    quitarCapa();
    const b = X.barco(); if (!b) return;
    capa = new THREE.Group();
    if (activo) {
      const ctx = contexto(X.est()), v = [];
      for (const zid of ['a', 'p', 'c']) {
        const z = ctx.Z[zid], y = z.y + 0.04;
        for (const [i, j] of casillasValidas(ctx, zid, centroRejilla())) {
          const x0 = z.ancla + i, x1 = x0 + 1;
          v.push(x0, y, j, x1, y, j, x1, y, j, x1, y, j + 1, x1, y, j + 1, x0, y, j + 1, x0, y, j + 1, x0, y, j);
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const rej = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.45}));
      rej.userData.rejilla = true; capa.add(rej);
    }
    for (const inf of b.userData.elementos || []) {
      if (inf.id === sel && activo) capa.add(new THREE.Box3Helper(inf.caja.clone().expandByScalar(0.04), '#ffd34d'));
      else if (!inf.valido) capa.add(new THREE.Box3Helper(inf.caja.clone().expandByScalar(0.04), '#ff4d4d'));
    }
    b.add(capa);
    if (fantasma) b.add(fantasma.grupo);
  }
  function quitarCapa() {
    if (capa) { capa.parent && capa.parent.remove(capa); capa.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); capa = null; }
  }

  /* en los barcos gigantes la cuadrícula solo se dibuja alrededor de donde se mira, y se rehace al desplazarse */
  let rejilla = null;
  function centroRejilla() {
    if (!X.barco().userData.medidas.grande) return rejilla = null;
    return rejilla = {x: X.control.target.x, z: X.control.target.z, r: 30};
  }
  function cuadro() {
    if (!activo || !rejilla || arr) return;
    if (Math.hypot(X.control.target.x - rejilla.x, X.control.target.z - rejilla.z) > 10) dibujarCapa();
  }

  /* ---------- fantasma (lo que se va a colocar o se está arrastrando) ---------- */
  function crearFantasma(tipo, g) {
    quitarFantasma();
    const malla = new THREE.Mesh(construirFantasma(X.est(), tipo, g), new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.78}));
    const [wx, wz] = huella(tipo, g), h = porTipo[tipo].alto;
    const marco = new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(-wx / 2, 0, -wz / 2), new THREE.Vector3(wx / 2, h, wz / 2)), '#7dff8a');
    const grupo = new THREE.Group(); grupo.add(malla, marco); grupo.visible = false;
    fantasma = {grupo, malla, marco, tipo, g};
    const b = X.barco(); if (b) b.add(grupo);
  }
  function quitarFantasma() {
    if (!fantasma) return;
    fantasma.grupo.parent && fantasma.grupo.parent.remove(fantasma.grupo);
    fantasma.grupo.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    fantasma = null;
  }
  function ponerFantasma(zona, i, j, valido, ctx) {
    if (!fantasma) return;
    const c = centro(ctx, {t: fantasma.tipo, z: zona, i, j, g: fantasma.g});
    fantasma.grupo.position.copy(c); fantasma.grupo.visible = true;
    const col = valido ? '#ffffff' : '#ff7a7a';
    fantasma.malla.material.color.set(col); fantasma.marco.material.color.set(valido ? '#7dff8a' : '#ff4d4d');
  }

  /* ---------- acciones ---------- */
  function activar(v) {
    activo = !!v && X.editor();
    if (!activo) { colocando = null; sel = null; arr = null; opciones.ocultar = null; quitarFantasma(); }
    else if (X.vista() !== 'planta' && X.vista() !== 'cubierta') X.irA('planta');
    X.marcarSucio(); ui();
  }
  function elegirTipo(tipo) {
    if (!X.editor()) return;
    if (!activo) activar(true);
    colocando = tipo; sel = null; giroNuevo = 0; crearFantasma(tipo, 0); X.marcarSucio(); ui();
    X.aviso('Toca la cubierta para colocar: ' + porTipo[tipo].nombre);
  }
  function colocar(ray) {
    const p = bajoPuntero(ray);
    if (!p) return X.aviso('Toca sobre la cubierta.');
    const {i, j} = celdaPara(p, colocando, giroNuevo), el = {t: colocando, z: p.zona, i, j, g: giroNuevo};
    if (!cabe(p.ctx, el)) return X.aviso('Ahí no cabe: se sale de la cubierta o pisa otra cosa.');
    const id = nuevoId();
    X.tocar(e => { e.elementos[id] = el; });
    X.confirmar();
    X.usado(el.t); colocando = null; sel = id; quitarFantasma(); X.marcarSucio(); ui();
  }
  function rotar() {
    if (!activo) return;
    if (colocando) { giroNuevo = (giroNuevo + 1) % 4; crearFantasma(colocando, giroNuevo); ui(); return; }
    const el = sel && els()[sel]; if (!el) return;
    const ctx = contexto(X.est()), g = (el.g + 1) % 4, [wx, wz] = huella(el.t, el.g), [nx, nz] = huella(el.t, g);
    const cand = [{i: Math.round(el.i + (wx - nx) / 2), j: Math.round(el.j + (wz - nz) / 2)}, {i: el.i, j: el.j}, {i: el.i + wx - nx, j: el.j}, {i: el.i, j: el.j + wz - nz}];
    for (const c of cand) {
      const n = {...el, g, i: c.i, j: c.j};
      if (cabe(ctx, n, sel)) { X.tocar(e => { e.elementos[sel] = n; }); X.confirmar(); X.marcarSucio(); return; }
    }
    X.aviso('No se puede girar aquí: no cabe.');
  }
  function borrar() {
    if (!activo || !sel || !els()[sel]) return;
    const id = sel; sel = null;
    X.tocar(e => { delete e.elementos[id]; }); X.confirmar(); X.marcarSucio(); ui();
  }
  function vaciar() {
    if (!X.editor() || !Object.keys(els()).length) return;
    if (!confirm('¿Quitar TODOS los elementos de la cubierta? Se puede deshacer con ↶.')) return;
    sel = null; X.tocar(e => { e.elementos = {}; }); X.confirmar(); X.marcarSucio(); ui();
  }
  function hecho() { if (colocando) { colocando = null; quitarFantasma(); ui(); X.marcarSucio(); } else activar(false); }

  /* ---------- puntero (ratón y dedo) ---------- */
  caja.addEventListener('pointerdown', ev => {
    punteros++;
    if (!activo || !X.editor() || ev.camara || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    if (punteros > 1) { cancelarArrastre(); return; }       // dos dedos: es la cámara
    if (ev.target.closest('.ast-barra, .ast-acciones, .c3')) return;
    const ray = rayo(ev);
    inicio = {x: ev.clientX, y: ev.clientY};
    if (colocando) return;
    const hit = elementoBajo(ray);
    if (!hit) { inicio.deseleccionar = true; return; }
    sel = hit.id;
    const el = els()[sel], ctx = contexto(X.est()), c = centro(ctx, el), p = bajoPuntero(ray);
    arr = {id: sel, el, dx: p ? p.x - c.x : 0, dz: p ? p.z - c.z : 0, destino: null};
    X.control.enabled = false;
    try { lienzo.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
    opciones.ocultar = sel; crearFantasma(el.t, el.g); X.marcarSucio(); ui();
    ponerFantasma(el.z, el.i, el.j, true, ctx);
  }, true);
  window.addEventListener('pointermove', ev => {
    if (!activo) return;
    if (arr) {
      const ray = rayo(ev), p = bajoPuntero(ray), ctx = contexto(X.est());
      if (!p) return;
      const {i, j} = celdaPara(p, arr.el.t, arr.el.g, arr.dx, arr.dz), n = {...arr.el, z: p.zona, i, j};
      const ok = cabe(ctx, n, arr.id);
      arr.destino = ok ? n : arr.destino;
      ponerFantasma(p.zona, i, j, ok, ctx);
    } else if (colocando && ev.pointerType === 'mouse' && fantasma) {
      const p = bajoPuntero(rayo(ev)); if (!p) { fantasma.grupo.visible = false; return; }
      const {i, j} = celdaPara(p, colocando, giroNuevo);
      ponerFantasma(p.zona, i, j, cabe(p.ctx, {t: colocando, z: p.zona, i, j, g: giroNuevo}), p.ctx);
    }
  });
  function cancelarArrastre() {
    if (!arr) return;
    arr = null; opciones.ocultar = null; quitarFantasma(); X.control.enabled = true; X.marcarSucio(); ui();
  }
  function soltar(ev) {
    punteros = Math.max(0, punteros - 1);
    if (!activo) return;
    if (arr) {
      const a = arr, d = a.destino;
      arr = null; opciones.ocultar = null; quitarFantasma(); X.control.enabled = true;
      if (d && (d.i !== a.el.i || d.j !== a.el.j || d.z !== a.el.z)) { X.tocar(e => { e.elementos[a.id] = d; }); X.confirmar(); }
      else if (ev.type === 'pointerup' && !d) X.aviso('Ahí no cabe.');
      X.marcarSucio(); ui(); return;
    }
    if (inicio && ev.type === 'pointerup' && Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < 7) {
      if (colocando) colocar(rayo(ev));
      else if (inicio.deseleccionar && sel) { sel = null; X.marcarSucio(); ui(); }
    }
    inicio = null;
  }
  window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
  document.addEventListener('keydown', ev => {
    if (!activo || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (ev.key === 'r' || ev.key === 'R') rotar();
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); borrar(); }
    else if (ev.key === 'Escape') hecho();
  });

  /* ---------- barra de acciones ---------- */
  const barra = document.getElementById('acciones');
  function ui() {
    barra.hidden = !activo;
    document.body.classList.toggle('en-cubierta', activo);
    const el = sel && els()[sel];
    barra.querySelector('.ast-acc-txt').textContent = colocando ? 'Colocar: ' + porTipo[colocando].nombre + ' — toca la cubierta'
      : el ? porTipo[el.t].nombre + ' (' + ZONAS[el.z].toLowerCase() + ')' : 'Toca un elemento para moverlo, o elige uno del catálogo';
    barra.querySelector('[data-b=girar]').disabled = !colocando && !el;
    barra.querySelector('[data-b=quitar]').disabled = !el || !!colocando;
    document.querySelectorAll('[data-el]').forEach(b => b.classList.toggle('on', b.dataset.el === colocando));
    document.querySelectorAll('[data-a="editar-cub"]').forEach(b => { b.classList.toggle('on', activo); b.textContent = activo ? '✔ Terminar de editar' : '✏ Editar cubierta'; });
    document.querySelectorAll('.cub-n').forEach(n => { const k = Object.keys(els()).length; n.textContent = k + (k === 1 ? ' elemento' : ' elementos'); });
  }
  barra.addEventListener('click', ev => {
    const b = ev.target.closest('[data-b]'); if (!b) return;
    if (b.dataset.b === 'girar') rotar(); else if (b.dataset.b === 'quitar') borrar(); else hecho();
  });

  /* dónde está lo elegido (coordenadas del barco), para encuadrarlo */
  function punto() {
    const el = sel && els()[sel];
    if (!el) return null;
    const ctx = contexto(X.est()), c = centro(ctx, el), [wx, wz] = huella(el.t, el.g);
    return {x: c.x, y: ctx.Z[el.z].y + 0.5, z: c.z, r: Math.max(2, wx, wz)};
  }
  return {
    punto,
    opciones, activar, elegirTipo, vaciar, ui, rotar, borrar, cuadro,
    activo: () => activo,
    colocando: () => colocando,
    alReconstruir() {
      // el elemento seleccionado puede haber desaparecido (cambio remoto)
      if (sel && !els()[sel]) sel = null;
      dibujarCapa(); ui();
    }
  };
}
