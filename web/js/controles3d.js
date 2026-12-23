/* Controles de cámara como en Blender, para el astillero y el constructor del reino.
   Ratón: rueda pulsada = orbitar; Mayús + rueda = desplazar; Ctrl + rueda = acercar; girar la rueda = acercar; clic izquierdo = seleccionar.
   Teclado numérico: 1, 3, 7 (Ctrl = contraria), 9, 5, 2/4/6/8, punto e Inicio. Táctil: un dedo orbita, dos desplazan y pellizcan.

   `ops`: orbitar(dx, dy), desplazar(dx, dy), acercar(factor), vista('frente'|'atras'|'derecha'|'izquierda'|'planta'|'abajo'),
   girar(dAzimut, dElevacion), opuesta(), orto(), encuadrar(todo), libre() → false si una herramienta tiene el arrastre,
   herramienta (opcional): pulsar(e) → true si se queda el arrastre; arrastrar(e); soltar(e, fueToque); cancelar(); pasar(e); toque(e). */

const guarda = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
const lee = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };

export function crearControles(lienzo, ops) {
  let emular = lee('emular3') === '1';
  const dedos = new Map(), H = ops.herramienta;
  let modo = null, movido = 0, previo = null, boton = 0;
  const libre = () => !ops.libre || ops.libre();
  const esCamara = e => e.pointerType === 'mouse' && (e.button === 1 || (e.button === 0 && e.altKey && emular));
  const dos = () => { const [a, b] = [...dedos.values()]; return {d: Math.hypot(b.x - a.x, b.y - a.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };

  /* antes que nadie: las herramientas que escuchan por encima del lienzo saben que este clic es de la cámara */
  addEventListener('pointerdown', e => { if (e.target === lienzo && esCamara(e)) e.camara = true; }, true);

  lienzo.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button === 2) return;
    if (e.button === 1 || e.camara) e.preventDefault();
    try { lienzo.setPointerCapture(e.pointerId); } catch (x) { /* sin captura */ }
    dedos.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (e.pointerType !== 'mouse' && dedos.size === 2) { if (modo === 'herramienta') H.cancelar(); modo = 'dos'; previo = dos(); return; }
    if (dedos.size > 1) return;
    movido = 0; boton = e.button;
    if (esCamara(e)) modo = e.shiftKey ? 'desplazar' : e.ctrlKey || e.metaKey ? 'acercar' : 'orbitar';
    else if (H && H.pulsar(e)) modo = 'herramienta';
    else modo = e.pointerType === 'mouse' ? 'nada' : 'orbitar';
  });
  lienzo.addEventListener('pointermove', e => {
    const p = dedos.get(e.pointerId);
    if (!p) { if (H) H.pasar(e); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; movido += Math.abs(dx) + Math.abs(dy);
    if (modo === 'herramienta') return H.arrastrar(e);
    if (!libre()) return;
    if (modo === 'dos' && dedos.size >= 2) {
      const q = dos();
      ops.acercar(previo.d / Math.max(10, q.d));
      ops.desplazar(q.x - previo.x, q.y - previo.y);
      previo = q;
    } else if (modo === 'orbitar') { if (movido > 3) ops.orbitar(dx, dy); }
    else if (modo === 'desplazar') ops.desplazar(dx, dy);
    else if (modo === 'acercar') ops.acercar(Math.exp((dy - dx) * 0.008));
  });
  const fin = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (modo === 'herramienta') H.soltar(e, movido < 8);
    else if (H && H.toque && boton === 0 && !e.camara && (modo === 'nada' || (modo === 'orbitar' && e.pointerType !== 'mouse')) && movido < 8 && e.type === 'pointerup') H.toque(e);
    if (!dedos.size) modo = null; else if (modo === 'dos') modo = 'nada';
  };
  lienzo.addEventListener('pointerup', fin);
  lienzo.addEventListener('pointercancel', fin);
  lienzo.addEventListener('contextmenu', e => e.preventDefault());
  lienzo.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });      // sin el desplazamiento automático de Windows
  lienzo.addEventListener('auxclick', e => e.preventDefault());
  lienzo.addEventListener('wheel', e => { e.preventDefault(); ops.acercar(Math.exp((e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 0.04 : 0.0012))); }, {passive: false});

  const PASO = Math.PI / 12;
  addEventListener('keydown', e => {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') return;
    if (document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey;
    const giro = {Numpad4: [-1, 0], Numpad6: [1, 0], Numpad8: [0, 1], Numpad2: [0, -1]}[e.code];
    if (e.code === 'Numpad1') ops.vista(c ? 'atras' : 'frente');
    else if (e.code === 'Numpad3') ops.vista(c ? 'izquierda' : 'derecha');
    else if (e.code === 'Numpad7') ops.vista(c ? 'abajo' : 'planta');
    else if (e.code === 'Numpad9') ops.opuesta();
    else if (e.code === 'Numpad5') ops.orto();
    else if (giro) { if (c) ops.desplazar(-giro[0] * 60, giro[1] * 60); else ops.girar(giro[0] * PASO, giro[1] * PASO); }
    else if (e.code === 'NumpadDecimal') ops.encuadrar(false);
    else if (e.code === 'Home') ops.encuadrar(true);
    else if (!c && (e.code === 'NumpadAdd' || e.key === '+')) ops.acercar(0.85);
    else if (!c && (e.code === 'NumpadSubtract' || e.key === '-')) ops.acercar(1.18);
    else return;
    e.preventDefault();
  });

  return {
    get emular() { return emular; },
    set emular(v) { emular = v; guarda('emular3', v ? '1' : '0'); }
  };
}

