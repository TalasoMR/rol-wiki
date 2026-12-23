/* Pestaña «Apuntes»: documentos con edición colaborativa en tiempo real (Tiptap + Yjs sobre Firestore).
   Colecciones: apuntes/{id} (título, carpeta, estado Yjs compactado, texto en Markdown y huella),
   apuntes/{id}/cambios (actualizaciones Yjs sin compactar), apuntes/{id}/versiones (historial),
   apuntes/{id}/presencia (cursores de los demás) y apuntes_carpetas/{id}. Lo abre editables.js, que le pasa la conexión en «N». */
window.Apuntes = (function () {
'use strict';
const AE = () => window.ApuntesEditor;
const COLORES = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#0aa5a5', '#c2185b', '#7a8b00'];
const FLUSH_MS = 2000, META_MS = 8000, COMPACTAR_DESDE = 20, VERSION_CADA = 10 * 60 * 1000, PRESENCIA_MS = 2000, LATIDO_MS = 12000, DIA = 'apuntes_escrituras_';
const LIMITE_AVISO = 9000;           // escrituras de este navegador en un día a partir de las cuales se avisa (el plan gratuito da 20.000 al día entre todos)
const $ = (s, r) => (r || document).querySelector(s);
const ahora = () => new Date().toISOString();
const fechaTxt = iso => { try { return new Date(iso).toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); } catch (e) { return ''; } };
const colorDe = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORES[h % COLORES.length]; };

let cargandoLib = null;
function cargarLibreria() {
  if (window.ApuntesEditor) return Promise.resolve();
  if (!cargandoLib) cargandoLib = new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'js/vendor/apuntes-editor.js'; s.onload = ok; s.onerror = () => { cargandoLib = null; mal(new Error('No se pudo cargar el editor')); };
    document.head.appendChild(s);
  });
  return cargandoLib;
}

/* ================= una sesión de edición de un documento ================= */
class Sesion {
  constructor(N, id, notificar) {
    this.N = N; this.F = N.F; this.db = N.db; this.id = id; this.notificar = notificar;
    this.editor = N.S.editor;
    const u = N.S.usuario;
    this.nombre = u ? (u.displayName || (u.email || '').split('@')[0] || 'Editor') : '';
    this.color = colorDe(this.nombre || 'x');
    this.ydoc = new (AE().Y.Doc)(); this.awareness = new (AE().Awareness)(this.ydoc);
    this.pendiente = null; this.vivo = true; this.cambiosVistos = 0; this.ultimaHuella = null; this.ultimaVersion = 0; this.editado = false;
    this.refParent = N.ref('apuntes', id);
    this.coleccion = sub => this.F.collection(this.db, 'apuntes', id, sub);
    this.temporizadores = {};
    this.cuota = false; this.escrituras = 0;
  }
  get clave() { return 'apuntes_pend_' + this.id; }
  get claveCache() { return 'apuntes_cache_' + this.id; }

  async abrir() {
    const {F} = this, Y = AE().Y;
    let estadoLeido = false;
    try {
      const snap = await F.getDoc(this.refParent);
      if (snap.exists() && snap.data().estado) { Y.applyUpdate(this.ydoc, AE().deB64(snap.data().estado), 'remoto'); estadoLeido = true; }
      this.meta = snap.exists() ? snap.data() : {};
    } catch (e) { this.errorLectura(e); }
    if (!estadoLeido) {      // sin conexión o sin cupo de lecturas: lo último guardado en este navegador
      try { const c = localStorage.getItem(this.claveCache); if (c) Y.applyUpdate(this.ydoc, AE().deB64(c), 'remoto'); } catch (e) { /* sin almacenamiento */ }
    }
    try {                    // lo que no llegó a subirse en una sesión anterior
      const p = localStorage.getItem(this.clave);
      if (p && this.editor) { const u = AE().deB64(p); Y.applyUpdate(this.ydoc, u, 'remoto'); this.pendiente = u; this.programarFlush(500); this.aviso('Se están subiendo cambios que habías hecho sin conexión.'); }
    } catch (e) { /* sin almacenamiento */ }
    this.ultimaHuella = (this.meta && this.meta.huella) || null;
    this.dejarCambios = F.onSnapshot(this.coleccion('cambios'), snap => {
      let nuevos = 0;
      snap.docChanges().forEach(c => { if (c.type === 'added') { try { Y.applyUpdate(this.ydoc, AE().deB64(c.doc.data().u), 'remoto'); } catch (e) { console.warn(e); } nuevos++; } });
      this.cambiosVistos = snap.size;
      if (this.editor && snap.size >= COMPACTAR_DESDE) this.compactar();
      this.guardarCache();
    }, e => this.errorLectura(e));
    if (this.editor) {
      this.ydoc.on('update', (u, origen) => {
        if (origen === 'remoto') return;
        this.pendiente = this.pendiente ? Y.mergeUpdates([this.pendiente, u]) : u;
        this.editado = true;
        try { localStorage.setItem(this.clave, AE().b64(this.pendiente)); } catch (e) { /* sin almacenamiento */ }
        this.programarFlush(); this.programarMeta();
      });
      try {
        const v = await F.getDocs(F.query(this.coleccion('versiones'), F.orderBy('fecha', 'desc'), F.limit(1)));
        this.ultimaVersion = v.empty ? 0 : new Date(v.docs[0].data().fecha).getTime();
      } catch (e) { /* sin historial */ }
      this.iniciarPresencia();
      this.alVolver = () => { if (navigator.onLine && this.pendiente) this.flush(); };
      addEventListener('online', this.alVolver);
      this.alOcultar = () => { if (document.hidden) { this.flush(); this.guardarMeta(); } };
      document.addEventListener('visibilitychange', this.alOcultar);
    }
  }
  guardarCache() {
    try {
      localStorage.setItem(this.claveCache, AE().b64(AE().Y.encodeStateAsUpdate(this.ydoc)));
      const ids = JSON.parse(localStorage.getItem('apuntes_cache_orden') || '[]').filter(x => x !== this.id); ids.unshift(this.id);
      for (const viejo of ids.splice(6)) localStorage.removeItem('apuntes_cache_' + viejo);
      localStorage.setItem('apuntes_cache_orden', JSON.stringify(ids));
    } catch (e) { /* sin almacenamiento o lleno */ }
  }
  aviso(t, mal) { this.notificar && this.notificar(t, mal); }
  errorLectura(e) {
    console.warn(e);
    if (e && e.code === 'resource-exhausted') this.aviso('No se pueden leer los apuntes ahora: se ha alcanzado el límite diario gratuito de la base de datos. Se muestra la última copia guardada en este navegador.', true);
    else if (e && e.code !== 'permission-denied') this.aviso('No se pudo leer: ' + (e.code || e.message), true);
  }

