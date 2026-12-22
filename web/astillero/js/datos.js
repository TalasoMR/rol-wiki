/* Conexión con Firebase (el mismo proyecto y la misma sesión de Google que la wiki). */
const VER = '13.5.1', CDN = 'https://www.gstatic.com/firebasejs/' + VER + '/';
let F = null, db = null, auth = null;
export const sesion = {usuario: null, editor: false, listo: false, error: ''};

const limpio = o => JSON.parse(JSON.stringify(o));    // quita undefined, que Firestore no admite

export async function iniciar(alCambiar) {
  const [a, au, fs] = await Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js'), import(CDN + 'firebase-firestore.js')]);
  F = Object.assign({}, au, fs);
  const app = a.initializeApp(window.FIREBASE_CONFIG);
  db = F.getFirestore(app); auth = F.getAuth(app);
  if (location.hostname === '127.0.0.1' && localStorage.getItem('emulador')) {     // solo para pruebas con el emulador
    F.connectFirestoreEmulator(db, '127.0.0.1', 8089);
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
    window.__emu = {F, auth};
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

/* escucha un barco; alRecibir(datos|null, esLocal, error) */
export function escuchar(crew, alRecibir) {
  return F.onSnapshot(F.doc(db, 'astillero', crew), s => alRecibir(s.exists() ? s.data() : null, s.metadata.hasPendingWrites),
    e => alRecibir(null, false, e));
}
export function guardar(crew, parcial, cambiosElementos) {
  const doc = Object.assign(limpio(parcial), {actualizado: F.serverTimestamp(), editor: sesion.usuario ? sesion.usuario.displayName || '' : ''});
  const ids = Object.keys(cambiosElementos || {});
  if (ids.length) {          // los elementos van uno a uno (así dos editores no se pisan); null = quitar
    doc.elementos = {};
    for (const id of ids) doc.elementos[id] = cambiosElementos[id] === null ? F.deleteField() : limpio(cambiosElementos[id]);
  }
  return F.setDoc(F.doc(db, 'astillero', crew), doc, {merge: true});
}

/* barcos del editor 2D antiguo de una tripulación (solo lectura) */
export async function barcosAntiguos(crew) {
  const s = await F.getDocs(F.collection(db, 'barcos'));
  return s.docs.map(d => ({id: d.id, ...d.data()})).filter(b => b.crew === crew).sort((a, b) => (a.creado || 0) - (b.creado || 0));
}
/* crea el barco solo si no existe (dos editores a la vez no se pisan) */
export const crearSiFalta = (crew, datos) => F.runTransaction(db, async t => {
  const r = F.doc(db, 'astillero', crew);
  if ((await t.get(r)).exists()) return false;
  t.set(r, Object.assign(limpio(datos), {creado: Date.now()}));
  return true;
});
