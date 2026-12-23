/* Firebase (mismo proyecto y sesión de Google que la wiki). Colección `reino`:
   documento `principal` {nombre, edificios{id:…}} y 25 documentos `t_X_Z` {h, t, d} con el terreno. */
import {aplicar, cuadra, apuntar} from './habitantes.js';
import {cortar, pegar, vacio, huella, idTrozo, trozoC, trozoV, N, V} from './mundo.js';

const VER = '13.5.1', CDN = 'https://www.gstatic.com/firebasejs/' + VER + '/';
let F = null, db = null, auth = null;
export const sesion = {usuario: null, editor: false, listo: false, error: ''};
const limpio = o => JSON.parse(JSON.stringify(o));
const ref = id => F.doc(db, 'reino', id);
const quien = () => sesion.usuario ? sesion.usuario.displayName || '' : '';

export async function iniciar(alCambiar) {
  const [a, au, fs] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
  F = Object.assign({}, au, fs);
  const app = a.initializeApp(window.FIREBASE_CONFIG);
  db = F.getFirestore(app); auth = F.getAuth(app);
  if (location.hostname === '127.0.0.1' && localStorage.getItem('emulador')) {     // solo para pruebas con el emulador
    F.connectFirestoreEmulator(db, '127.0.0.1', 8089);
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
  }
  F.onAuthStateChanged(auth, async u => {
    sesion.usuario = u; sesion.editor = false;
    if (u) {
      try { await F.getDocFromServer(F.doc(db, 'permisos', 'yo')); sesion.editor = true; }
      catch (e) { if (e.code !== 'permission-denied') sesion.error = e.code || e.message; }
    }
    sesion.listo = true;
    alCambiar();
  });
}
export const entrar = () => F.signInWithPopup(auth, new F.GoogleAuthProvider());
export const salir = () => F.signOut(auth);

/* escucha todo el reino: alRecibir(Map id -> datos) con solo los documentos que han cambiado */
export function escuchar(alRecibir, alFallar) {
  return F.onSnapshot(F.collection(db, 'reino'), s => {
    const cambios = new Map();
    for (const c of s.docChanges()) if (c.type !== 'removed') cambios.set(c.doc.id, c.doc.data());
    alRecibir(cambios, s.size, s.metadata.fromCache);
  }, alFallar);
}

/* el pueblo inicial se crea una sola vez (dos editores a la vez no se pisan) */
export const crearSiFalta = inicial => F.runTransaction(db, async t => {
  if ((await t.get(ref('principal'))).exists()) return false;
  for (const [id, d] of Object.entries(inicial.trozos)) t.set(ref(id), d);
  t.set(ref('principal'), {version: inicial.version, nombre: inicial.nombre, edificios: inicial.edificios, creado: Date.now(), editor: quien()});
  return true;
});

/* cambia el reino guardado por un inicial más nuevo. Sin `decision`, solo lo hace si nadie lo ha tocado */
export const renovar = (inicial, decision) => F.runTransaction(db, async t => {
  const p = await t.get(ref('principal'));
  if (!p.exists() || (p.data().version || 1) >= inicial.version) return 'al-dia';
  const trozos = {};
  for (const id of Object.keys(inicial.trozos)) { const s = await t.get(ref(id)); if (s.exists()) { const {h, t: suelo, d} = s.data(); trozos[id] = {h, t: suelo, d}; } }
  if (!decision && !(inicial.sustituye || []).includes(huella(trozos, p.data().edificios || {}))) return 'cambiado';
  if (decision === 'conservar') { t.set(ref('principal'), {version: inicial.version}, {merge: true}); return 'conservado'; }
  for (const [id, d] of Object.entries(inicial.trozos)) t.set(ref(id), d);
  t.set(ref('principal'), {version: inicial.version, nombre: inicial.nombre, edificios: inicial.edificios, creado: Date.now(), editor: quien()});
  return 'sustituido';
});

