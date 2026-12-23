/* Edición del interior: cubiertas, habitaciones (ya amuebladas o vacías), muebles y personajes asignados.
   Todo con ratón o dedo sobre la cuadrícula de 1 m de la cubierta elegida. */
import * as THREE from 'three';
import {construirInterior, liberarInterior, contextoInt, salaCabe, sitioLibre, archivoMueble} from './interior.js';
import {HABITACIONES, salaDe, cabeMueble, huellaM, porMueble, casillasM} from './habitaciones.js';
import {MUEBLES} from './muebles.js';
import {CAT_MUEBLES, SUGERIDOS} from './catalogo.js';
import {crearCatalogo} from './catalogo_ui.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MAX_SALAS = 60;

export function iniciarInterior(X) {
  const lienzo = X.lienzo, zona = document.getElementById('escena'), barra = document.getElementById('acciones-int');
  let activo = false, cub = null, sala = null, mueble = null, colocando = null, giroNuevo = 0, arr = null, inicio = null, punteros = 0, malla = null;
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
  const salas = () => X.est().salas;
  let catalogo = null;                       // se crea la primera vez que un editor abre una habitación
  let enVista = null;                        // habitación a cuyo catálogo ya se ha bajado el panel (móvil)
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
    const h = HABITACIONES[clave], c = cubActual(), sitio = sitioLibre(ctx(), c, h.w, h.h);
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
    const w = s.w + dw, h = s.h + dh;
    if (w < 1 || h < 1 || w > 12 || h > 12) return;
    const n = {...s, w, h};
    if (!salaCabe(ctx(), n, sala)) return X.aviso('No hay sitio para agrandarla.');
    const fuera = (s.m || []).filter(m => casillasM(m).some(([a, b]) => a >= w || b >= h)).length;
    if (fuera && !confirm('Al hacerla más pequeña, ' + fuera + (fuera === 1 ? ' mueble quedaría fuera y se quitaría' : ' muebles quedarían fuera y se quitarían') + '. ¿Seguir? (Se puede deshacer con ↶.)')) return;
    poner(sala, o => { o.w = w; o.h = h; o.m = (o.m || []).filter(m => !casillasM(m).some(([a, b]) => a >= w || b >= h)); });
    X.confirmar(); mueble = null; refrescar();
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
    if (!activo || !X.editor() || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    if (punteros > 1) { cancelar(); return; }
    if (ev.target.closest('.ast-barra, .ast-acciones')) return;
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
  function cancelar() { if (arr) { arr = null; X.control.enabled = true; } }
  function soltar(ev) {
    punteros = Math.max(0, punteros - 1);
    if (!activo) return;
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
    if (ev.key === 'r' || ev.key === 'R') rotar();
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); if (mueble != null) quitarMueble(); }
    else if (ev.key === 'Escape') hecho();
  });

  /* ---------- panel ---------- */
  const raiz = () => document.getElementById('int-ui');
  function ui() {
    const el = raiz(); if (!el) return;
    if (document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-iname]') && el.contains(document.activeElement)) return;   // no se pisa lo que se escribe
    const ed = X.editor(), e = X.est(), c = ctx(), cu = cubActual(), mias = Object.entries(e.salas).filter(([, s]) => s.c === cu);
    const sinCubierta = Object.values(e.salas).filter(s => !c.decks.some(d => d.c === s.c)).length;
    const s = e.salas[sala];
    if (sala && !s) sala = null;
    /* tres bloques: arriba (cubiertas y habitaciones), el catálogo (que no se repinta) y abajo (ajustes de la habitación) */
    if (!el.querySelector('.int-arriba')) el.innerHTML = '<div class="int-arriba"></div><div class="int-cat"></div><div class="int-abajo"></div>';
    const [arriba, hueco, abajo] = el.children;
    const previo = arriba.querySelector('.int-add'), abierto = previo && previo.dataset.sala === (sala || '') ? previo.open : !s;
    let h = '<div class="int-cubs">' + c.decks.map(d => '<button type="button" class="chip' + (d.c === cu ? ' on' : '') + '" data-icub="' + d.c + '">' + esc(d.nombre) + '</button>').join('') + '</div>';
    if (sinCubierta) h += '<p class="ast-nota">Hay ' + sinCubierta + ' habitación(es) en cubiertas que este barco ya no tiene; no se pierden: vuelve a subir las cubiertas para verlas.</p>';
    h += '<h4>Habitaciones de esta cubierta</h4><div class="int-lista">' + (mias.map(([id, x]) => '<button type="button" class="chip' + (id === sala ? ' on' : '') + '" data-isala="' + id + '">' + esc(x.n || 'Sin nombre') +
      (x.p.length ? ' <small>·' + x.p.length + '👤</small>' : '') + '</button>').join('') || '<span class="apagado">Ninguna todavía.</span>') + '</div>';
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
    else b = '<p class="ast-nota">' + (ed ? 'Toca una habitación para amueblarla, o añade una. Arrástrala para moverla; arrastra un mueble para cambiarlo de sitio.' : 'Toca una habitación para ver quién está dentro.') + '</p>';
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
    if ((x = b('data-isala'))) { sala = x.dataset.isala; mueble = null; colocando = null; refrescar(); return; }
    if (!X.editor()) return;
    if ((x = b('data-ihab'))) return anadirSala(x.dataset.ihab);
    if ((x = b('data-itam'))) { const [a, c] = x.dataset.itam.split(',').map(Number); return tamano(a, c); }
    if ((x = b('data-imov'))) { const [a, c] = x.dataset.imov.split(',').map(Number); return mover(a, c); }
    if ((x = b('data-imue'))) { colocando = colocando === x.dataset.imue ? null : x.dataset.imue; giroNuevo = 0; mueble = null; refrescar(); if (colocando) X.aviso('Toca la habitación para colocar: ' + porMueble[colocando].nombre); return; }
    if (b('data-ivaciar')) return vaciarSala();
    if (b('data-iquitar')) return quitarSala();
  });
  pan().addEventListener('input', ev => {
    const t = ev.target; if (!X.editor() || !sala) return;
    if (t.matches('[data-iname]')) X.tocarInt(e => { e.salas[sala].n = t.value.slice(0, 40); });
    else if (t.matches('[data-icol]')) X.tocarInt(e => { e.salas[sala][t.dataset.icol] = t.value; });
  });
  pan().addEventListener('change', ev => {
    const t = ev.target;
    if (t.matches('[data-iname],[data-icol]')) { X.confirmar(); ui(); }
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

  return {
    activo: () => activo,
    activar(v) { activo = !!v; if (!activo) { colocando = null; arr = null; X.control.enabled = true; barra.hidden = true; } else { cubActual(); } ui(); },
    cubierta: () => cubActual(),
    ui,
    /* grupo del interior de la cubierta elegida (lo añade main al barco) */
    construir() {
      return construirInterior(X.est(), {c: cubActual(), sala, mueble, personas: X.personas(), alCargar: X.marcarSucioInt});
    },
    liberar: liberarInterior,
    alReconstruir() { if (sala && !salas()[sala]) { sala = null; mueble = null; } }
  };
}
