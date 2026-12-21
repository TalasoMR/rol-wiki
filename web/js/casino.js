/* Casino: ruleta europea, cara o cruz y rascas (adaptado de casino.html).
   Modo práctica: fichas ficticias guardadas en este aparato. Modo oro: cada asiento juega con el oro de un inventario (Firestore).
   Lo abre editables.js, que le pasa la conexión en «N». */
window.Casino = (function () {
'use strict';

const WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const REDS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const colorOf = n => n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black';
const range = (a, b) => Array.from({length: b - a + 1}, (_, i) => a + i);
const ALL = range(1, 36);
const BETS = {
  red: {nums: ALL.filter(n => REDS.has(n)), pay: 1, label: 'Rojo'}, black: {nums: ALL.filter(n => !REDS.has(n)), pay: 1, label: 'Negro'},
  even: {nums: ALL.filter(n => n % 2 === 0), pay: 1, label: 'Par'}, odd: {nums: ALL.filter(n => n % 2 === 1), pay: 1, label: 'Impar'},
  low: {nums: range(1, 18), pay: 1, label: '1-18'}, high: {nums: range(19, 36), pay: 1, label: '19-36'},
  d1: {nums: range(1, 12), pay: 2, label: '1ª docena'}, d2: {nums: range(13, 24), pay: 2, label: '2ª docena'}, d3: {nums: range(25, 36), pay: 2, label: '3ª docena'},
  c1: {nums: ALL.filter(n => n % 3 === 1), pay: 2, label: 'Columna 1'}, c2: {nums: ALL.filter(n => n % 3 === 2), pay: 2, label: 'Columna 2'}, c3: {nums: ALL.filter(n => n % 3 === 0), pay: 2, label: 'Columna 3'}
};
const betDef = k => k.startsWith('n:') ? {nums: [+k.slice(2)], pay: 35, label: 'Pleno ' + k.slice(2)}
  : k.startsWith('q:') ? {nums: k.slice(2).split('-').map(Number), pay: 8, label: 'Cuadro ' + k.slice(2)}
  : k.startsWith('s:') ? {nums: k.slice(2).split('-').map(Number), pay: 17, label: 'Caballo ' + k.slice(2)} : BETS[k];
const PALETTE = ['#ff5a5f','#3fa7ff','#ffd23f','#b388ff','#4de0a0','#ff9f43','#ff6bd6','#7ee8fa'];
const CHIPS = [1,5,25,100,500];
const START = 1000, MAX_ASIENTOS = 8;
const SCR_COST = 50;
/* [premio, casos de cada 10000]. Devuelve de media 45,05 de cada 50 (90,1 %). */
const SCR_TABLE = [[50,3280],[100,1230],[200,410],[500,123],[1000,20]];

function randInt(n) {   // aleatorio criptográfico sin sesgo
  const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
  do { crypto.getRandomValues(a); } while (a[0] >= lim);
  return a[0] % n;
}
function scrDraw() { const r = randInt(10000); let acc = 0; for (const [pz, n] of SCR_TABLE) { acc += n; if (r < acc) return pz; } return 0; }
function scrCells(prize) {
  const pool = SCR_TABLE.map(t => t[0]), cells = [], cnt = {};
  if (prize) for (let i = 0; i < 3; i++) cells.push(prize);
  const others = prize ? pool.filter(v => v !== prize) : pool;
  while (cells.length < 6) { const v = others[randInt(others.length)]; if ((cnt[v] || 0) < 2) { cnt[v] = (cnt[v] || 0) + 1; cells.push(v); } } // sin tríos accidentales
  for (let i = cells.length - 1; i > 0; i--) { const j = randInt(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return cells;
}

/* sonido */
let AC;
const ac = () => { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; };

/* lo que se guarda en este aparato */
const KEY = 'casino.v1';
function leer() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
const PLANTILLA = `
<div class="cas-barra">
  <div class="cas-modo" role="group" aria-label="Modo de juego"><button type="button" data-modo="practica">Práctica</button><button type="button" data-modo="oro">Jugar con oro</button></div>
  <span class="cas-aviso"></span>
  <span class="cas-der"><button type="button" class="btn sec" id="muteBtn" title="Sonido">🔊</button> <button type="button" class="btn sec" id="resetBtn">Reiniciar práctica</button></span>
</div>
<div class="cas-top">
  <section class="perg wheelwrap">
    <canvas id="wheel"></canvas>
    <div class="result" id="result">Haced vuestras apuestas…</div>
    <div class="hist" id="hist"></div>
    <button type="button" class="btn spinbtn" id="spinBtn">Girar</button>
  </section>
  <section class="perg">
    <h2>Jugadores</h2>
    <div class="players" id="players"></div>
    <div class="addp"></div>
    <div id="log"></div>
  </section>
</div>
<section class="perg">
  <h2>Mesa de apuestas</h2>
  <div class="controls">
    <div class="who" id="who"></div>
    <div class="chipsel" id="chipsel"></div>
    <label class="who amtl">Cantidad <input class="amtin" type="number" min="1" step="1" title="Cuánto apuestas en cada toque"></label><button type="button" class="allin" title="Apostar todo de golpe">Todo</button>
    <button type="button" class="cas-b" id="undoBtn">↶ Deshacer</button>
    <button type="button" class="cas-b" id="clearBtn">Quitar mis apuestas</button>
    <button type="button" class="cas-b" id="repeatBtn">↻ Repetir apuesta</button>
  </div>
  <div class="tablewrap"><div class="board" id="board"></div></div>
  <div class="note">Elige jugador y ficha, y pulsa en la mesa para apostar (cada toque añade una ficha; clic derecho la quita). Pagos: pleno 35:1 · caballo (2 números, pulsa en la línea entre ellos) 17:1 · cuadro (4 números, pulsa en el cruce) 8:1 · docena/columna 2:1 · rojo/negro, par/impar, 1-18/19-36 1:1.</div>
</section>
<div class="cas-juegos">
  <section class="perg">
    <h2>Cara o cruz</h2>
    <div class="coinbox">
      <div class="stage">
        <div class="jump" id="jump"><div class="coin" id="coin">
          <div class="face"><div><div class="big">♛</div><div class="txt">CARA</div></div></div>
          <div class="face back"><div><div class="big">✚</div><div class="txt">CRUZ</div></div></div>
        </div></div>
        <div class="shadow" id="cshadow"></div>
      </div>
      <div class="coininfo">
        <div id="coinRes">¿Cara o cruz?</div>
        <div class="amtrow"><label class="who amtl">Cantidad <input class="amtin" type="number" min="1" step="1" title="Cuánto apuestas en cada toque"></label><button type="button" class="allin" title="Apostar todo de golpe">Todo</button></div>
        <div class="cbets">
          <div class="side"><button type="button" class="cas-b" id="betC"></button><div class="tot" id="totC"></div><div class="cc" id="ccC"></div></div>
          <div class="side"><button type="button" class="cas-b" id="betX"></button><div class="tot" id="totX"></div><div class="cc" id="ccX"></div></div>
        </div>
        <button type="button" class="cas-b" id="coinUndo">Quitar mis apuestas</button><br>
        <button type="button" class="btn" id="coinBtn">LANZAR MONEDA</button>
        <div id="coinLog"></div><div id="coinHist"></div><div id="coinCnt"></div>
      </div>
    </div>
  </section>
  <section class="perg">
    <h2>Rascas</h2>
    <div class="scr">
      <div class="scrcard">
        <div class="scrhead">RASCA Y GANA</div>
        <div class="scrarea"><div class="scrgrid" id="scrgrid"></div><canvas id="scrcv" width="360" height="200"></canvas></div>
      </div>
      <div class="scrinfo">
        <div class="who" id="scrWho"></div>
        <button type="button" class="btn" id="scrBuy"></button>
        <button type="button" class="cas-b" id="scrAll">Rascar todo</button>
        <div id="scrMsg"></div><div id="scrStats"></div><div id="scrPrizes"></div>
      </div>
    </div>
  </section>
</div>
<section class="perg">
  <h2>Historial de apuestas del grupo</h2>
  <p class="apagado">Solo las jugadas con oro. Se ven las 50 últimas.</p>
  <div class="tabla-scroll"><table class="apuestas"><thead><tr><th>Cuándo</th><th>Quién</th><th>Juego</th><th>Apostó</th><th>Resultado</th></tr></thead><tbody id="apuestas"></tbody></table></div>
</section>`;

function vista($app, N) {
  const esc = N.esc;
  let vivo = false, raf = 0, observador = null, alRedimensionar = null, alTeclear = null, alSoltar = [], raiz = null;
  let M, asientos, activo, phase, flipping, ocupado, congelado, coinAngle;
  const $ = s => raiz.querySelector(s);
  const todos = s => raiz.querySelectorAll(s);
  let st;                       // lo persistente de este aparato

  /* ---------- cuentas ---------- */
  const oroDe = cuenta => {
    const [crew, pj] = cuenta.split('|');
    const doc = pj ? N.S.datos.personajes.get(pj) : N.S.datos.inventarios.get(crew);
    return Math.max(0, Math.floor(((doc || {}).monedas || {}).Oro || 0));
  };
  const cuentaValida = c => { const [crew, pj] = String(c).split('|'); const p = pj && N.S.datos.personajes.get(pj); return !pj ? N.TRIPULACIONES.some(t => t[0] === crew) : !!(p && p.crew === crew); };
  const nombreCuenta = c => { const [crew, pj] = c.split('|'); return pj ? N.nombreDe(N.S.datos.personajes.get(pj)) : 'General · ' + N.tituloCrew(crew); };
  const apostado = a => M.bets.concat(M.coinBets).filter(b => M.modo === 'oro' ? b.cuenta === a.cuenta : b.pid === a.id).reduce((s, b) => s + b.amt, 0);
  /* disponible = saldo menos lo que ya hay sobre la mesa */
  const saldo = a => M.modo === 'oro' ? Math.max(0, (congelado.has(a.cuenta) ? congelado.get(a.cuenta) : oroDe(a.cuenta)) - apostado(a)) : a.balance;
  const P = id => asientos.find(a => a.id === id);
  const unidad = () => M.modo === 'oro' ? 'de oro' : 'fichas';

  function guardar() {
    st.practica = {asientos: M.modo === 'practica' ? asientos.map(a => Object.assign({}, a, {balance: a.balance + apostado(a)})) : st.practica && st.practica.asientos};
    if (M.modo === 'oro') st.oro = asientos.map(a => ({id: a.id, cuenta: a.cuenta, color: a.color}));
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* sin guardar */ }
  }
  const nuevoAsiento = (datos) => {
    const id = asientos.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    const usados = new Set(asientos.map(a => a.color));
    return Object.assign({id, color: PALETTE.find(c => !usados.has(c)) || PALETTE[(id - 1) % PALETTE.length]}, datos);
  };

  /* carga la mesa del modo elegido */
  function sentar(modo) {
    M = {modo, bets: [], coinBets: [], history: (M && M.history) || [], coinHist: (M && M.coinHist) || [], last: {}};
    asientos = [];
    if (modo === 'oro') {
      (st.oro || []).filter(a => cuentaValida(a.cuenta)).slice(0, MAX_ASIENTOS).forEach(a => asientos.push({id: a.id, cuenta: a.cuenta, color: a.color}));
      asientos.forEach(a => Object.defineProperty(a, 'name', {get: () => cuentaValida(a.cuenta) ? nombreCuenta(a.cuenta) : '(ya no existe)', enumerable: false}));
    } else {
      const g = st.practica && st.practica.asientos;
      (g && g.length ? g : [{id: 1, name: 'Jugador 1', color: PALETTE[0], balance: START, start: START}, {id: 2, name: 'Jugador 2', color: PALETTE[1], balance: START, start: START}])
        .forEach(a => asientos.push(Object.assign({}, a)));
    }
    activo = asientos.length ? asientos[0].id : null;
  }
  function sentarOro(cuenta) {
    if (asientos.length >= MAX_ASIENTOS) return N.aviso('Máximo ' + MAX_ASIENTOS + ' jugadores.');
    if (asientos.some(a => a.cuenta === cuenta)) return N.aviso('Ese inventario ya está en la mesa.');
    const a = nuevoAsiento({cuenta});
    Object.defineProperty(a, 'name', {get: () => cuentaValida(a.cuenta) ? nombreCuenta(a.cuenta) : '(ya no existe)', enumerable: false});
    asientos.push(a); activo = a.id; update();
  }

  /* ---------- liquidación en la base de datos ----------
     Todo en una sola transacción: se comprueba el oro, se cobra, se paga y se apunta en el historial. */
  async function liquidar(juego, lineas, ids) {
    const F = N.F, db = N.db;
    await F.runTransaction(db, async t => {
      const refs = lineas.map(l => { const [crew, pj] = l.cuenta.split('|'); return pj ? N.ref('personajes', pj) : N.ref('inventarios', crew); });
      const docs = [];
      for (const r of refs) docs.push(await t.get(r));
      docs.forEach((d, i) => {
        const l = lineas[i];
        if (!d.exists() && l.cuenta.includes('|') && l.cuenta.split('|')[1]) throw new Error(l.quien + ' ya no existe');
        const oro = (((d.data() || {}).monedas) || {}).Oro || 0;
        if (oro < l.apostado) throw new Error(l.quien + ' no tiene oro suficiente');
        t.set(refs[i], {monedas: {Oro: oro - l.apostado + l.cobrado}}, {merge: true});
      });
      lineas.forEach((l, i) => t.set(N.ref('apuestas', ids[i]), {fecha: Date.now(), quien: l.quien, cuenta: l.cuenta, juego, apostado: l.apostado, neto: l.cobrado - l.apostado, detalle: l.detalle || ''}));
    });
  }
  /* agrupa las apuestas de la mesa por inventario; «premio» dice cuánto cobra cada una */
  const lineasDe = (apuestas, premio, texto) => {
    const m = new Map();
    for (const b of apuestas) {
      const a = P(b.pid);
      const l = m.get(b.cuenta) || {cuenta: b.cuenta, quien: a.name, apostado: 0, cobrado: 0, partes: []};
      l.apostado += b.amt; l.cobrado += premio(b); l.partes.push(texto(b)); m.set(b.cuenta, l);
    }
    return [...m.values()].map(l => Object.assign(l, {detalle: l.partes.join(' · ').slice(0, 400)}));
  };
  const congelar = () => asientos.forEach(a => congelado.set(a.cuenta, oroDe(a.cuenta)));

  /* ---------- sonido ---------- */
  function beep(f, d, type = 'sine', v = .07, delay = 0) {
    if (st.muted || !vivo) return;
    try {
      const a = ac(), t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* sin sonido */ }
  }
  const sndChip = () => beep(520, .07, 'triangle', .08);
  const sndTick = () => beep(1300, .025, 'square', .025);
  const sndWin = () => [523,659,784,1047].forEach((f, i) => beep(f, .25, 'triangle', .08, i * .12));
  const sndLose = () => [300,240].forEach((f, i) => beep(f, .3, 'sawtooth', .04, i * .15));

  const libre = () => phase === 'betting' && !ocupado;

  /* ---------- mesa ---------- */
  let board, vertical = false;
  function cell(key, cls, html, col, row) {
    const d = document.createElement('div');
    d.className = 'cell ' + cls; d.dataset.key = key; d.innerHTML = html + '<div class="chips"></div>';
    d.style.gridColumn = col; d.style.gridRow = row;
    d.addEventListener('click', () => placeBet(key));
    d.addEventListener('contextmenu', e => { e.preventDefault(); removeOne(key); });
    board.appendChild(d); return d;
  }
  /* en pantallas estrechas la mesa se dibuja en vertical: no hace falta desplazarla de lado */
  function buildBoard() {
    board.innerHTML = '';
    board.classList.toggle('vertical', vertical);
    const rombo = c => '<span class="diamond ' + c + '"></span>';
    if (!vertical) {
      cell('n:0', 'green', '0', '1', '1 / span 3');
      for (let n = 1; n <= 36; n++) cell('n:' + n, colorOf(n), n, String(2 + Math.floor((n - 1) / 3)), String(3 - ((n - 1) % 3)));
      cell('c3', 'out', '2:1', '14', '1'); cell('c2', 'out', '2:1', '14', '2'); cell('c1', 'out', '2:1', '14', '3');
      cell('d1', 'out', '1ª DOCENA', '2 / span 4', '4'); cell('d2', 'out', '2ª DOCENA', '6 / span 4', '4'); cell('d3', 'out', '3ª DOCENA', '10 / span 4', '4');
      cell('low', 'out', '1-18', '2 / span 2', '5'); cell('even', 'out', 'PAR', '4 / span 2', '5');
      cell('red', 'out', rombo('red'), '6 / span 2', '5'); cell('black', 'out', rombo('black'), '8 / span 2', '5');
      cell('odd', 'out', 'IMPAR', '10 / span 2', '5'); cell('high', 'out', '19-36', '12 / span 2', '5');
    } else {
      // columnas: 1 sencillas · 2 docenas · 3-5 números; filas: 1 cero · 2-13 números · 14 «2:1»
      cell('n:0', 'green', '0', '3 / span 3', '1');
      for (let n = 1; n <= 36; n++) cell('n:' + n, colorOf(n), n, String(3 + ((n - 1) % 3)), String(2 + Math.floor((n - 1) / 3)));
      cell('c1', 'out', '2:1', '3', '14'); cell('c2', 'out', '2:1', '4', '14'); cell('c3', 'out', '2:1', '5', '14');
      cell('d1', 'out giro', '1ª DOC.', '2', '2 / span 4'); cell('d2', 'out giro', '2ª DOC.', '2', '6 / span 4'); cell('d3', 'out giro', '3ª DOC.', '2', '10 / span 4');
      cell('low', 'out giro', '1-18', '1', '2 / span 2'); cell('even', 'out giro', 'PAR', '1', '4 / span 2');
      cell('red', 'out', rombo('red'), '1', '6 / span 2'); cell('black', 'out', rombo('black'), '1', '8 / span 2');
      cell('odd', 'out giro', 'IMPAR', '1', '10 / span 2'); cell('high', 'out giro', '19-36', '1', '12 / span 2');
    }
  }
  function buildCorners() {
    // puntos de apuesta sobre las líneas: cuadro (4 números, 8:1) y caballo (2 números, 17:1)
    todos('.hot').forEach(h => h.remove());
    const el = n => board.querySelector('[data-key="n:' + n + '"]');
    const cx = e => e.offsetLeft + e.offsetWidth / 2, cy = e => e.offsetTop + e.offsetHeight / 2;
    const spot = (nums, x, y) => {
      nums = nums.slice().sort((p, q) => p - q);
      const key = (nums.length === 4 ? 'q:' : 's:') + nums.join('-');
      const h = document.createElement('div'); h.className = 'hot'; h.dataset.key = key;
      h.title = (nums.length === 4 ? 'Cuadro ' : 'Caballo ') + nums.join(', ') + (nums.length === 4 ? ' (8:1)' : ' (17:1)');
      h.innerHTML = '<div class="chips"></div>'; h.style.left = x + 'px'; h.style.top = y + 'px';
      h.addEventListener('click', () => placeBet(key));
      h.addEventListener('contextmenu', e => { e.preventDefault(); removeOne(key); });
      board.appendChild(h);
    };
    const entre = nums => { const l = nums.map(el); spot(nums, l.reduce((s, e) => s + cx(e), 0) / l.length, l.reduce((s, e) => s + cy(e), 0) / l.length); };
    for (let k = 0; k < 12; k++) for (let f = 0; f < 3; f++) {
      const n = 3 * k + 3 - f;
      if (k < 11) { entre([n, n + 3]); if (f < 2) entre([n, n - 1, n + 3, n + 2]); }
      if (f < 2) entre([n, n - 1]);
    }
    const z = el(0);
    [1,2,3].forEach(n => {
      const e = el(n);
      if (vertical) spot([0, n], cx(e), (z.offsetTop + z.offsetHeight + e.offsetTop) / 2);
      else spot([0, n], (z.offsetLeft + z.offsetWidth + e.offsetLeft) / 2, cy(e));
    });
    renderBets();
  }
  function renderBets() {
    todos('#board [data-key]').forEach(c => {
      const k = c.dataset.key, box = c.querySelector('.chips'); box.innerHTML = '';
      asientos.forEach(p => {
        const sum = M.bets.filter(b => b.pid === p.id && b.key === k).reduce((s, b) => s + b.amt, 0);
        if (sum) { const s = document.createElement('span'); s.className = 'chip-f'; s.style.setProperty('--c', p.color); s.textContent = sum >= 1000 ? (sum / 1000).toFixed(1).replace('.0', '') + 'k' : sum; box.appendChild(s); }
      });
    });
  }
  /* apunta una apuesta sobre la mesa (en práctica descuenta las fichas al momento) */
  function apuesta(lista, p, datos, amt) {
    if (M.modo === 'practica') p.balance -= amt;
    lista.push(Object.assign({pid: p.id, cuenta: p.cuenta, amt}, datos));
  }
  function quitar(lista, i) {
    const b = lista.splice(i, 1)[0];
    if (M.modo === 'practica') P(b.pid).balance += b.amt;
  }
  function placeBet(key) {
    if (!libre()) return;
    const p = P(activo); if (!p) return N.aviso('Primero sienta a alguien en la mesa.');
    if (saldo(p) < M.chip) return N.aviso(p.name + ': saldo insuficiente');
    apuesta(M.bets, p, {key}, M.chip); sndChip(); update();
  }
  function removeOne(key) {
    if (!libre()) return;
    for (let i = M.bets.length - 1; i >= 0; i--) if (M.bets[i].pid === activo && M.bets[i].key === key) { quitar(M.bets, i); return update(); }
  }
  function undo() {
    if (!libre()) return;
    for (let i = M.bets.length - 1; i >= 0; i--) if (M.bets[i].pid === activo) { quitar(M.bets, i); return update(); }
  }
  function clearMine() {
    if (!libre()) return;
    for (let i = M.bets.length - 1; i >= 0; i--) if (M.bets[i].pid === activo) quitar(M.bets, i);
    update();
  }
  function repeatLast() {
    if (!libre()) return;
    const p = P(activo), prev = M.last[activo];
    if (!p || !prev || !prev.length) return N.aviso('No hay apuesta anterior');
    const total = prev.reduce((s, b) => s + b.amt, 0);
    if (M.bets.concat(M.coinBets).some(b => b.pid === p.id)) return N.aviso('Quita tus apuestas actuales primero');
    if (saldo(p) < total) return N.aviso('Saldo insuficiente para repetir');
    prev.forEach(b => apuesta(M.bets, p, {key: b.key}, b.amt)); sndChip(); update();
  }

  /* ---------- interfaz ---------- */
  function renderPlayers() {
    const box = $('#players');
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    box.innerHTML = asientos.length ? '' : '<p class="apagado">Elige con qué inventario juegas.</p>';
    asientos.forEach(p => {
      const d = document.createElement('div');
      d.className = 'pl' + (p.id === activo ? ' active' : ''); d.style.setProperty('--c', p.color);
      const s = M.bets.concat(M.coinBets).filter(b => b.pid === p.id).reduce((t, b) => t + b.amt, 0);
      if (M.modo === 'practica') {
        d.innerHTML = '<div class="row"><span class="dot"></span><input class="nom" value="' + esc(p.name) + '" maxlength="16" aria-label="Nombre"></div>' +
          '<div class="bal"><input class="balin" type="number" min="0" step="1" value="' + p.balance + '"' + (libre() ? '' : ' disabled') + ' title="Fichas disponibles (editable)"> <small>fichas</small></div><div class="sub">Apostado: ' + s + '</div>';
        const nameIn = d.querySelector('.nom'), balIn = d.querySelector('.balin');
        nameIn.addEventListener('input', e => { p.name = e.target.value; guardar(); renderWho(); });
        [nameIn, balIn].forEach(i => i.addEventListener('click', e => e.stopPropagation()));
        balIn.addEventListener('change', e => { if (!libre()) return; p.balance = Math.max(0, Math.min(1e9, Math.floor(Number(e.target.value)) || 0)); e.target.blur(); update(); });
        balIn.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
      } else {
        d.innerHTML = '<div class="row"><span class="dot"></span><b>' + esc(p.name) + '</b></div><div class="bal">' + saldo(p).toLocaleString('es-ES') + ' <small>de oro libre</small></div><div class="sub">Apostado: ' + s + '</div>';
      }
      d.addEventListener('click', () => { activo = p.id; update(); });
      if ((M.modo === 'oro' || asientos.length > 1) && libre()) {
        const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '✕'; x.title = 'Quitar jugador';
        x.onclick = e => { e.stopPropagation(); removePlayer(p.id); }; d.appendChild(x);
      }
      if (M.modo === 'practica' && p.balance === 0 && s === 0 && libre()) {
        const r = document.createElement('button'); r.type = 'button'; r.className = 'rebuy'; r.textContent = 'Recargar ' + (p.start || START);
        r.onclick = e => { e.stopPropagation(); p.balance = p.start || START; update(); }; d.appendChild(r);
      }
      box.appendChild(d);
    });
  }
  /* formulario para sentar a alguien: cambia según el modo */
  function renderAlta() {
    const caja = $('.addp');
    if (M.modo === 'practica') {
      caja.innerHTML = '<input id="newName" placeholder="Nombre del nuevo jugador" maxlength="16"><input id="newChips" type="number" min="0" step="1" value="1000" title="Fichas iniciales"><button type="button" class="cas-b" id="addBtn">+ Añadir</button>';
      caja.querySelector('#addBtn').onclick = addPlayer;
      caja.querySelector('#newName').addEventListener('keydown', e => { if (e.key === 'Enter') addPlayer(); });
    } else {
      caja.innerHTML = '<select id="cuenta" aria-label="Inventario con el que jugar"></select><button type="button" class="cas-b" id="addBtn">Sentarse</button>';
      caja.querySelector('#addBtn').onclick = () => { const v = caja.querySelector('#cuenta').value; if (v && libre()) sentarOro(v); };
      renderCuentas();
    }
  }
  function renderCuentas() {
    const sel = $('#cuenta'); if (!sel || document.activeElement === sel) return;
    const antes = sel.value;
    sel.innerHTML = '<option value="">Elige inventario…</option>' + N.TRIPULACIONES.map(([k]) => '<optgroup label="' + esc(N.tituloCrew(k)) + '">' +
      [[k + '|', 'Inventario general']].concat(N.miembros(k).map(([id, p]) => [k + '|' + id, N.nombreDe(p)]))
        .map(([v, n]) => '<option value="' + esc(v) + '">' + esc(n) + ' (' + oroDe(v).toLocaleString('es-ES') + ' de oro)</option>').join('') + '</optgroup>').join('');
    sel.value = antes;
  }
  function removePlayer(id) {
    if (!libre() || flipping) return;
    if (scrPending() && st.scratch.modo === M.modo && st.scratch.pid === id) return N.aviso('Tiene un rasca sin terminar');
    M.bets = M.bets.filter(b => b.pid !== id); M.coinBets = M.coinBets.filter(b => b.pid !== id);
    asientos = asientos.filter(p => p.id !== id);
    if (activo === id) activo = asientos.length ? asientos[0].id : null;
    update();
  }
  function renderWho() {
    const p = P(activo);
    $('#who').innerHTML = p ? 'Apuesta: <b style="border-color:' + p.color + '">' + esc(p.name || '—') + '</b>' : '';
  }
  function renderCoinBets() {
    const p = P(activo), off = flipping || !libre() || !p;
    [['C',0],['X',1]].forEach(([id, side]) => {
      const bt = $('#bet' + id);
      bt.textContent = 'Apostar ' + M.chip + ' a ' + (side ? 'CRUZ' : 'CARA'); bt.disabled = off;
      const list = M.coinBets.filter(b => b.side === side);
      $('#tot' + id).textContent = list.length ? 'Total: ' + list.reduce((a, b) => a + b.amt, 0) : 'Sin apuestas';
      $('#cc' + id).innerHTML = asientos.map(q => {
        const sum = list.filter(b => b.pid === q.id).reduce((a, b) => a + b.amt, 0);
        return sum ? '<span class="chip-f" style="--c:' + q.color + '" title="' + esc(q.name) + '">' + sum + '</span>' : '';
      }).join('');
    });
    $('#coinUndo').disabled = off;
  }
  function coinBet(side) {
    if (flipping || !libre()) return;
    const p = P(activo); if (!p) return;
    if (saldo(p) < M.chip) return N.aviso(p.name + ': saldo insuficiente');
    apuesta(M.coinBets, p, {side}, M.chip); sndChip(); update();
  }
  function coinClear() {
    if (flipping || !libre()) return;
    for (let i = M.coinBets.length - 1; i >= 0; i--) if (M.coinBets[i].pid === activo) quitar(M.coinBets, i);
    update();
  }
  function renderChips() {
    const box = $('#chipsel'); box.innerHTML = '';
    CHIPS.forEach(v => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cs' + (v === M.chip ? ' sel' : ''); b.dataset.v = v; b.textContent = v;
      b.onclick = () => { M.chip = st.chip = v; sndChip(); renderChips(); renderCoinBets(); guardar(); }; box.appendChild(b);
    });
    todos('.amtin').forEach(i => { if (document.activeElement !== i) i.value = M.chip; });
  }
  function setAmount(v) { v = Math.floor(Number(v)); if (v >= 1) { M.chip = st.chip = v; renderChips(); renderCoinBets(); guardar(); } }
  const renderHist = () => { $('#hist').innerHTML = M.history.slice(0, 14).map(n => '<span class="' + colorOf(n) + '">' + n + '</span>').join(''); };
  function renderApuestas() {
    const l = [...N.S.datos.apuestas || []].map(x => x[1]).sort((a, b) => b.fecha - a.fecha).slice(0, 50);
    const fecha = f => new Date(f).toLocaleString('es-ES', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
    $('#apuestas').innerHTML = l.length ? l.map(a => '<tr><td>' + esc(fecha(a.fecha)) + '</td><td>' + esc(a.quien) + '</td><td>' + esc(a.juego) + (a.detalle ? '<small>' + esc(a.detalle) + '</small>' : '') + '</td><td>' + esc(a.apostado) + '</td>' +
      (a.pendiente ? '<td class="apagado">sin rascar</td>' : '<td class="' + (a.neto >= 0 ? 'pos' : 'neg') + '">' + (a.neto > 0 ? '+' : '') + esc(a.neto) + '</td>') + '</tr>').join('')
      : '<tr><td colspan="5" class="apagado">Todavía no hay apuestas con oro.</td></tr>';
  }
  function update() {
    if (!vivo) return;
    renderPlayers(); renderWho(); renderBets(); renderHist(); renderCoinBets(); renderScratch();
    $('#spinBtn').disabled = !libre() || !M.bets.length || flipping;
    $('#coinBtn').disabled = flipping || !libre();
    ['#undoBtn','#clearBtn','#repeatBtn','#addBtn'].forEach(id => { const b = $(id); if (b) b.disabled = !libre(); });
    todos('[data-modo]').forEach(b => { b.classList.toggle('on', b.dataset.modo === M.modo); b.disabled = !libre() || flipping || (b.dataset.modo === 'oro' && !N.S.editor); });
    $('.cas-aviso').textContent = M.modo === 'oro' ? 'Se juega con el oro de los inventarios.' : N.S.editor ? 'Fichas ficticias: no tocan el oro.' : 'Modo práctica. Para apostar oro, inicia sesión con una cuenta de la lista.';
    $('#resetBtn').hidden = M.modo !== 'practica';
    guardar();
  }

  /* ---------- rueda ---------- */
  let cv, ctx, S, R, CX, STEP, wheelImg, wheelAngle = 0, ballAngle = 0, ballR = 0, ballRel = 0, ballVisible = false, spinState = null;
  const TAU = Math.PI * 2, wrap = x => ((x + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const COL = {red: '#c8202f', black: '#16161c', green: '#0f8a52'};
  function buildWheel() {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    WHEEL.forEach((n, i) => {
      const a0 = -Math.PI / 2 + i * STEP;
      g.beginPath(); g.moveTo(CX, CX); g.arc(CX, CX, R * .86, a0, a0 + STEP); g.closePath();
      g.fillStyle = COL[colorOf(n)]; g.fill(); g.strokeStyle = '#d9b35a'; g.lineWidth = S * .003; g.stroke();
    });
    g.beginPath(); g.arc(CX, CX, R * .62, 0, 7); const gr = g.createRadialGradient(CX, CX, R * .1, CX, CX, R * .62);
    gr.addColorStop(0, '#4a2e14'); gr.addColorStop(1, '#26160a'); g.fillStyle = gr; g.fill(); g.lineWidth = S * .006; g.strokeStyle = '#d9b35a'; g.stroke();
    WHEEL.forEach((n, i) => {
      const a = -Math.PI / 2 + (i + .5) * STEP; g.save(); g.translate(CX, CX); g.rotate(a); g.translate(R * .745, 0); g.rotate(Math.PI / 2);
      g.fillStyle = '#fff'; g.font = 'bold ' + S * .04 + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 0, 0); g.restore();
    });
    g.save(); g.translate(CX, CX); g.strokeStyle = '#d9b35a'; g.lineWidth = S * .012; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(R * .5, 0); g.stroke(); g.beginPath(); g.arc(R * .5, 0, S * .012, 0, 7); g.fillStyle = '#e6c36a'; g.fill(); }
    g.restore();
    const hub = g.createRadialGradient(CX - S * .01, CX - S * .01, 2, CX, CX, R * .16); hub.addColorStop(0, '#fff3c4'); hub.addColorStop(1, '#a8801f');
    g.beginPath(); g.arc(CX, CX, R * .14, 0, 7); g.fillStyle = hub; g.fill();
    return c;
  }
  function drawWheel() {
    ctx.clearRect(0, 0, S, S);
    let g = ctx.createRadialGradient(CX, CX, R * .8, CX, CX, R); g.addColorStop(0, '#5b3517'); g.addColorStop(.6, '#8a5a2b'); g.addColorStop(1, '#3d2310');
    ctx.beginPath(); ctx.arc(CX, CX, R * .995, 0, 7); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = S * .006; ctx.strokeStyle = '#e6c36a'; ctx.stroke();
    g = ctx.createRadialGradient(CX, CX, R * .84, CX, CX, R * .97); g.addColorStop(0, '#0c0804'); g.addColorStop(1, '#2a1a0c');
    ctx.beginPath(); ctx.arc(CX, CX, R * .97, 0, 7); ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.translate(CX, CX); ctx.rotate(wheelAngle); ctx.translate(-CX, -CX); ctx.drawImage(wheelImg, 0, 0); ctx.restore();
    if (ballVisible) {
      const x = CX + ballR * Math.cos(ballAngle), y = CX + ballR * Math.sin(ballAngle), r = S * .019;
      ctx.beginPath(); ctx.arc(x + r * .3, y + r * .4, r, 0, 7); ctx.fillStyle = '#0007'; ctx.fill();
      const bg = ctx.createRadialGradient(x - r * .35, y - r * .35, 1, x, y, r); bg.addColorStop(0, '#fff'); bg.addColorStop(1, '#b9b9b9');
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = bg; ctx.fill();
    }
  }
  function loop(now) {
    if (!vivo) return;
    const TRACK = R * .92, POCKET = R * .81;
    if (spinState) {
      const s = spinState, t = Math.max(0, Math.min(1, (now - s.t0) / s.dur)), ew = 1 - Math.pow(1 - t, 3);
      wheelAngle = s.w0 + (s.wf - s.w0) * ew;
      if (t < s.ts) { const u = t / s.ts; ballAngle = -Math.PI / 2 + Math.pow(1 - u, 1.5) * s.turns * TAU; ballR = TRACK; }
      else {
        if (s.rel0 === null) s.rel0 = ballAngle - wheelAngle;
        const v = (t - s.ts) / (1 - s.ts), sv = v * v * (3 - 2 * v);
        ballAngle = wheelAngle + s.rel0 + wrap(s.relT - s.rel0) * sv;
        ballR = TRACK + (POCKET - TRACK) * sv + Math.sin(v * Math.PI * 3) * (1 - v) * R * .035;
      }
      if (t > .3) {
        const p = Math.floor(((((ballAngle - wheelAngle + Math.PI / 2) % TAU) + TAU) % TAU) / STEP);
        if (p !== s.lastP && now - s.lastTick > 45) { sndTick(); s.lastTick = now; }
        s.lastP = p;
      }
      if (t >= 1) { ballRel = s.relT; ballR = POCKET; spinState = null; s.done(); }
    } else {
      wheelAngle += .0022; if (ballVisible) { ballAngle = wheelAngle + ballRel; ballR = POCKET; }
    }
    drawWheel(); raf = requestAnimationFrame(loop);
  }
  function spinTo(result) {
    return new Promise(done => {
      const i = WHEEL.indexOf(result);
      let wf = -(i + .5) * STEP; while (wf < wheelAngle + 6 * TAU) wf += TAU;
      ballVisible = true; ballAngle = -Math.PI / 2; ballR = R * .92;
      spinState = {t0: performance.now(), dur: 7500, ts: .72, turns: 7, w0: wheelAngle, wf, rel0: null, relT: -Math.PI / 2 + (i + .5) * STEP, lastP: -1, lastTick: 0, done};
    });
  }

  /* ---------- girar ---------- */
  async function spin() {
    if (!libre() || flipping || !M.bets.length) return;
    ac();
    const n = WHEEL[randInt(37)];
    const bets = M.bets.slice(), premio = b => betDef(b.key).nums.includes(n) ? b.amt * (betDef(b.key).pay + 1) : 0;
    phase = 'spinning';
    if (M.modo === 'oro') {
      // primero se apunta en la base de datos; si falla, las apuestas siguen en la mesa
      ocupado = true; congelar(); update();
      try {
        const l = lineasDe(bets, premio, b => betDef(b.key).label + ' (' + b.amt + ')');
        await liquidar('Ruleta: salió el ' + n, l, l.map(() => N.nuevoId()));
      } catch (e) { phase = 'betting'; ocupado = false; congelado.clear(); N.aviso('No se ha apostado: ' + e.message); return update(); }
      ocupado = false;
      if (!vivo) return;
    }
    M.last = {};
    asientos.forEach(p => { M.last[p.id] = bets.filter(b => b.pid === p.id).map(b => ({key: b.key, amt: b.amt})); });
    todos('.win').forEach(c => c.classList.remove('win'));
    $('#result').textContent = '¡No va más!';
    $('#log').innerHTML = '';
    update();
    await spinTo(n);
    resolve(n);
  }
  function resolve(n) {
    const net = {}, det = {};
    asientos.forEach(p => { net[p.id] = 0; det[p.id] = []; });
    const winKeys = new Set();
    M.bets.forEach(b => {
      const d = betDef(b.key); net[b.pid] -= b.amt;
      if (d.nums.includes(n)) {
        const win = b.amt * (d.pay + 1);
        if (M.modo === 'practica') P(b.pid).balance += win;
        net[b.pid] += win; winKeys.add(b.key); det[b.pid].push(d.label + ' (' + b.amt + ') <span class="pos">+' + (win - b.amt) + '</span>');
      } else det[b.pid].push(d.label + ' (' + b.amt + ') <span class="neg">-' + b.amt + '</span>');
    });
    M.history.unshift(n); M.history = M.history.slice(0, 30);
    M.bets = []; phase = 'betting'; congelado.clear();
    const cname = {red: 'rojo', black: 'negro', green: 'verde'}[colorOf(n)];
    $('#result').innerHTML = '<span class="badge ' + colorOf(n) + '">' + n + '</span><span>Ha salido el <b>' + n + ' ' + cname + '</b></span>';
    $('#log').innerHTML = asientos.filter(p => net[p.id] !== 0 || (M.last[p.id] || []).length).map(p => {
      const v = net[p.id];
      return '<div><b class="tag" style="border-color:' + p.color + '">' + esc(p.name) + ' <span class="' + (v >= 0 ? 'pos' : 'neg') + '">' + (v > 0 ? '+' : '') + v + '</span></b> <span>' + det[p.id].join(' · ') + '</span></div>';
    }).join('');
    update();
    winKeys.add('n:' + n);
    todos('#board [data-key]').forEach(c => { if (winKeys.has(c.dataset.key)) c.classList.add('win'); });
    Object.values(net).some(v => v > 0) ? sndWin() : sndLose();
  }

  function addPlayer() {
    if (!libre()) return;
    const inp = $('#newName');
    if (asientos.length >= MAX_ASIENTOS) return N.aviso('Máximo ' + MAX_ASIENTOS + ' jugadores');
    const start = Math.max(0, Math.floor(Number($('#newChips').value)) || 0) || START;
    const p = nuevoAsiento({name: inp.value.trim() || 'Jugador ' + (asientos.length + 1), balance: start, start});
    asientos.push(p); activo = p.id; inp.value = ''; update();
  }
  function reiniciar() {
    if (M.modo !== 'practica') return;
    if (!libre() || flipping) return N.aviso('Espera a que termine el giro');
    if (!confirm('¿Reiniciar la práctica? Todos vuelven a sus fichas iniciales y se borra el historial de la mesa.')) return;
    asientos.forEach(p => { p.balance = p.start || START; });
    M.bets = []; M.coinBets = []; M.history = []; M.coinHist = []; M.last = {};
    if (st.scratch && st.scratch.modo === 'practica') st.scratch = null;
    st.scratchStats = {spent: 0, won: 0, n: 0};
    scrReset(); $('#scrMsg').textContent = ''; $('#result').textContent = 'Haced vuestras apuestas…'; $('#log').innerHTML = '';
    todos('.win').forEach(c => c.classList.remove('win'));
    renderCoin(); update();
  }

  /* ---------- moneda ---------- */
  function renderCoin() {
    $('#coinHist').innerHTML = M.coinHist.slice(0, 12).map(c => '<span class="' + (c ? 'x' : '') + '">' + (c ? 'X' : 'C') + '</span>').join('');
    const x = M.coinHist.filter(Boolean).length;
    $('#coinCnt').textContent = M.coinHist.length ? 'Caras: ' + (M.coinHist.length - x) + ' · Cruces: ' + x : '';
  }
  function resolveCoin(res) {
    const net = {};
    M.coinBets.forEach(b => {
      const p = P(b.pid); if (!p) return;
      net[b.pid] = (net[b.pid] || 0) + (b.side === res ? b.amt : -b.amt);
      if (b.side === res && M.modo === 'practica') p.balance += b.amt * 2;
    });
    const had = M.coinBets.length > 0; M.coinBets = [];
    $('#coinLog').innerHTML = Object.keys(net).map(id => {
      const p = P(+id), v = net[id];
      return '<div><b class="tag" style="border-color:' + p.color + '">' + esc(p.name) + '</b> <span class="' + (v >= 0 ? 'pos' : 'neg') + '">' + (v > 0 ? '+' : '') + v + '</span></div>';
    }).join('');
    if (had) Object.values(net).some(v => v > 0) ? sndWin() : sndLose();
  }
  async function flipCoin() {
    if (flipping || !libre()) return;
    ac();
    const cross = randInt(2) === 1, lado = cross ? 1 : 0;
    if (M.modo === 'oro' && M.coinBets.length) {
      ocupado = true; congelar(); update();
      try {
        const l = lineasDe(M.coinBets, b => b.side === lado ? b.amt * 2 : 0, b => (b.side ? 'Cruz' : 'Cara') + ' (' + b.amt + ')');
        await liquidar('Cara o cruz: ' + (cross ? 'cruz' : 'cara'), l, l.map(() => N.nuevoId()));
      } catch (e) { ocupado = false; congelado.clear(); N.aviso('No se ha apostado: ' + e.message); return update(); }
      ocupado = false;
      if (!vivo) return;
    }
    flipping = true;
    const from = coinAngle, to = Math.ceil(from / 360) * 360 + 360 * (5 + randInt(3)) + (cross ? 180 : 0), dur = 2000;
    const coinEl = $('#coin');
    $('#coinLog').innerHTML = ''; update();
    $('#coinRes').textContent = '…';
    coinEl.animate([{transform: 'rotateY(' + from + 'deg)'}, {transform: 'rotateY(' + to + 'deg)'}], {duration: dur, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'forwards'});
    $('#jump').animate([{transform: 'translateY(0) scale(1)', offset: 0}, {transform: 'translateY(-120px) scale(1.35)', offset: .42, easing: 'ease-in'},
      {transform: 'translateY(0) scale(1)', offset: .85}, {transform: 'translateY(-12px) scale(1.03)', offset: .92}, {transform: 'translateY(0) scale(1)', offset: 1}], {duration: dur, easing: 'ease-out'});
    $('#cshadow').animate([{transform: 'scale(1)', opacity: 1}, {transform: 'scale(.5)', opacity: .4, offset: .42}, {transform: 'scale(1)', opacity: 1, offset: .85}, {transform: 'scale(1)', opacity: 1}], {duration: dur});
    for (let i = 0; i < 9; i++) setTimeout(sndTick, i * i * 18);
    setTimeout(() => beep(900, .12, 'triangle', .08), dur * .85); setTimeout(() => beep(700, .1, 'triangle', .05), dur * .92);
    setTimeout(() => {
      if (!vivo) return;
      coinAngle = to; coinEl.getAnimations().forEach(a => a.cancel()); coinEl.style.transform = 'rotateY(' + to + 'deg)';
      M.coinHist.unshift(lado); renderCoin(); resolveCoin(lado);
      $('#coinRes').textContent = cross ? '¡CRUZ!' : '¡CARA!';
      flipping = false; congelado.clear(); update();
    }, dur);
  }

  /* ---------- rascas ---------- */
  let scv, sctx, scratching = false, lastPt = null, scMoves = 0;
  const scrPending = () => st.scratch && !st.scratch.done;
  const scrMio = () => st.scratch && st.scratch.modo === M.modo;
  function paintCoat() {
    sctx.globalCompositeOperation = 'source-over';
    const g = sctx.createLinearGradient(0, 0, 360, 200); g.addColorStop(0, '#c9ced6'); g.addColorStop(.5, '#eef1f5'); g.addColorStop(1, '#aeb4bd');
    sctx.fillStyle = g; sctx.fillRect(0, 0, 360, 200);
    for (let i = 0; i < 900; i++) { sctx.fillStyle = 'rgba(' + (randInt(2) ? 255 : 90) + ',' + (randInt(2) ? 255 : 90) + ',' + (randInt(2) ? 255 : 100) + ',.12)'; sctx.fillRect(randInt(360), randInt(200), 2, 2); }
    sctx.fillStyle = '#7d8590'; sctx.font = 'bold 26px sans-serif'; sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
    sctx.fillText('RASCA AQUÍ', 180, 100); sctx.font = '13px sans-serif'; sctx.fillText('3 iguales = premio', 180, 128);
  }
  function renderScrGrid() {
    const sc = st.scratch;
    $('#scrgrid').innerHTML = Array.from({length: 6}, (_, i) => { const v = sc ? sc.cells[i] : '?'; return '<div class="sc' + (sc && sc.done && sc.prize && v === sc.prize ? ' w' : '') + '">' + esc(v) + '</div>'; }).join('');
  }
  function scrReset() { renderScrGrid(); paintCoat(); if (st.scratch && st.scratch.done) sctx.clearRect(0, 0, 360, 200); }
  function renderScratch() {
    const p = P(activo), buy = $('#scrBuy');
    $('#scrWho').innerHTML = p ? 'Compra: <b class="tag" style="border-color:' + p.color + '">' + esc(p.name) + '</b>' : '';
    buy.textContent = 'Comprar rasca · ' + SCR_COST + ' ' + unidad();
    buy.disabled = !p || scrPending() || !libre() || saldo(p) < SCR_COST;
    $('#scrAll').disabled = !scrPending();
    const t = st.scratchStats;
    $('#scrStats').textContent = M.modo === 'practica' && t.n ? 'Rascas comprados: ' + t.n + ' · Gastado: ' + t.spent + ' · Ganado: ' + t.won : '';
  }
  async function scrBuy() {
    if (scrPending()) return N.aviso('Termina de rascar el actual');
    const p = P(activo); if (!p || !libre()) return;
    if (saldo(p) < SCR_COST) return N.aviso(p.name + ': saldo insuficiente');
    ac();
    const prize = scrDraw(), sc = {modo: M.modo, pid: p.id, prize, cells: scrCells(prize), done: false};
    if (M.modo === 'oro') {
      // se cobra ahora y el premio se paga al rascar; si se cierra la página, queda pendiente para terminarlo
      sc.cuenta = p.cuenta; sc.quien = p.name; sc.apuesta = N.nuevoId(); ocupado = true; update();
      try {
        const F = N.F;
        await F.runTransaction(N.db, async t => {
          const [crew, pj] = p.cuenta.split('|'), r = pj ? N.ref('personajes', pj) : N.ref('inventarios', crew);
          const d = await t.get(r), oro = (((d.data() || {}).monedas) || {}).Oro || 0;
          if (oro < SCR_COST) throw new Error(p.name + ' no tiene oro suficiente');
          t.set(r, {monedas: {Oro: oro - SCR_COST}}, {merge: true});
          t.set(N.ref('apuestas', sc.apuesta), {fecha: Date.now(), quien: sc.quien, cuenta: sc.cuenta, juego: 'Rasca', apostado: SCR_COST, neto: -SCR_COST, detalle: '', premio: prize, pendiente: true});
        });
      } catch (e) { ocupado = false; N.aviso('No se ha comprado: ' + e.message); return update(); }
      ocupado = false;
    } else { p.balance -= SCR_COST; st.scratchStats.spent += SCR_COST; st.scratchStats.n++; }
    st.scratch = sc;
    if (!vivo) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* queda en el historial */ } return; }
    $('#scrMsg').textContent = ''; sndChip(); scrReset(); update();
  }
  async function scrReveal() {
    const sc = st.scratch;
    if (!sc || sc.done || sc.cobrando) return;
    if (sc.modo === 'oro') {
      if (!N.S.editor) return N.aviso('Inicia sesión para cobrar este rasca.');
      sc.cobrando = true;
      try {
        await N.F.runTransaction(N.db, async t => {
          const ap = await t.get(N.ref('apuestas', sc.apuesta));
          if (!ap.exists() || !ap.data().pendiente) return;          // ya cobrado desde otra pestaña
          const premio = ap.data().premio || 0, [crew, pj] = sc.cuenta.split('|'), r = pj ? N.ref('personajes', pj) : N.ref('inventarios', crew);
          const d = await t.get(r);
          if (premio && (d.exists() || !pj)) t.set(r, {monedas: {Oro: ((((d.data() || {}).monedas) || {}).Oro || 0) + premio}}, {merge: true});
          t.update(ap.ref, {pendiente: false, neto: premio - SCR_COST});
        });
      } catch (e) { delete sc.cobrando; return N.aviso('No se ha podido cobrar, vuelve a intentarlo: ' + e.message); }
      delete sc.cobrando;
    } else {
      const p = M.modo === 'practica' ? P(sc.pid) : null;
      if (p) p.balance += sc.prize;
      else { const g = ((st.practica || {}).asientos || []).find(a => a.id === sc.pid); if (g) g.balance += sc.prize; }
      st.scratchStats.won += sc.prize;
    }
    sc.done = true;
    if (!vivo) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* nada */ } return; }
    sctx.globalCompositeOperation = 'source-over'; sctx.clearRect(0, 0, 360, 200); renderScrGrid();
    const quien = sc.quien || (P(sc.pid) || {}).name, msg = $('#scrMsg');
    if (sc.prize) { msg.textContent = '¡Premio de ' + sc.prize + '!' + (quien ? ' · ' + quien : ''); sndWin(); } else { msg.textContent = 'Sin premio'; sndLose(); }
    update();
  }
  const scPt = e => { const r = scv.getBoundingClientRect(); return {x: (e.clientX - r.left) * 360 / r.width, y: (e.clientY - r.top) * 200 / r.height}; };
  function scratchLine(a, b) {
    sctx.globalCompositeOperation = 'destination-out'; sctx.lineWidth = 38; sctx.lineCap = 'round'; sctx.lineJoin = 'round';
    sctx.beginPath(); sctx.moveTo(a.x, a.y); sctx.lineTo(b.x, b.y); sctx.stroke(); sctx.beginPath(); sctx.arc(b.x, b.y, 19, 0, 7); sctx.fill();
  }
  function scrCheck() {
    const d = sctx.getImageData(0, 0, 360, 200).data; let clear = 0, tot = 0;
    for (let i = 3; i < d.length; i += 4 * 7) { tot++; if (d[i] < 40) clear++; }
    if (clear / tot > .55) scrReveal();
  }
  function premios() {
    $('#scrPrizes').innerHTML = 'Premios (3 iguales):<table>' + SCR_TABLE.slice().reverse().map(([pz, n]) => '<tr><td><b>' + pz + '</b></td><td>' + (n / 100).toFixed(2).replace('.', ',') + ' %</td><td>1 de cada ' + (10000 / n).toLocaleString('es-ES', {maximumFractionDigits: 1}) + '</td></tr>').join('') +
      '</table>Probabilidad total de premio: ' + (SCR_TABLE.reduce((a, t) => a + t[1], 0) / 100).toFixed(2).replace('.', ',') + ' %';
  }

  /* ---------- montaje ---------- */
  function salir() {
    if (!vivo) return;
    if (M) { M.bets = M.bets.filter(b => { if (M.modo === 'practica' && phase === 'betting') { const p = P(b.pid); if (p) p.balance += b.amt; return false; } return true; });
      if (M.modo === 'practica') { M.coinBets.forEach(b => { const p = P(b.pid); if (p && !flipping) p.balance += b.amt; }); M.coinBets = []; if (phase !== 'betting') resolve_silencioso(); }
      guardar(); }
    vivo = false;
    cancelAnimationFrame(raf);
    if (observador) observador.disconnect();
    window.removeEventListener('resize', alRedimensionar);
    document.removeEventListener('keydown', alTeclear);
    spinState = null;
  }
  /* si se cambia de pestaña a mitad de un giro de práctica, se devuelve lo apostado */
  function resolve_silencioso() { M.bets.forEach(b => { const p = P(b.pid); if (p) p.balance += b.amt; }); M.bets = []; phase = 'betting'; }

  function pintar() {
    salir();
    st = Object.assign({chip: 5, muted: false, scratch: null, scratchStats: {spent: 0, won: 0, n: 0}, modo: 'practica'}, leer());
    if (st.scratch) delete st.scratch.cobrando;
    const cargado = ['inventarios', 'personajes', 'apuestas'].every(c => N.S.listas.has(c));
    if (!cargado) { $app.innerHTML = '<h1 class="titulo-pag">Casino</h1><p class="vacio">Cargando…</p>'; return; }
    $app.innerHTML = '<h1 class="titulo-pag">Casino</h1><div class="raiz casino">' + N.barraSesion(true) + PLANTILLA + '</div>';
    raiz = $app.querySelector('.raiz'); vivo = true; phase = 'betting'; flipping = false; ocupado = false; congelado = new Map(); coinAngle = 0;
    N.accionesSesion(raiz);
    const quiere = st.modo === 'oro' && N.S.editor ? 'oro' : 'practica';
    M = null; sentar(quiere); M.chip = st.chip;

    board = $('#board'); cv = $('#wheel'); ctx = cv.getContext('2d'); scv = $('#scrcv'); sctx = scv.getContext('2d');
    S = Math.round(440 * Math.min(window.devicePixelRatio || 1, 2)); cv.width = cv.height = S; R = S / 2; CX = S / 2; STEP = 2 * Math.PI / 37; wheelImg = buildWheel();
    ballVisible = false; spinState = null;

    todos('[data-modo]').forEach(b => { b.onclick = () => {
      if (!libre() || flipping || b.dataset.modo === M.modo) return;
      if (b.dataset.modo === 'oro' && !N.S.editor) return N.aviso('Inicia sesión para jugar con oro.');
      M.coinBets.forEach(x => { if (M.modo === 'practica') P(x.pid).balance += x.amt; }); M.coinBets = [];
      for (let i = M.bets.length - 1; i >= 0; i--) quitar(M.bets, i);
      guardar(); st.modo = b.dataset.modo; const chip = M.chip; M = null; sentar(st.modo); M.chip = chip;
      $('#log').innerHTML = ''; $('#coinLog').innerHTML = ''; renderAlta(); renderCoin(); update();
    }; });
    todos('.amtin').forEach(i => {
      i.addEventListener('input', e => setAmount(e.target.value));
      i.addEventListener('blur', () => { i.value = M.chip; });
      i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
    });
    todos('.allin').forEach(b => { b.onclick = () => { const p = P(activo); if (p && saldo(p) > 0) { setAmount(saldo(p)); N.aviso(p.name + ': apuestas ' + saldo(p) + ' ' + unidad()); } else N.aviso('Sin saldo disponible'); }; });
    $('#spinBtn').onclick = spin; $('#undoBtn').onclick = undo; $('#clearBtn').onclick = clearMine; $('#repeatBtn').onclick = repeatLast;
    $('#muteBtn').textContent = st.muted ? '🔇' : '🔊';
    $('#muteBtn').onclick = () => { st.muted = !st.muted; $('#muteBtn').textContent = st.muted ? '🔇' : '🔊'; guardar(); };
    $('#resetBtn').onclick = reiniciar;
    $('#coinBtn').onclick = flipCoin; $('#betC').onclick = () => coinBet(0); $('#betX').onclick = () => coinBet(1); $('#coinUndo').onclick = coinClear;
    $('.stage').addEventListener('click', flipCoin);
    scv.addEventListener('pointerdown', e => { if (!scrPending() || !scrMio()) return; scratching = true; scv.setPointerCapture(e.pointerId); lastPt = scPt(e); scratchLine(lastPt, lastPt); });
    scv.addEventListener('pointermove', e => {
      if (!scratching) return;
      const q = scPt(e); scratchLine(lastPt, q); lastPt = q;
      if (++scMoves % 3 === 0) beep(180 + randInt(120), .03, 'sawtooth', .012);
      if (scMoves % 10 === 0) scrCheck();
    });
    ['pointerup', 'pointercancel'].forEach(ev => scv.addEventListener(ev, () => { if (scratching) { scratching = false; scrCheck(); } }));
    $('#scrBuy').onclick = scrBuy; $('#scrAll').onclick = scrReveal;

    alTeclear = e => {
      if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
      if (e.code === 'Space') { e.preventDefault(); spin(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
    };
    document.addEventListener('keydown', alTeclear);
    let ancho = 0;
    const encajar = () => {
      if (!vivo) return;
      const w = $('.tablewrap').clientWidth, v = w < 640;
      if (v !== vertical || !board.children.length) { vertical = v; buildBoard(); }
      ancho = board.offsetWidth; buildCorners();
    };
    alRedimensionar = () => encajar();
    window.addEventListener('resize', alRedimensionar);
    vertical = $('.tablewrap').clientWidth < 640; buildBoard();
    if (window.ResizeObserver) { observador = new ResizeObserver(() => { if (board.offsetWidth !== ancho) encajar(); }); observador.observe($('.tablewrap')); }

    renderAlta(); renderChips(); premios(); scrReset(); renderCoin(); renderApuestas();
    encajar(); update();
    raf = requestAnimationFrame(loop);
  }

  function actualizar() {
    if (!vivo) { if (['inventarios', 'personajes', 'apuestas'].every(c => N.S.listas.has(c))) pintar(); return; }
    if (M.modo === 'oro') { asientos = asientos.filter(a => cuentaValida(a.cuenta)); if (!P(activo)) activo = asientos.length ? asientos[0].id : null; renderCuentas(); }
    renderApuestas();
    if (phase === 'betting' && !flipping) update();
  }

  return {pintar, actualizar, salir};
}

return {vista, SCR_TABLE, SCR_COST};
})();