  /* ---- subida agrupada ---- */
  programarFlush(ms) { clearTimeout(this.temporizadores.flush); this.temporizadores.flush = setTimeout(() => this.flush(), ms || FLUSH_MS); }
  contarEscritura() {
    try {
      const k = DIA + new Date().toISOString().slice(0, 10), n = (+localStorage.getItem(k) || 0) + 1;
      localStorage.setItem(k, n);
      if (n === LIMITE_AVISO) this.aviso('Este navegador ya ha hecho ' + LIMITE_AVISO + ' escrituras hoy. El plan gratuito permite 20.000 al día entre todos: si se agota, lo que escribas se guardará aquí y se subirá después.', true);
    } catch (e) { /* sin almacenamiento */ }
  }
  esCuota(e) { return e && (e.code === 'resource-exhausted' || /quota/i.test(e.message || '')); }
  falloEscritura(e) {
    if (this.esCuota(e)) {
      this.cuota = true;
      this.aviso('Se ha alcanzado el límite diario gratuito de la base de datos. Lo que escribes se guarda en este navegador y se subirá en cuanto se pueda (se reintenta solo).', true);
      clearTimeout(this.temporizadores.reintento); this.temporizadores.reintento = setTimeout(() => this.flush(), 60000);
    } else if (e && e.code === 'permission-denied') this.aviso('Tu cuenta no tiene permiso para editar.', true);
    else { console.warn(e); clearTimeout(this.temporizadores.reintento); this.temporizadores.reintento = setTimeout(() => this.flush(), 15000); }
  }
  async flush() {
    if (!this.pendiente || !this.editor || this.enviando) return;
    const u = this.pendiente; this.pendiente = null; this.enviando = true;
    try {
      this.contarEscritura();
      await this.F.setDoc(this.F.doc(this.coleccion('cambios')), {u: AE().b64(u), autor: this.nombre, t: Date.now()});
      if (this.cuota) { this.cuota = false; this.aviso('Todo subido de nuevo.'); }
      if (!this.pendiente) { try { localStorage.removeItem(this.clave); } catch (e) { /* nada */ } }
      this.estadoGuardado && this.estadoGuardado('Guardado');
    } catch (e) {
      this.pendiente = this.pendiente ? AE().Y.mergeUpdates([u, this.pendiente]) : u;
      this.estadoGuardado && this.estadoGuardado(this.cuota || this.esCuota(e) ? 'Sin cupo: guardado solo en este navegador' : 'Sin conexión: guardado en este navegador');
      this.falloEscritura(e);
    } finally { this.enviando = false; }
    if (this.pendiente && !this.cuota) this.programarFlush();
  }
  /* texto en Markdown, huella y autores del documento: lo que lee /actualizar-wiki y el buscador */
  programarMeta() { clearTimeout(this.temporizadores.meta); this.temporizadores.meta = setTimeout(() => this.guardarMeta(), META_MS); }
  async guardarMeta(forzar) {
    if (!this.editor || !this.editado) return;
    clearTimeout(this.temporizadores.meta);
    const json = AE().jsonDeDoc(this.ydoc), md = AE().aMarkdown(json), huella = await AE().huella(md);
    if (huella === this.ultimaHuella && !forzar) return;
    this.ultimaHuella = huella;
    try {
      this.contarEscritura();
      await this.F.updateDoc(this.refParent, {md, texto: AE().aTexto(json), huella, actualizado: ahora(), autor: this.nombre, autores: this.F.arrayUnion(this.nombre)});
      await this.versionSiToca();
    } catch (e) { this.ultimaHuella = null; this.falloEscritura(e); }
  }
  /* ---- historial ---- */
  async versionSiToca(forzar, etiqueta) {
    if (!this.editor) return;
    if (!forzar && Date.now() - this.ultimaVersion < VERSION_CADA) return;
    const json = AE().jsonDeDoc(this.ydoc), snap = await this.F.getDoc(this.refParent), autores = (snap.exists() && snap.data().autores) || [];
    this.ultimaVersion = Date.now();
    this.contarEscritura();
    await this.F.setDoc(this.F.doc(this.coleccion('versiones')), {estado: AE().b64(AE().Y.encodeStateAsUpdate(this.ydoc)), md: AE().aMarkdown(json), autor: this.nombre, autores,
      fecha: ahora(), etiqueta: etiqueta || ''});
    this.contarEscritura();
    await this.F.updateDoc(this.refParent, {autores: []});
  }
  /* sustituye el contenido por el de otra versión (con la actual guardada antes en el historial) */
  async restaurar(estadoB64) {
    await this.guardarMeta(true); await this.versionSiToca(true, 'Antes de restaurar');
    const Y = AE().Y, tmp = new Y.Doc(); Y.applyUpdate(tmp, AE().deB64(estadoB64));
    const dest = this.ydoc.getXmlFragment(AE().CAMPO), orig = tmp.getXmlFragment(AE().CAMPO);
    this.editado = true;
    this.ydoc.transact(() => { dest.delete(0, dest.length); dest.insert(0, orig.toArray().map(x => x.clone())); });
    await this.flush(); await this.guardarMeta(true);
  }
  /* ---- compactación: junta los cambios sueltos en el estado del documento ---- */
  async compactar() {
    if (this.compactando || this.cuota) return;
    this.compactando = true;
    try {
      const {F} = this, p = await F.getDoc(this.refParent);
      if (p.exists() && p.data().compactado && Date.now() - p.data().compactado < 20000) return;
      const todos = await F.getDocs(this.coleccion('cambios'));
      for (const d of todos.docs) AE().Y.applyUpdate(this.ydoc, AE().deB64(d.data().u), 'remoto');
      const lote = F.writeBatch(this.db);
      lote.update(this.refParent, {estado: AE().b64(AE().Y.encodeStateAsUpdate(this.ydoc)), compactado: Date.now()});
      todos.docs.forEach(d => lote.delete(d.ref));
      this.contarEscritura(); await lote.commit();
    } catch (e) { if (!this.esCuota(e)) console.warn(e); } finally { this.compactando = false; }
  }
  /* ---- cursores de los demás ---- */
  iniciarPresencia() {
    const {F} = this, aw = this.awareness, ref = F.doc(this.coleccion('presencia'), String(aw.clientID));
    this.refPresencia = ref;
    const enviar = () => {
      if (!this.vivo || document.hidden) return;
      const u = AE().encodeAwarenessUpdate(aw, [aw.clientID]);
      F.setDoc(ref, {a: AE().b64(u), nombre: this.nombre, t: Date.now()}).catch(() => {});
    };
    aw.on('update', ({added, updated}, origen) => {
      if (origen === 'remoto' || ![...added, ...updated].includes(aw.clientID)) return;
      clearTimeout(this.temporizadores.pres); this.temporizadores.pres = setTimeout(enviar, PRESENCIA_MS);
    });
    this.latido = setInterval(() => { if (document.hasFocus()) enviar(); }, LATIDO_MS);
    this.dejarPresencia = F.onSnapshot(this.coleccion('presencia'), snap => {
      snap.docChanges().forEach(c => {
        if (c.doc.id === String(aw.clientID)) return;
        if (c.type === 'removed') { const cid = +c.doc.id; if (aw.getStates().has(cid)) AE().removeAwarenessStates(aw, [cid], 'remoto'); return; }
        const d = c.doc.data();
        if (Date.now() - d.t < 40000) try { AE().applyAwarenessUpdate(aw, AE().deB64(d.a), 'remoto'); } catch (e) { /* ignorado */ }
      });
    }, () => {});
  }
  quienes() { return [...this.awareness.getStates().entries()].filter(([c, s]) => c !== this.awareness.clientID && s.user).map(([, s]) => s.user); }

