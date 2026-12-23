/* Pantalla del catálogo de diseños: buscador, filtros y miniaturas que se dibujan en el navegador a medida que se ven. */
import * as THREE from 'three';
import {CATALOGO_DISENOS, FILTROS, textoDe} from './catalogo_disenos.js';
import {buscar, limpiar} from './catalogo.js';
import {MATERIALES} from './diseno.js';
import {construir, liberar, normalizar, piezasDe} from './barco.js';
import {pedirTodas} from './piezas.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ANCHO = 320, ALTO = 220;
const hechas = new Map();
let taller = null, cola = Promise.resolve();

function montar() {
  const renderer = new THREE.WebGLRenderer({antialias: true});
  renderer.setSize(ANCHO, ALTO, false);
  const escena = new THREE.Scene(); escena.background = new THREE.Color('#bfe0ea');
  const sol = new THREE.DirectionalLight('#fff0d4', 2.2); sol.position.set(30, 50, 22);
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({color: '#2f8296'})); mar.rotation.x = -Math.PI / 2;
  escena.add(new THREE.HemisphereLight('#ffffff', '#7a6a58', 1.7), sol, mar);
  const camara = new THREE.PerspectiveCamera(36, ANCHO / ALTO, 0.5, 900);
  camara.position.set(27, 16, 30); camara.lookAt(1, 4.5, 0); camara.updateMatrixWorld();
  return {renderer, escena, camara};
}
async function dibujar(x) {
  const est = {eslora: 24, manga: 8, cubiertas: 1, mastiles: 2, colores: {...MATERIALES[x.calidad].colores}, diseno: x.diseno, mascaron: {tipo: 'ninguno'}};
  await pedirTodas(piezasDe(normalizar(est)));
  if (!taller) taller = montar();
  const {renderer, escena, camara} = taller, barco = construir(est, {});
  if (barco.userData.actualizar) barco.userData.actualizar(camara, 1600, false, null);
  escena.add(barco); renderer.render(escena, camara);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.85);
  escena.remove(barco);
  if (barco.userData.propios) Object.values(barco.userData.propios).flat().forEach(g => g.dispose());
  liberar(barco);
  return url;
}
function miniatura(x) {
  if (!hechas.has(x.id)) {
    const p = cola.then(() => new Promise(ok => setTimeout(ok, 0))).then(() => dibujar(x)).catch(() => null);
    cola = p; hechas.set(x.id, p);
  }
  return hechas.get(x.id);
}

/* o = {elegir(diseño del catálogo), actual: () => diseño puesto o null} */
export function crearCatalogoDisenos(o) {
  let raiz = null, vigia = null;
  const filtro = {estilo: '', tamano: '', calidad: ''};
  let texto = '';
  function cerrar() { if (raiz) { vigia.disconnect(); raiz.remove(); raiz = vigia = null; removeEventListener('keydown', tecla, true); } }
  const tecla = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
  function lista() {
    let r = CATALOGO_DISENOS.filter(x => Object.entries(filtro).every(([k, v]) => !v || x[k] === v));
    if (limpiar(texto)) {
      const por = new Map(r.map(x => [x.id, x]));
      r = buscar(r.map(x => ({tipo: x.id, nombre: textoDe(x)})), texto).map(i => por.get(i.tipo));
    }
    return r;
  }
  function pintar() {
    const r = lista(), puesto = o.actual(), igual = x => !!puesto && ['familia', 'proa', 'popa', 'aparejo', 'material'].every(k => puesto[k] === x.diseno[k]) && puesto.adornos.join() === x.diseno.adornos.join();
    const rejilla = raiz.querySelector('.dis-rejilla');
    vigia.disconnect();
    rejilla.innerHTML = r.map(x => '<button type="button" class="dis-carta' + (igual(x) ? ' on' : '') + '" data-d-id="' + x.id + '"><span class="dis-mini"><img alt=""></span><span class="dis-nombre">' + esc(x.nombre) +
      '</span><small>' + esc(FILTROS.calidad[1][x.calidad]) + ' · ' + esc(FILTROS.tamano[1][x.tamano].split(' ')[0]) + '</small></button>').join('') || '<p class="ast-nota">No hay ningún diseño así.</p>';
    raiz.querySelector('.dis-n').textContent = r.length + (r.length === 1 ? ' diseño' : ' diseños');
    rejilla.querySelectorAll('.dis-carta').forEach(c => vigia.observe(c));
    rejilla.scrollTop = 0;
  }
  function abrir() {
    cerrar();
    raiz = document.createElement('div'); raiz.className = 'dis-cat';
    raiz.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Catálogo de diseños"><header><h3>Catálogo de diseños</h3><button type="button" class="dis-cerrar" aria-label="Cerrar">✕</button></header>' +
      '<div class="dis-filtros"><input type="text" placeholder="Buscar: junco, fantasma, guerra…" aria-label="Buscar diseño" autocomplete="off" spellcheck="false" enterkeyhint="search" value="' + esc(texto) + '">' +
      Object.entries(FILTROS).map(([k, [n, valores]]) => '<select data-f="' + k + '" aria-label="' + n + '"><option value="">' + n + '</option>' + Object.entries(valores).map(([v, t]) => '<option value="' + v + '"' + (filtro[k] === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>').join('') +
      '<span class="dis-n"></span></div><div class="dis-rejilla"></div></div>';
    document.body.append(raiz);
    vigia = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      vigia.unobserve(e.target);
      const x = CATALOGO_DISENOS.find(d => d.id === e.target.dataset.dId);
      miniatura(x).then(url => { if (url) e.target.querySelector('img').src = url; });
    }), {root: raiz.querySelector('.dis-rejilla'), rootMargin: '150px'});
    raiz.addEventListener('click', ev => {
      if (ev.target === raiz || ev.target.closest('.dis-cerrar')) return cerrar();
      const c = ev.target.closest('[data-d-id]');
      if (c) { const x = CATALOGO_DISENOS.find(d => d.id === c.dataset.dId); cerrar(); o.elegir(x); }
    });
    raiz.addEventListener('input', ev => { ev.stopPropagation(); if (ev.target.tagName === 'INPUT') { texto = ev.target.value; pintar(); } });
    raiz.addEventListener('change', ev => { ev.stopPropagation(); if (ev.target.dataset.f) { filtro[ev.target.dataset.f] = ev.target.value; pintar(); } });
    raiz.addEventListener('keydown', ev => { if (ev.key !== 'Escape') ev.stopPropagation(); });
    addEventListener('keydown', tecla, true);
    pintar();
  }
  return {abrir, cerrar};
}