/* edificios uno a uno: {id: objeto | null} */
export function guardarEdificios(cambios) {
  const edificios = {};
  for (const [id, e] of Object.entries(cambios)) edificios[id] = e === null ? F.deleteField() : limpio(e);
  return F.setDoc(ref('principal'), {edificios, actualizado: F.serverTimestamp(), editor: quien()}, {merge: true});
}

/* ---- obras con historial ---- */
export const escucharHistorial = (f, fallo) => F.onSnapshot(F.query(F.collection(db, 'reino_historial'), F.orderBy('fecha', 'desc'), F.limit(100)), s => f(s.docs.map(d => d.data())), fallo);
const firma = e => e ? JSON.stringify([e.t, e.i, e.j, e.g, e.nivel || 1]) : '';
/* una obra, todo o nada: cambios {id: [antes, después]} y la línea del historial */
export const operar = (cambios, registro) => F.runTransaction(db, async t => {
  const p = await t.get(ref('principal'));
  if (!p.exists()) throw {code: 'sin-reino'};
  const hay = p.data().edificios || {};
  for (const [id, [antes]] of Object.entries(cambios)) if (firma(hay[id]) !== firma(antes)) throw {code: 'cambiado'};
  const campos = {actualizado: F.serverTimestamp(), editor: quien()};
  for (const [id, [, d]] of Object.entries(cambios)) campos['edificios.' + id] = d === null ? F.deleteField() : limpio(d);
  t.update(ref('principal'), campos);
  t.set(F.doc(F.collection(db, 'reino_historial')), Object.assign(limpio(registro), {fecha: Date.now(), quien: quien()}));
});

/* ---- habitantes: un documento; los grupos iniciales solo se crean si no existe ---- */
export const crearHabitantes = inicial => F.runTransaction(db, async t => {
  if ((await t.get(ref('habitantes'))).exists()) return false;
  t.set(ref('habitantes'), {grupos: inicial.grupos, historial: [], creado: Date.now(), editor: quien()});
  return true;
});
/* cambios de grupos, todo o nada, con su línea en el historial */
export const cambiarHabitantes = (cambios, inicial) => F.runTransaction(db, async t => {
  const s = await t.get(ref('habitantes'));
  const d = s.exists() ? s.data() : {grupos: limpio(inicial.grupos), historial: []};
  const grupos = d.grupos || {};
  let historial = d.historial || [];
  for (const c of cambios) {
    if (!cuadra(grupos, c)) throw {code: 'cambiado'};
    historial = apuntar(historial, c, grupos, quien(), Date.now());
    aplicar(grupos, c);
  }
  t.set(ref('habitantes'), {grupos: limpio(grupos), historial: limpio(historial), creado: d.creado || Date.now(), editor: quien()});
});

/* terreno: lista de [capa, índice, valor]. Se mezcla con lo que haya en el servidor, casilla a casilla */
export function guardarTerreno(cambios) {
  const porTrozo = new Map();
  for (const [k, i, v] of cambios) {
    const paso = k === 'h' ? V : N, x = i % paso, z = Math.floor(i / paso);
    const [cx, cz] = k === 'h' ? trozoV(x, z) : trozoC(x, z), id = idTrozo(cx, cz);
    if (!porTrozo.has(id)) porTrozo.set(id, {cx, cz, lista: []});
    porTrozo.get(id).lista.push([k, i, v]);
  }
  return F.runTransaction(db, async t => {
    const leidos = [];
    for (const [id, p] of porTrozo) leidos.push([id, p, await t.get(ref(id))]);
    for (const [id, p, s] of leidos) {
      const m = vacio();
      if (s.exists()) pegar(m, p.cx, p.cz, s.data());
      for (const [k, i, v] of p.lista) m[k][i] = v;
      t.set(ref(id), cortar(m, p.cx, p.cz));
    }
  });
}