  async cerrar() {
    this.vivo = false;
    Object.values(this.temporizadores).forEach(clearTimeout); clearInterval(this.latido);
    if (this.alVolver) removeEventListener('online', this.alVolver);
    if (this.alOcultar) document.removeEventListener('visibilitychange', this.alOcultar);
    try { if (this.editor) { await this.flush(); await this.guardarMeta(); if (this.editado && Date.now() - this.ultimaVersion > 2 * 60 * 1000) await this.versionSiToca(true); } } catch (e) { /* se reintenta al volver */ }
    if (this.dejarCambios) this.dejarCambios(); if (this.dejarPresencia) this.dejarPresencia();
    if (this.refPresencia) this.F.deleteDoc(this.refPresencia).catch(() => {});
    this.awareness.destroy(); this.ydoc.destroy();
  }
}

/* ================= la vista ================= */
function vista($app, N) {
  const {F, S, esc} = N, W = () => window.Wiki;
  let sel = null, sesion = null, ed = null, buscador = null, filtro = '', verPapelera = false, procesadas = null, cerrada = false, panelHistorial = null, avisoTxt = '', avisoMal = false;
  const datos = () => S.datos.apuntes || new Map(), carpetas = () => S.datos.apuntes_carpetas || new Map();
  const doc = id => datos().get(id);
  const norm = s => W().norm(s || '');
  const nuevoId = () => N.nuevoId();
  const orden = (a, b) => String(a).localeCompare(String(b), 'es', {numeric: true, sensitivity: 'base'});

  /* --- altura real de la cabecera de la web: la barra de formato se pega justo debajo, aunque la cabecera cambie de tamaño --- */
  const cab = document.querySelector('.cabecera'); let ro = null;
  const medirCab = () => { if (cab) document.documentElement.style.setProperty('--cab-h', Math.round(cab.getBoundingClientRect().height) + 'px'); };
  medirCab(); if (cab && window.ResizeObserver) { ro = new ResizeObserver(medirCab); ro.observe(cab); }
  addEventListener('resize', medirCab);
  const vv = window.visualViewport;
  /* en el móvil, con el teclado abierto, la barra se sube justo encima del teclado */
  function posBarra() {
    const bar = $('#ap-herr'), ph = $('#ap-herr-ph'); if (!bar || !ph) return;
    const h = bar.offsetHeight, movil = matchMedia('(max-width:820px)').matches;
    const teclado = !!(vv && movil && ed && ed.isFocused && innerHeight - vv.height > 120);
    if (teclado) { ph.style.height = h + 'px'; bar.classList.add('ap-flotante'); bar.style.top = Math.max(0, vv.offsetTop + vv.height - h) + 'px'; }
    else { bar.classList.remove('ap-flotante'); bar.style.top = ''; ph.style.height = '0'; }
    posBurbuja();
  }
  if (vv) { vv.addEventListener('resize', posBarra); vv.addEventListener('scroll', posBarra); }
  /* --- menú flotante junto a la selección --- */
  let burbuja = null;
  function crearBurbuja() {
    quitarBurbuja();
    burbuja = document.createElement('div'); burbuja.className = 'ap-burbuja'; burbuja.hidden = true;
    burbuja.innerHTML = [['negrita', '<b>N</b>', 'Negrita'], ['cursiva', '<i>C</i>', 'Cursiva'], ['h2', 'H2', 'Título'], ['lista', '•', 'Lista'], ['enlace', '🔗', 'Enlace']]
      .map(([k, t, ti]) => '<button type="button" data-h="' + k + '" title="' + ti + '">' + t + '</button>').join('');
    burbuja.addEventListener('pointerdown', ev => { ev.preventDefault(); const b = ev.target.closest('[data-h]'); if (b) herramienta(b.dataset.h); });
    document.body.appendChild(burbuja);
  }
  function quitarBurbuja() { if (burbuja) { burbuja.remove(); burbuja = null; } }
  function posBurbuja() {
    if (!burbuja) return;
    if (!ed || !S.editor || ed.state.selection.empty || !ed.isFocused) { burbuja.hidden = true; return; }
    const {from, to} = ed.state.selection, a = ed.view.coordsAtPos(from), b = ed.view.coordsAtPos(to);
    burbuja.hidden = false;
    const w = burbuja.offsetWidth, h = burbuja.offsetHeight, tactil = matchMedia('(pointer:coarse)').matches;
    const tope = (cab ? cab.getBoundingClientRect().height : 0) + ($('#ap-herr') ? $('#ap-herr').offsetHeight : 0);
    const centro = a.top === b.top ? (a.left + b.right) / 2 : a.left + 40;
    let y = tactil ? b.bottom + 36 : a.top - h - 8;
    if (!tactil && y < tope + 4) y = b.bottom + 8;
    const alto = vv ? vv.offsetTop + vv.height : innerHeight, barra = $('#ap-herr');
    if (tactil && barra && barra.classList.contains('ap-flotante') && y + h > barra.getBoundingClientRect().top - 4) y = a.top - h - 8;   // no tapar la barra que sube con el teclado
    y = Math.min(y, alto - h - 8);
    burbuja.style.left = Math.max(4, Math.min(centro - w / 2, innerWidth - w - 4)) + 'px'; burbuja.style.top = Math.max(tope + 2, y) + 'px';
    const act = {negrita: ed.isActive('bold'), cursiva: ed.isActive('italic'), h2: ed.isActive('heading', {level: 2}), lista: ed.isActive('bulletList'), enlace: ed.isActive('link')};
    burbuja.querySelectorAll('[data-h]').forEach(x => x.classList.toggle('on', !!act[x.dataset.h]));
  }
  addEventListener('scroll', () => posBurbuja(), true);

  /* --- la wiki: cuándo se actualizó y qué documentos esperan --- */
  const pendiente = (id, d) => !d.papelera && procesadas && (procesadas[id] !== d.huella) && ((d.texto || '').trim().length > 0 || procesadas[id] !== undefined);
  fetch('data/apuntes_procesados.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { procesadas = j || {}; if (!cerrada) pintarBanner(); pintarLista(); });
  function pintarBanner() {
    const el = $('#ap-wiki'); if (!el) return;
    const meta = W().D.meta || {}, f = meta.actualizado ? new Date(meta.actualizado + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'long', year: 'numeric'}) : '—';
    const pend = procesadas ? [...datos()].filter(([id, d]) => pendiente(id, d)) : [];
    el.innerHTML = 'Última actualización de la wiki: <b>' + esc(f) + '</b> · ' + (procesadas === null ? 'comprobando…' : pend.length
      ? '<b class="ap-pend">' + pend.length + (pend.length === 1 ? ' documento tiene' : ' documentos tienen') + ' cambios sin procesar</b> (' + pend.map(([id, d]) => '<a href="#/apuntes/' + id + '">' + esc(d.titulo || 'Sin título') + '</a>').join(', ') + '). Toca lanzar <code>/actualizar-wiki</code>.'
      : 'no hay cambios pendientes de procesar.');
  }

  /* --- esqueleto --- */
  function pintar() {
    $app.classList.add('ancho');
    $app.innerHTML = N.barraSesion(false) +
      '<div class="ap"><p class="ap-wiki" id="ap-wiki"></p><div id="ap-aviso" class="ap-aviso" hidden></div>' +
      '<div class="ap-cuerpo"><aside class="ap-lista" id="ap-lista"></aside><section class="ap-doc" id="ap-doc"></section></div></div>';
    N.accionesSesion($app);
    $app.querySelector('.ap').addEventListener('click', alClic);
    $app.querySelector('.ap').addEventListener('input', alEscribir);
    $app.querySelector('.ap').addEventListener('change', alCambiar);
    $app.querySelector('.ap').classList.toggle('ap-lista-visible', !sel);
    pintarBanner(); pintarLista(); pintarDoc(true);
    if (!sel) { const id = (location.hash.match(/^#\/apuntes\/([\w-]+)/) || [])[1]; if (id) abrirDoc(id, true); }
  }
  function actualizar() {
    if (cerrada || !$('#ap-lista')) return;
    pintarBanner(); pintarLista();
    const d = sel && doc(sel);
    if (sel && !d && ed) { sel = null; cerrarSesion(); pintarDoc(true); return; }
    if (d) {
      const t = $('#ap-titulo'); if (t && document.activeElement !== t && t.value !== (d.titulo || '')) t.value = d.titulo || '';
      const c = $('#ap-carpeta'); if (c && document.activeElement !== c) c.value = d.carpeta || '';
      const bp = $('#ap-papelera-aviso'); if (bp) bp.hidden = !d.papelera;
    }
  }
  function mostrarAviso(t, mal) {
    avisoTxt = t; avisoMal = !!mal;
    const el = $('#ap-aviso'); if (!el) return;
    el.hidden = !t; el.textContent = t || ''; el.classList.toggle('mal', !!mal);
  }

  /* --- lista de documentos --- */
  function itemDoc(id, d) {
    const p = pendiente(id, d);
    return '<button type="button" class="ap-item' + (id === sel ? ' on' : '') + '" data-doc="' + id + '"><span class="t">' + esc(d.titulo || 'Sin título') + '</span>' +
      (p ? '<i class="ap-punto" title="Cambios sin procesar en la wiki"></i>' : '') + '<small>' + (d.actualizado ? fechaTxt(d.actualizado) : '') + '</small></button>';
  }
  function pintarLista() {
    const cont = $('#ap-lista'); if (!cont) return;
    const edit = S.editor, activos = [...datos()].filter(([, d]) => !d.papelera), papelera = [...datos()].filter(([, d]) => d.papelera);
    let h = '<div class="ap-herr">' + (edit ? '<button class="btn" data-a="nuevo-doc">＋ Documento</button><button class="btn sec" data-a="nueva-carpeta">＋ Carpeta</button>' +
      '<label class="btn sec" title="Importar archivos Markdown o de texto">⬆ Importar<input type="file" accept=".md,.txt,.json,text/markdown,text/plain,application/json" multiple data-a="importar-apuntes" hidden></label>' : '') + '</div>' +
      '<input type="search" id="ap-buscar" class="ap-buscar" placeholder="Buscar en los apuntes…" value="' + esc(filtro) + '">';
    if (filtro.trim()) {
      const q = norm(filtro), res = [];
      for (const [id, d] of activos) {
        const t = norm(d.titulo), x = norm(d.texto), it = t.indexOf(q), ix = x.indexOf(q);
        if (it < 0 && ix < 0) continue;
        let frag = '';
        if (ix >= 0) { const base = d.texto || ''; frag = '…' + esc(base.slice(Math.max(0, ix - 40), ix)) + '<mark>' + esc(base.slice(ix, ix + q.length)) + '</mark>' + esc(base.slice(ix + q.length, ix + q.length + 80)) + '…'; }
        res.push('<button type="button" class="ap-item res" data-doc="' + id + '"><span class="t">' + esc(d.titulo || 'Sin título') + '</span><small>' + frag + '</small></button>');
      }
      h += '<div class="ap-res">' + (res.join('') || '<p class="vacio">Nada encontrado.</p>') + '</div>';
    } else {
      const ids = new Set(carpetas().keys());
      const grupos = [...carpetas()].sort((a, b) => (a[1].orden || 0) - (b[1].orden || 0) || orden(a[1].nombre, b[1].nombre)).map(([id, c]) => [id, c.nombre]);
      grupos.push(['', 'Sin carpeta']);
      for (const [cid, nombre] of grupos) {
        const ds = activos.filter(([, d]) => (ids.has(d.carpeta) ? d.carpeta : '') === cid).sort((a, b) => orden(a[1].titulo, b[1].titulo));
        if (!ds.length && !cid) continue;
        h += '<details class="ap-carpeta" open data-c="' + cid + '"><summary><span>📁 ' + esc(nombre) + '</span>' + (cid && edit ? '<span class="ap-acc">' +
          '<button type="button" data-a="doc-en" data-c="' + cid + '" title="Nuevo documento aquí">＋</button><button type="button" data-a="ren-carpeta" data-c="' + cid + '" title="Renombrar">✎</button><button type="button" data-a="borrar-carpeta" data-c="' + cid + '" title="Borrar carpeta">🗑</button></span>' : '') + '</summary>' +
          (ds.map(([id, d]) => itemDoc(id, d)).join('') || '<p class="vacio">Vacía</p>') + '</details>';
      }
      if (edit || papelera.length) h += '<details class="ap-carpeta ap-pap"' + (verPapelera ? ' open' : '') + '><summary>🗑 Papelera (' + papelera.length + ')</summary>' +
        (papelera.sort((a, b) => orden(a[1].titulo, b[1].titulo)).map(([id, d]) => '<div class="ap-item pap"><span class="t">' + esc(d.titulo || 'Sin título') + '</span>' +
          (edit ? '<span class="ap-acc"><button type="button" data-a="restaurar-doc" data-id="' + id + '">Restaurar</button><button type="button" data-a="borrar-definitivo" data-id="' + id + '">Borrar</button></span>' : '') + '</div>').join('') || '<p class="vacio">Vacía</p>') + '</details>';
    }
    const pos = cont.scrollTop, foco = document.activeElement && document.activeElement.id === 'ap-buscar', cur = foco ? document.activeElement.selectionStart : 0;
    const abiertos = {}; cont.querySelectorAll('details[data-c]').forEach(x => { abiertos[x.dataset.c] = x.open; });
    cont.innerHTML = h;
    cont.querySelectorAll('details[data-c]').forEach(x => { if (x.dataset.c in abiertos) x.open = abiertos[x.dataset.c]; });
    cont.scrollTop = pos;
    if (foco) { const i = $('#ap-buscar'); i.focus(); i.setSelectionRange(cur, cur); }
  }

  /* --- documento --- */
  function pintarDoc(vacio) {
    const cont = $('#ap-doc'); if (!cont) return;
    const raiz = $('.ap'); if (raiz) raiz.classList.toggle('ap-lista-visible', !sel);
    if (!sel || !doc(sel)) { cont.innerHTML = '<p class="ap-vacio">Elige un documento de la lista' + (S.editor ? ' o crea uno nuevo' : '') + '.</p>'; return; }
    const d = doc(sel), edit = S.editor;
    const cs = [...carpetas()].sort((a, b) => orden(a[1].nombre, b[1].nombre));
    cont.innerHTML = '<div class="ap-cab"><button type="button" class="btn sec ap-volver" data-a="volver">← Documentos</button>' +
      '<input id="ap-titulo" class="ap-titulo" maxlength="120" value="' + esc(d.titulo || '') + '" ' + (edit ? '' : 'readonly') + ' placeholder="Título">' +
      '<span class="ap-estado" id="ap-estado"></span><span class="ap-quien" id="ap-quien"></span></div>' +
      '<div class="ap-papelera" id="ap-papelera-aviso" ' + (d.papelera ? '' : 'hidden') + '>Este documento está en la papelera.</div>' +
      '<div class="ap-menu">' +
      (edit ? '<select id="ap-carpeta" title="Mover a otra carpeta"><option value="">Sin carpeta</option>' + cs.map(([id, c]) => '<option value="' + id + '"' + (d.carpeta === id ? ' selected' : '') + '>' + esc(c.nombre) + '</option>').join('') + '</select>' : '') +
      (edit ? '' : '<button type="button" class="btn sec" data-a="buscar-doc" title="Buscar en el documento (Ctrl+F)">🔍 Buscar</button>') +
      '<button type="button" class="btn sec" data-a="historial">🕘 Historial</button>' +
      '<button type="button" class="btn sec" data-a="enlace" title="Copiar el enlace del documento">🔗 Enlace</button>' +
      '<button type="button" class="btn sec" data-a="bajar-md" title="Descargar en Markdown">⬇ .md</button>' +
      (edit ? '<button type="button" class="btn sec" data-a="a-papelera">🗑 Papelera</button>' : '') +
      (d.origen ? '<span class="ap-origen" title="' + esc(d.origen.archivo || '') + '">Origen: ' + esc(d.origen.tipo === 'notas.md' ? 'Google Docs (notas.md)' : d.origen.archivo || d.origen.tipo) + '</span>' : '') + '</div>' +
      (edit ? '<div id="ap-herr-ph"></div><div class="ap-herramientas" id="ap-herr">' +
        [['h1', 'H1', 'Título 1'], ['h2', 'H2', 'Título 2'], ['h3', 'H3', 'Título 3'], ['negrita', '<b>N</b>', 'Negrita'], ['cursiva', '<i>C</i>', 'Cursiva'], ['tachado', '<s>T</s>', 'Tachado'],
          ['lista', '•', 'Lista'], ['numerada', '1.', 'Lista numerada'], ['cita', '❝', 'Cita'], ['enlace', '🔗', 'Enlace'], ['linea', '―', 'Separador'], ['arroba', '@', 'Mencionar una ficha'], ['deshacer', '↶', 'Deshacer'], ['rehacer', '↷', 'Rehacer'], ['buscar', '🔍', 'Buscar en el documento (Ctrl+F)']]
          .map(([k, t, ti]) => '<button type="button" data-h="' + k + '" title="' + ti + '">' + t + '</button>').join('') + '</div>' : '<p class="ap-solo">Solo lectura: para editar hay que iniciar sesión con una cuenta de editor.</p>') +
      '<div class="ap-editor" id="ap-editor"><p class="cargando">Abriendo el documento…</p></div><div id="ap-historial"></div>';
    $('#ap-historial').hidden = true;
    montarEditor();
  }
  async function montarEditor() {
    const id = sel, dest = $('#ap-editor');
    try { await cargarLibreria(); } catch (e) { dest.innerHTML = '<p>No se pudo cargar el editor. Comprueba la conexión.</p>'; return; }
    if (cerrada || id !== sel) return;
    cerrarSesion();
    const s = new Sesion(N, id, mostrarAviso); sesion = s;
    s.estadoGuardado = t => { const e = $('#ap-estado'); if (e && sesion === s) e.textContent = t; };
    await s.abrir();
    if (cerrada || sesion !== s) { s.cerrar(); return; }
    dest.innerHTML = '';
    ed = AE().crearEditor({el: dest, ydoc: s.ydoc, awareness: s.awareness, usuario: {name: s.nombre || 'Anónimo', color: s.color}, editable: S.editor, buscar: buscarFichas, crear: crearFicha,
      alCambiar: () => { s.estadoGuardado('Guardando…'); }});
    ed.on('transaction', actualizarHerramientas);
    ed.on('selectionUpdate', () => { actualizarHerramientas(); posBurbuja(); });
    buscador = window.ApuntesBuscar.crear(ed, S.editor);
    if (S.editor) { crearBurbuja(); ed.on('blur', () => { setTimeout(() => { posBurbuja(); posBarra(); }, 50); }); ed.on('focus', () => { posBarra(); }); }
    s.awareness.on('change', pintarQuienes); pintarQuienes();
    if (avisoTxt) mostrarAviso(avisoTxt, avisoMal);
    sesion.estadoGuardado(S.editor ? 'Guardado' : '');
  }
  function pintarQuienes() {
    const el = $('#ap-quien'); if (!el || !sesion) return;
    const u = sesion.quienes();
    el.innerHTML = u.map(x => '<span class="ap-chip" style="background:' + x.color + '" title="' + esc(x.name) + ' está escribiendo">' + esc((x.name || '?').slice(0, 1).toUpperCase()) + '</span>').join('');
  }
  function cerrarSesion() {
    quitarBurbuja();
    if (buscador) { buscador.destruir(); buscador = null; }
    if (ed) { try { ed.destroy(); } catch (e) { /* ya cerrado */ } ed = null; }
    if (sesion) { sesion.cerrar().catch(() => {}); sesion = null; }
  }
  function buscarFichas(q) {
    const D = W().D.ent || {}, n = norm(q), r = [];
    for (const e of Object.values(D)) {
      const nom = norm(e.nombre.replace(/\(\?\)/g, '')); const alias = (e.alias || []).map(norm);
      const pos = nom.indexOf(n); const pa = alias.findIndex(a => a.includes(n));
      if (n && pos < 0 && pa < 0) continue;
      r.push([pos === 0 ? 0 : pos > 0 ? 1 : 2, e]);
      if (r.length > 400) break;
    }
    return r.sort((a, b) => a[0] - b[0] || a[1].nombre.length - b[1].nombre.length).slice(0, 8).map(([, e]) => ({id: e.id, nombre: e.nombre.replace(/\s*\(\?\)/, ''), tipo: e.tipo}));
  }
  /* --- crear una ficha nueva de la wiki desde una mención --- */
  const TIPOS_FICHA = [['personaje', 'Personaje'], ['ciudad', 'Ciudad'], ['reino', 'Reino'], ['pais', 'País'], ['tripulacion', 'Tripulación'], ['organizacion', 'Organización'], ['dios', 'Dios'], ['lugar', 'Lugar'], ['objeto', 'Objeto'], ['suceso', 'Suceso']];
  /* qué grupo puede tener cada tipo: reino (ciudades), organización (suborganizaciones), cualquiera, o ninguno */
  const PADRE = {personaje: 'cualquiera', ciudad: 'reino', reino: null, pais: null, tripulacion: null, organizacion: 'organizacion', dios: 'cualquiera', lugar: 'cualquiera', objeto: 'cualquiera', suceso: 'cualquiera'};
  function crearFicha(nombre) {
    return new Promise(ok => {
      const grupos = Object.values(W().D.ent || {}).filter(e => e.tipo === 'grupo' && e.ruta).sort((a, b) => a.ruta.join('›').localeCompare(b.ruta.join('›'), 'es'));
      const opciones = tipo => {
        const p = PADRE[tipo];
        const l = grupos.filter(g => p === 'reino' ? g.ruta[0] === 'Reinos' && g.ruta.length === 2 : p === 'organizacion' ? g.ruta[0] === 'Organizaciones' && g.ruta.length === 2 : true);
        return '<option value="">(ninguno)</option>' + l.map(g => '<option value="' + esc(g.id) + '">' + esc(g.ruta.join(' › ')) + '</option>').join('');
      };
      let hecha = null;
      const d = N.dialogo('<h2>Crear ficha nueva</h2><p class="ap-nota">Se creará ya enlazada a esta mención. La próxima vez que lances <code>/actualizar-wiki</code> se generará con esta clasificación.</p>' +
        '<label>Nombre<input name="nombre" maxlength="80" required value="' + esc(nombre) + '"></label>' +
        '<label>Tipo<select name="tipo">' + TIPOS_FICHA.map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('') + '</select></label>' +
        '<label id="ap-lg">Pertenece a <small id="ap-lg-ay"></small><select name="grupo"></select></label>' +
        '<label>Nota (opcional)<textarea name="nota" rows="3" maxlength="500" placeholder="Qué se sabe de ella, si quieres"></textarea></label>' +
        '<div class="botones"><button class="btn" type="submit">Crear ficha</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div>', form => {
        const nom = form.nombre.value.trim().replace(/\s+/g, ' ');
        if (nom.length < 2) return false;
        const g = form.grupo.value, ge = g && (W().D.ent || {})[g], id = 'n-' + N.nuevoId();
        N.escribir(F.setDoc(N.ref('fichas_wiki', id), {id, nombre: nom, tipo: form.tipo.value, grupoId: g || '', grupoNombre: ge ? ge.nombre : '', grupoRuta: ge && ge.ruta ? ge.ruta : [], nota: form.nota.value.trim(),
          doc: sel || '', autor: sesionNombre(), creado: ahora()}));
        hecha = {id, nombre: nom};
      });
      const sel_ = d.querySelector('[name=tipo]'), gr = d.querySelector('[name=grupo]'), lg = d.querySelector('#ap-lg');
      const ajustar = () => {
        const t = sel_.value, p = PADRE[t]; lg.hidden = p === null; gr.innerHTML = opciones(t);
        d.querySelector('#ap-lg-ay').textContent = t === 'ciudad' ? '(el reino)' : t === 'personaje' ? '(tripulación, organización, ciudad…)' : t === 'organizacion' ? '(la organización de la que es parte, si es una suborganización)' : '';
      };
      sel_.onchange = ajustar; ajustar();
      d.addEventListener('close', () => ok(hecha));
    });
  }
  function actualizarHerramientas() {
    const b = $('#ap-herr'); if (!b || !ed) return;
    const act = {h1: ed.isActive('heading', {level: 1}), h2: ed.isActive('heading', {level: 2}), h3: ed.isActive('heading', {level: 3}), negrita: ed.isActive('bold'), cursiva: ed.isActive('italic'),
      tachado: ed.isActive('strike'), lista: ed.isActive('bulletList'), numerada: ed.isActive('orderedList'), cita: ed.isActive('blockquote'), enlace: ed.isActive('link')};
    b.querySelectorAll('[data-h]').forEach(x => x.classList.toggle('on', !!act[x.dataset.h]));
  }
  function herramienta(k) {
    if (!ed || !S.editor) return;
    const c = ed.chain().focus();
    switch (k) {
      case 'h1': c.toggleHeading({level: 1}).run(); break; case 'h2': c.toggleHeading({level: 2}).run(); break; case 'h3': c.toggleHeading({level: 3}).run(); break;
      case 'negrita': c.toggleBold().run(); break; case 'cursiva': c.toggleItalic().run(); break; case 'tachado': c.toggleStrike().run(); break;
      case 'lista': c.toggleBulletList().run(); break; case 'numerada': c.toggleOrderedList().run(); break; case 'cita': c.toggleBlockquote().run(); break;
      case 'linea': c.setHorizontalRule().run(); break; case 'deshacer': c.undo().run(); break; case 'rehacer': c.redo().run(); break;
      case 'arroba': c.insertContent('@').run(); break;
      case 'enlace': {
        const prev = ed.getAttributes('link').href || '';
        const url = prompt('Dirección del enlace (déjala vacía para quitarlo):', prev);
        if (url === null) return;
        if (!url.trim()) c.extendMarkRange('link').unsetLink().run();
        else c.extendMarkRange('link').setLink({href: /^(https?:|mailto:|#)/.test(url.trim()) ? url.trim() : 'https://' + url.trim()}).run();
      }
    }
  }

  /* --- acciones --- */
  function abrirDoc(id, sinRuta) {
    if (!doc(id)) { if (!sinRuta) return; }
    sel = id; panelHistorial = null;
    history.replaceState(null, '', '#/apuntes/' + id);
    pintarLista(); pintarDoc();
  }
  function nuevoDoc(carpeta) {
    const id = nuevoId(), n = [...datos().values()].filter(d => !d.papelera).length;
    N.escribir(F.setDoc(N.ref('apuntes', id), {titulo: 'Documento nuevo', carpeta: carpeta || '', orden: n, papelera: false, md: '', texto: '', huella: '', creado: ahora(), actualizado: ahora(), autor: sesionNombre(), autores: []}));
    S.datos.apuntes.set(id, {titulo: 'Documento nuevo', carpeta: carpeta || '', papelera: false, texto: '', md: ''});
    abrirDoc(id);
    setTimeout(() => { const t = $('#ap-titulo'); if (t) { t.focus(); t.select(); } }, 80);
  }
  const sesionNombre = () => { const u = S.usuario; return u ? (u.displayName || (u.email || '').split('@')[0]) : ''; };
  async function borrarDefinitivo(id) {
    const d = doc(id); if (!d || !confirm('Borrar «' + (d.titulo || 'Sin título') + '» para siempre, con todo su historial? No se podrá recuperar (solo desde una copia de seguridad).')) return;
    try {
      for (const sub of ['cambios', 'versiones', 'presencia']) {
        const q = await F.getDocs(F.collection(N.db, 'apuntes', id, sub));
        for (let i = 0; i < q.docs.length; i += 400) { const l = F.writeBatch(N.db); q.docs.slice(i, i + 400).forEach(x => l.delete(x.ref)); await l.commit(); }
      }
      await F.deleteDoc(N.ref('apuntes', id));
      if (sel === id) { sel = null; cerrarSesion(); pintarDoc(); }
    } catch (e) { N.aviso('No se pudo borrar: ' + (e.code || e.message)); }
  }
  async function alClic(ev) {
    const doc_ = ev.target.closest('[data-doc]');
    if (doc_) { abrirDoc(doc_.dataset.doc); return; }
    const h = ev.target.closest('[data-h]');
    if (h && h.dataset.h === 'buscar') { if (buscador) buscador.abrir(false); return; }
    if (h) { herramienta(h.dataset.h); return; }
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'volver') { sel = null; history.replaceState(null, '', '#/apuntes'); cerrarSesion(); pintarLista(); pintarDoc(); }
    else if (a === 'buscar-doc') { if (buscador) buscador.abrir(false); }
    else if (a === 'nuevo-doc') nuevoDoc('');
    else if (a === 'doc-en') { ev.preventDefault(); nuevoDoc(b.dataset.c); }
    else if (a === 'nueva-carpeta') {
      const n = (prompt('Nombre de la carpeta:') || '').trim(); if (!n) return;
      N.escribir(F.setDoc(N.ref('apuntes_carpetas', nuevoId()), {nombre: n.slice(0, 80), orden: carpetas().size}));
    } else if (a === 'ren-carpeta') {
      ev.preventDefault(); const c = carpetas().get(b.dataset.c), n = (prompt('Nuevo nombre:', c.nombre) || '').trim();
      if (n) N.escribir(F.updateDoc(N.ref('apuntes_carpetas', b.dataset.c), {nombre: n.slice(0, 80)}));
    } else if (a === 'borrar-carpeta') {
      ev.preventDefault(); const c = carpetas().get(b.dataset.c), dentro = [...datos()].filter(([, d]) => d.carpeta === b.dataset.c);
      if (!confirm('Borrar la carpeta «' + c.nombre + '»?' + (dentro.length ? ' Sus ' + dentro.length + ' documentos pasan a «Sin carpeta» (no se borran).' : ''))) return;
      const l = F.writeBatch(N.db); dentro.forEach(([id]) => l.update(N.ref('apuntes', id), {carpeta: ''})); l.delete(N.ref('apuntes_carpetas', b.dataset.c)); N.escribir(l.commit());
    } else if (a === 'a-papelera') {
      const d = doc(sel); if (!d || !confirm('¿Mover «' + (d.titulo || 'Sin título') + '» a la papelera? Se puede restaurar desde ahí.')) return;
      N.escribir(F.updateDoc(N.ref('apuntes', sel), {papelera: true, borrado: {por: sesionNombre(), fecha: ahora()}}));
      sel = null; cerrarSesion(); history.replaceState(null, '', '#/apuntes'); verPapelera = true; pintarLista(); pintarDoc();
    } else if (a === 'restaurar-doc') N.escribir(F.updateDoc(N.ref('apuntes', b.dataset.id), {papelera: false, borrado: F.deleteField()}));
    else if (a === 'borrar-definitivo') borrarDefinitivo(b.dataset.id);
    else if (a === 'enlace') { const url = location.href.split('#')[0] + '#/apuntes/' + sel; try { await navigator.clipboard.writeText(url); N.aviso('Enlace copiado.'); } catch (e) { prompt('Copia el enlace:', url); } }
    else if (a === 'bajar-md') {
      const d = doc(sel), md = sesion && ed ? AE().aMarkdown(AE().jsonDeDoc(sesion.ydoc)) : (d.md || '');
      const x = document.createElement('a'); x.href = URL.createObjectURL(new Blob([md], {type: 'text/markdown'})); x.download = (d.titulo || 'apuntes').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') + '.md'; x.click(); setTimeout(() => URL.revokeObjectURL(x.href), 1000);
    } else if (a === 'historial') abrirHistorial();
    else if (a === 'cerrar-historial') { $('#ap-historial').hidden = true; $('#ap-editor').hidden = false; const hr = $('#ap-herr'); if (hr) hr.hidden = false; }
    else if (a === 'guardar-version') {
      const et = prompt('Nombre para esta versión (opcional):', ''); if (et === null || !sesion) return;
      try { await sesion.flush(); await sesion.guardarMeta(true); await sesion.versionSiToca(true, et.trim().slice(0, 80)); N.aviso('Versión guardada.'); abrirHistorial(); } catch (e) { N.aviso('No se pudo guardar la versión: ' + (e.code || e.message)); }
    } else if (a === 'ver-version') verVersion(b.dataset.v);
    else if (a === 'restaurar-version') restaurarVersion(b.dataset.v);
  }
  function alEscribir(ev) {
    if (ev.target.id === 'ap-buscar') { filtro = ev.target.value; pintarLista(); }
  }
  function alCambiar(ev) {
    const t = ev.target;
    if (t.id === 'ap-titulo' && S.editor && sel) { const v = t.value.trim().slice(0, 120) || 'Sin título'; if (v !== (doc(sel) || {}).titulo) N.escribir(F.updateDoc(N.ref('apuntes', sel), {titulo: v, actualizado: ahora()})); }
    else if (t.id === 'ap-carpeta' && S.editor && sel) N.escribir(F.updateDoc(N.ref('apuntes', sel), {carpeta: t.value}));
    else if (t.dataset.a === 'importar-apuntes') { importar([...t.files]); t.value = ''; }
  }

  /* --- historial --- */
  let versiones = [], cacheVer = new Map();
  async function abrirHistorial() {
    const cont = $('#ap-historial'), id = sel; if (!cont) return;
    if (buscador) buscador.cerrar();
    cont.hidden = false; $('#ap-editor').hidden = true; const hr = $('#ap-herr'); if (hr) hr.hidden = true;
    cont.innerHTML = '<p class="cargando">Cargando el historial…</p>';
    try {
      const q = await F.getDocs(F.query(F.collection(N.db, 'apuntes', id, 'versiones'), F.orderBy('fecha', 'desc'), F.limit(60)));
      versiones = q.docs.map(d => ({id: d.id, ...d.data()}));
    } catch (e) { cont.innerHTML = '<p>No se pudo cargar el historial (' + esc(e.code || e.message) + ').</p>'; return; }
    if (id !== sel) return;
    cont.innerHTML = '<div class="ap-hist"><div class="ap-hist-lista"><div class="ap-hist-cab"><button type="button" class="btn sec" data-a="cerrar-historial">← Volver al texto</button>' +
      (S.editor ? '<button type="button" class="btn" data-a="guardar-version">＋ Guardar versión</button>' : '') + '</div>' +
      (versiones.map(v => '<button type="button" class="ap-ver" data-a="ver-version" data-v="' + v.id + '"><b>' + esc(fechaTxt(v.fecha)) + '</b>' + (v.etiqueta ? ' · ' + esc(v.etiqueta) : '') +
        '<small>' + esc([v.autor].concat((v.autores || []).filter(x => x !== v.autor)).filter(Boolean).join(', ')) + '</small></button>').join('') || '<p class="vacio">Aún no hay versiones. Se guardan solas mientras se escribe.</p>') +
      '</div><div class="ap-hist-vista" id="ap-hist-vista"><p class="vacio">Elige una versión para ver qué cambió.</p></div></div>';
  }
  function verVersion(vid) {
    const i = versiones.findIndex(v => v.id === vid), v = versiones[i], ant = versiones[i + 1], dest = $('#ap-hist-vista');
    document.querySelectorAll('.ap-ver').forEach(x => x.classList.toggle('on', x.dataset.v === vid));
    const dif = AE().diffLineas(ant ? ant.md || '' : '', v.md || '');
    const cambios = dif.filter(x => x.t !== '=' && x.s.trim()).length;
    dest.innerHTML = '<div class="ap-hist-cab"><b>' + esc(fechaTxt(v.fecha)) + '</b> · ' + esc([v.autor].concat((v.autores || []).filter(x => x !== v.autor)).filter(Boolean).join(', ')) +
      (S.editor ? ' <button type="button" class="btn" data-a="restaurar-version" data-v="' + vid + '">↺ Restaurar esta versión</button>' : '') + '</div>' +
      '<p class="ap-nota">' + (ant ? 'Cambios respecto a la versión anterior (' + cambios + ' líneas):' : 'Primera versión guardada:') + ' <span class="ap-mas">añadido</span> <span class="ap-menos">quitado</span></p>' +
      '<div class="ap-diff">' + dif.map(x => x.t === '=' ? (x.s.trim() ? '<p class="ig">' + esc(x.s) + '</p>' : '') : '<p class="' + (x.t === '+' ? 'mas' : 'menos') + '">' + (x.s.trim() ? esc(x.s) : '¶') + '</p>').join('') + '</div>';
  }
  async function restaurarVersion(vid) {
    const v = versiones.find(x => x.id === vid);
    if (!v || !sesion || !confirm('¿Restaurar la versión del ' + fechaTxt(v.fecha) + '? El texto actual se guarda antes en el historial.')) return;
    try { await sesion.restaurar(v.estado); N.aviso('Versión restaurada.'); $('#ap-historial').hidden = true; $('#ap-editor').hidden = false; const hr = $('#ap-herr'); if (hr) hr.hidden = false; }
    catch (e) { N.aviso('No se pudo restaurar: ' + (e.code || e.message)); }
  }

  /* --- importar archivos Markdown / texto (con manifiesto.json de la importación inicial, conserva el origen) --- */
  async function importar(archivos) {
    if (!S.editor || !archivos.length) return;
    try { await cargarLibreria(); } catch (e) { return N.aviso('No se pudo cargar el editor.'); }
    const man = archivos.find(f => f.name === 'manifiesto.json'); let lista = [];
    if (man) {
      const m = JSON.parse(await man.text()), porNombre = Object.fromEntries(archivos.map(f => [f.name, f]));
      for (const x of m) if (porNombre[x.md]) lista.push({titulo: x.titulo, md: await porNombre[x.md].text(), origen: {tipo: x.tipo, archivo: x.archivo, huella: x.huella, importado: ahora()}, id: x.id, autor: x.autor});
      if (lista.length < m.length && !confirm('Faltan ' + (m.length - lista.length) + ' archivos del manifiesto. ¿Importar solo los que has elegido?')) return;
    } else for (const f of archivos) if (/\.(md|txt)$/i.test(f.name)) lista.push({titulo: f.name.replace(/\.\w+$/, '').replace(/_/g, ' '), md: await f.text(), origen: {tipo: 'archivo', archivo: f.name, importado: ahora()}});
    if (!lista.length) return N.aviso('Elige archivos .md o .txt (o el manifiesto.json de la importación).');
    let hechos = 0, saltados = 0;
    let cid = [...carpetas()].find(([, c]) => c.nombre === 'Apuntes importados');
    cid = cid ? cid[0] : null;
    if (!cid) { cid = nuevoId(); await F.setDoc(N.ref('apuntes_carpetas', cid), {nombre: 'Apuntes importados', orden: carpetas().size}); }
    for (const x of lista) {
      const id = x.id || nuevoId();
      if ([...datos()].some(([k, d]) => k === id || (d.origen && x.origen.huella && d.origen.huella === x.origen.huella))) { saltados++; continue; }
      const json = AE().mdAJson(x.md), md = AE().aMarkdown(json), huella = await AE().huella(md), estado = AE().estadoDeJson(json);
      const base = {titulo: x.titulo, carpeta: cid, orden: 0, papelera: false, estado, md, texto: AE().aTexto(json), huella, creado: ahora(), actualizado: ahora(), autor: x.autor || sesionNombre(), autores: [], origen: x.origen};
      await F.setDoc(N.ref('apuntes', id), base);
      await F.setDoc(F.doc(F.collection(N.db, 'apuntes', id, 'versiones')), {estado, md, autor: 'Importación', autores: [], fecha: ahora(), etiqueta: 'Importación inicial'});
      hechos++;
    }
    N.aviso('Importados ' + hechos + (saltados ? ' (' + saltados + ' ya estaban)' : '') + '.');
  }

  function salir() {
    cerrada = true; cerrarSesion();
    if (ro) ro.disconnect(); removeEventListener('resize', medirCab);
    if (vv) { vv.removeEventListener('resize', posBarra); vv.removeEventListener('scroll', posBarra); }
    $app.classList.remove('ancho');
    document.querySelectorAll('.ap-menciones').forEach(x => x.remove());
  }
  return {pintar, actualizar, salir};
}

return {vista, _Sesion: Sesion};
})();