/* ---------- ventanita «Controles» ---------- */
const fila = (tecla, que) => '<tr><th>' + tecla + '</th><td>' + que + '</td></tr>';
export function ayudaControles(zona, controles, extra = {}) {
  const raton = '<table>' +
    fila('Rueda pulsada y arrastrar', 'Orbitar') +
    fila('Mayús + rueda pulsada', 'Desplazar la vista') +
    fila('Ctrl + rueda pulsada', 'Acercar o alejar') +
    fila('Girar la rueda', 'Acercar o alejar') +
    fila('Clic izquierdo', 'Seleccionar (no mueve la cámara)') +
    '</table><h4>Teclado numérico</h4><table>' +
    fila('1 · 3 · 7', 'Frente · lateral · planta') +
    fila('Ctrl + 1 · 3 · 7', 'La vista contraria') +
    fila('9', 'Dar la vuelta') +
    fila('5', 'Perspectiva u ortográfica') +
    fila('2 · 4 · 6 · 8', 'Girar la vista por pasos') +
    fila('Punto (.)', 'Encuadrar lo seleccionado') +
    fila('Inicio', 'Encuadrar todo') +
    '</table>' + (extra.teclado ? '<h4>Además</h4><table>' + extra.teclado.map(f => fila(f[0], f[1])).join('') + '</table>' : '') +
    '<label><input type="checkbox" class="c3-emular"> Emular ratón de 3 botones (Alt + clic izquierdo para orbitar; con Mayús desplaza y con Ctrl acerca)</label>';
  const tactil = '<table>' +
    fila('Un dedo', 'Orbitar') +
    fila('Dos dedos arrastrando', 'Desplazar la vista') +
    fila('Pellizcar', 'Acercar o alejar') +
    fila('Tocar', 'Seleccionar') +
    '</table>' + (extra.tactil ? '<p>' + extra.tactil + '</p>' : '');
  const caja = document.createElement('div'); caja.className = 'c3';
  caja.innerHTML = '<div class="c3-panel" role="dialog" aria-label="Controles" hidden><div class="c3-cab"><b>Controles</b><button type="button" class="c3-x" aria-label="Cerrar">✕</button></div>' +
    '<div class="c3-tabs"><button type="button" data-tab="raton">🖱 Ratón y teclado</button><button type="button" data-tab="tactil">👆 Táctil</button></div>' +
    '<div data-hoja="raton">' + raton + '</div><div data-hoja="tactil">' + tactil + '</div></div>' +
    '<button type="button" class="c3-boton" title="Controles" aria-label="Controles de la cámara">?</button>';
  zona.append(caja);
  const panel = caja.querySelector('.c3-panel'), casilla = caja.querySelector('.c3-emular');
  const pestana = t => {
    guarda('controles_pestana', t);
    for (const b of caja.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === t);
    for (const h of caja.querySelectorAll('[data-hoja]')) h.hidden = h.dataset.hoja !== t;
  };
  const abrir = si => { panel.hidden = !si; guarda('controles_abierto', si ? '1' : '0'); };
  caja.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) pestana(b.dataset.tab); else abrir(b.classList.contains('c3-boton') ? panel.hidden : false);
    b.blur();
  });
  /* lo que pase dentro de la ventanita no llega al barco ni al mapa */
  for (const t of ['pointerdown', 'wheel']) caja.addEventListener(t, e => e.stopPropagation());
  casilla.checked = controles.emular;
  casilla.onchange = () => { controles.emular = casilla.checked; casilla.blur(); };
  pestana(lee('controles_pestana') || (matchMedia('(pointer: coarse)').matches ? 'tactil' : 'raton'));
  abrir(lee('controles_abierto') === '1');
}

/* Perspectiva u ortográfica sobre la misma cámara (el resto del código no se entera). `distancia()` = cámara → punto de interés.
   `auto`: las vistas 1, 3 y 7 pasan a ortográfica y al orbitar se vuelve a perspectiva, como en Blender. */
export function proyeccion(camara, distancia) {
  let orto = false, sola = false;
  const perspectiva = camara.updateProjectionMatrix;
  camara.updateProjectionMatrix = function () {
    if (!orto || this !== camara) return perspectiva.call(this);
    const h = distancia() * Math.tan(this.fov * Math.PI / 360), w = h * this.aspect;
    this.projectionMatrix.makeOrthographic(-w, w, h, -h, this.near, this.far);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };
  const poner = v => {
    orto = v; camara.isPerspectiveCamera = !v; camara.isOrthographicCamera = v;
    camara.updateProjectionMatrix();
  };
  return {
    get orto() { return orto; },
    alternar() { sola = false; poner(!orto); },
    deVista() { if (!orto) { sola = true; poner(true); } },
    alOrbitar() { if (orto && sola) { sola = false; poner(false); } }
  };
}
