/* Árboles genealógicos como datos: lee el Mermaid generado (parse), lo dibuja con las normas fijas (emitir) y aplica las correcciones
   hechas desde la web (aplicar). Sin DOM: lo usan la web (window.Arbol) y scripts/aplicar_arboles.py (con Node), para que el árbol de la web,
   personajes.md y el PDF salgan exactamente igual. Normas: generaciones en franjas rotuladas, nodo ⚭ entre cada pareja, nodo · para hermanos
   con padres desconocidos, líneas siempre con etiqueta (pareja ══, hijo →, hermanos ──, otros vínculos discontinuos, dudoso con (?)). */
(function (raiz) {
'use strict';

const NOMBRES_GEN = ['Hijos', 'Padres', 'Abuelos', 'Bisabuelos', 'Tatarabuelos', 'Trastatarabuelos', 'Pentabuelos'];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ESTILOS = {   // [abre, cierra, flecha]
  flecha: ['--', '-->'], fina: ['--', '---'], disc: ['-.', '.->'], discfina: ['-.', '.-'], gruesa: ['==', '===']
};
const POR_SIMBOLO = Object.fromEntries(Object.entries(ESTILOS).map(([k, [a, c]]) => [a + '|' + c, k]));

/* ---------- etiqueta de persona: nombre + (muerto) † ---------- */
const MUERTE = /\s*\((muert[oa]\??)\)(\s*†)?\s*$/;
function partirEtiqueta(et) {
  const m = et.match(MUERTE);
  return m ? {nombre: et.replace(MUERTE, ''), muerte: m[1]} : {nombre: et.replace(/\s*†\s*$/, ''), muerte: /†\s*$/.test(et) ? 'muerto' : ''};
}
const etiquetaDe = n => n.nombre + (n.muerte ? ' (' + n.muerte + ')' + (/\?$/.test(n.muerte) ? '' : ' †') : '');

/* ---------- leer ---------- */
function parse(texto) {
  const m = {gens: [], nodos: {}, aristas: [], defs: {union: '', junction: '', anchor: '', extra: []}, clasesExtra: [], gensCambiadas: false, estiloGen: '', ordenAnclas: []};
  let gen = null, nLinks = 0;
  const links = [];                          // todos los enlaces, en orden, para los linkStyle
  for (const bruto of texto.split('\n')) {
    const l = bruto.trim();
    if (!l || l === 'graph TD') continue;
    let r;
    if ((r = l.match(/^subgraph (\w+)\["(.*)"\]$/))) { gen = {id: r[1], titulo: r[2], nodos: []}; m.gens.push(gen); continue; }
    if (l === 'end') { gen = null; continue; }
    if (/^\w+\[" "\]$/.test(l)) continue;                                                   // anclas (sin texto): se regeneran
    if ((r = l.match(/^(\w+)\(\("(.*)"\)\)$/))) { m.nodos[r[1]] = {id: r[1], tipo: r[2] === '⚭' ? 'u' : 'j', gen: gen && gen.id}; if (gen) gen.nodos.push(r[1]); continue; }
    if ((r = l.match(/^(\w+)\["(.*)"\]$/))) { const p = partirEtiqueta(r[2]); m.nodos[r[1]] = {id: r[1], tipo: 'p', gen: gen && gen.id, ...p, clase: ''}; if (gen) gen.nodos.push(r[1]); continue; }
    if ((r = l.match(/^(\w+) ~~~ (\w+)$/))) { links.push(null); if (!/^A\d+$/.test(r[2])) m.ordenAnclas.push(r[2]); continue; }
    if ((r = l.match(/^(\w+) (--|-\.|==) (?:"([^"]*)" )?(-->|---|\.->|\.-|===) (\w+)$/))) {
      const estilo = POR_SIMBOLO[r[2] + '|' + r[4]];
      if (!estilo) throw new Error('Línea no reconocida: ' + l);
      const et = r[3] || '', dud = /\(\?\)\s*$/.test(et), a = {de: r[1], a: r[5], estilo, etiqueta: et.replace(/\s*\(\?\)\s*$/, ''), dudoso: dud, rojo: false};
      m.aristas.push(a); links.push(a); continue;
    }
    if ((r = l.match(/^classDef (\w+) /))) {
      if (['union', 'junction', 'anchor'].includes(r[1])) m.defs[r[1]] = l; else { m.defs.extra.push(l); m.clasesExtra.push(r[1]); }
      continue;
    }
    if ((r = l.match(/^class ([\w,]+) (\w+)$/))) {
      if (['anchor', 'union', 'junction'].includes(r[2])) continue;
      for (const id of r[1].split(',')) if (m.nodos[id]) m.nodos[id].clase = r[2];
      continue;
    }
    if ((r = l.match(/^style (\w+) (.*)$/))) { m.estiloGen = r[2]; continue; }
    if ((r = l.match(/^linkStyle ([\d,]+) (.*)$/))) { for (const i of r[1].split(',')) if (links[+i]) { links[+i].rojo = true; m.estiloRojo = r[2]; } continue; }
    throw new Error('Línea no reconocida: ' + l);
  }
  m.estiloRojo = m.estiloRojo || 'stroke:#e60000,stroke-width:4px';
  m.estiloGen = m.estiloGen || 'fill:#f6f8ff,stroke:#9aa7d0,stroke-dasharray:4 3';
  m.nGenOrig = m.gens.length;
  return m;
}

/* ---------- dibujar (generar el Mermaid) ---------- */
function emitir(m) {
  const o = ['graph TD'], gens = m.gens.filter(g => g.nodos.length);   // una franja vacía se dibujaría como si fuera una persona
  for (const g of gens) {
    o.push('    subgraph ' + g.id + '["' + g.titulo + '"]');
    for (const id of g.nodos) {
      const n = m.nodos[id];
      o.push('        ' + id + (n.tipo === 'p' ? '["' + etiquetaDe(n) + '"]' : '(("' + (n.tipo === 'u' ? '⚭' : '·') + '"))'));
    }
    o.push('    end');
  }
  const nA = 2 * gens.length + 1;
  for (let i = 0; i < nA; i++) o.push('    A' + i + '[" "]');
  for (let i = 0; i < nA - 1; i++) o.push('    A' + i + ' ~~~ A' + (i + 1));
  const gi = {}; gens.forEach((g, i) => g.nodos.forEach(id => { gi[id] = i; }));
  const anclados = m.ordenAnclas.filter(id => m.nodos[id] && m.nodos[id].tipo === 'p' && id in gi), vistos = new Set(anclados);
  for (const g of gens) for (const id of g.nodos) if (m.nodos[id].tipo === 'p' && !vistos.has(id)) anclados.push(id);
  anclados.forEach(id => o.push('    A' + 2 * gi[id] + ' ~~~ ' + id));
  const base = (nA - 1) + anclados.length, rojos = [];
  m.aristas.forEach((a, i) => {
    const [ab, ci] = ESTILOS[a.estilo], et = a.etiqueta + (a.dudoso ? ' (?)' : '');
    o.push('    ' + a.de + ' ' + ab + (et ? ' "' + et + '"' : '') + ' ' + ci + ' ' + a.a);
    if (a.rojo) rojos.push(base + i);
  });
  o.push(m.defs.union || '    classDef union fill:#ffffff,stroke:#444,stroke-width:2px,color:#000');
  o.push(m.defs.junction || '    classDef junction fill:#bbbbbb,stroke:#888,color:#222');
  o.push(m.defs.anchor || '    classDef anchor fill:none,stroke:none,color:none');
  const ids = t => m.gens.flatMap(g => g.nodos).filter(id => m.nodos[id].tipo === t);
  o.push('    class ' + Array.from({length: nA}, (_, i) => 'A' + i).join(',') + ' anchor');
  if (ids('u').length) o.push('    class ' + ids('u').join(',') + ' union');
  if (ids('j').length) o.push('    class ' + ids('j').join(',') + ' junction');
  m.defs.extra.forEach(d => o.push(d));
  const orden = m.gens.flatMap(g => g.nodos).filter(id => m.nodos[id].tipo === 'p');
  for (const c of m.clasesExtra) { const l = orden.filter(id => m.nodos[id].clase === c); if (l.length) o.push('    class ' + l.join(',') + ' ' + c); }
  gens.forEach(g => o.push('    style ' + g.id + ' ' + m.estiloGen));
  rojos.forEach(i => o.push('    linkStyle ' + i + ' ' + m.estiloRojo));
  return o.join('\n');
}
/* las franjas se nombran desde la generación más joven: Hijos, Padres, Abuelos… (el árbol general las numera) */
function retitular(m) {
  const n = m.gens.length, general = m.gens.some(g => /^Generación \d+ – /.test(g.titulo));
  m.gens.forEach((g, i) => {
    const base = NOMBRES_GEN[n - 1 - i] || ('Generación ' + (n - i)), resto = (g.titulo.match(/\s*(\([^)]*\))\s*$/) || ['', ''])[1];
    g.titulo = (general ? 'Generación ' + (i + 1) + ' – ' : '') + base + (resto ? ' ' + resto : '');
  });
}

/* ---------- consultas ---------- */
const nombreBase = n => norm(n.nombre.replace(/\s*\([^)]*\)\s*$/, ''));
const personas = m => Object.values(m.nodos).filter(n => n.tipo === 'p');
function buscar(m, ref) {
  if (!ref) return null;
  const n = m.nodos[ref.id], q = norm(ref.nombre || '');
  if (n && n.tipo === 'p' && (!q || nombreBase(n) === q || (n.orig && norm(n.orig) === q))) return n;
  if (q) {
    const c = personas(m).filter(x => nombreBase(x) === q || (x.orig && norm(x.orig) === q));
    if (c.length === 1) return c[0];                       // por nombre, solo si no hay duda
  }
  return n && n.tipo === 'p' ? n : null;                   // el nombre ya no coincide (p. ej. se renombró): vale el identificador
}
const ref = n => ({id: n.id, nombre: n.nombre});
/* nombres comodín: dos «Progenitor desconocido» de dos árboles NO son la misma persona */
const esGenerico = s => /desconocid/.test(norm(s));
const categoria = et => { const t = norm(et); return /^hij/.test(t) ? 'hijo' : /^adopt/.test(t) ? 'adoptado' : /^tutor/.test(t) ? 'tutor' : /^bastard/.test(t) ? 'bastardo' : /^herman/.test(t) ? 'hermanos' : /^pareja|^casad/.test(t) ? 'pareja' : t; };
const salientes = (m, id) => m.aristas.filter(a => a.de === id), entrantes = (m, id) => m.aristas.filter(a => a.a === id);
const uniones = (m, id) => entrantes(m, 0 || '').length && [];       // (reservado)
function unionesDe(m, id) { return m.aristas.filter(a => a.de === id && m.nodos[a.a] && m.nodos[a.a].tipo === 'u' && categoria(a.etiqueta) === 'pareja').map(a => a.a); }
const socios = (m, u) => m.aristas.filter(a => a.a === u && m.nodos[a.de] && m.nodos[a.de].tipo === 'p' && categoria(a.etiqueta) === 'pareja').map(a => a.de);
function hayPareja(m, a, b) { return unionesDe(m, a).find(u => socios(m, u).includes(b)) || null; }
function nuevoId(m, pre) { let i = 1, id; do { id = pre + '_w' + i++; } while (m.nodos[id]); return id; }
function poner(m, id, gen, antesDe) {
  const g = m.gens.find(x => x.id === gen) || m.gens[m.gens.length - 1];
  if (!g) throw new Error('Árbol sin generaciones');
  m.nodos[id].gen = g.id; const k = antesDe ? g.nodos.indexOf(antesDe) : -1; if (k >= 0) g.nodos.splice(k, 0, id); else g.nodos.push(id);
}
function quitarDeGen(m, id) { for (const g of m.gens) { const k = g.nodos.indexOf(id); if (k >= 0) g.nodos.splice(k, 1); } }
function quitarNodo(m, id) {
  quitarDeGen(m, id); delete m.nodos[id];
  m.aristas = m.aristas.filter(a => a.de !== id && a.a !== id);
  limpiar(m);
}
/* quita uniones y nodos · que se hayan quedado sin gente; una unión con un solo padre reparte los hijos directamente */
function limpiar(m) {
  let cambio = true;
  while (cambio) {
    cambio = false;
    for (const n of Object.values(m.nodos)) {
      if (n.tipo === 'u') {
        const s = socios(m, n.id), hijos = m.aristas.filter(a => a.de === n.id);
        if (s.length === 0) { m.aristas = m.aristas.filter(a => a.de !== n.id && a.a !== n.id); quitarDeGen(m, n.id); delete m.nodos[n.id]; cambio = true; }
        else if (s.length === 1 && hijos.length === 0) { m.aristas = m.aristas.filter(a => a.a !== n.id); quitarDeGen(m, n.id); delete m.nodos[n.id]; cambio = true; }
        else if (s.length === 1) { hijos.forEach(h => { h.de = s[0]; }); m.aristas = m.aristas.filter(a => a.a !== n.id); quitarDeGen(m, n.id); delete m.nodos[n.id]; cambio = true; }
      } else if (n.tipo === 'j') {
        if (entrantes(m, n.id).length < 2) { m.aristas = m.aristas.filter(a => a.a !== n.id && a.de !== n.id); quitarDeGen(m, n.id); delete m.nodos[n.id]; cambio = true; }
      }
    }
  }
}
const ET = {hijo: 'hijo', adoptado: 'adoptado', tutor: 'tutor', bastardo: 'bastardo', pareja: 'pareja', hermanos: 'hermanos'};
function aristaDe(rel, etiqueta, dud) {
  const et = etiqueta || ET[rel];
  const estilo = rel === 'pareja' ? (dud ? 'disc' : 'gruesa') : rel === 'hijo' ? (dud ? 'disc' : 'flecha') : rel === 'hermanos' ? (dud ? 'discfina' : 'fina') : 'disc';
  return {estilo, etiqueta: et, dudoso: !!dud};
}

/* ---------- vínculos: leer, asegurar y quitar ---------- */
/* ¿existe el vínculo? devuelve null o {dudoso}. rel: pareja | hijo | adoptado | tutor | bastardo | hermanos. a = padre/tutor/…, b = hijo (en pareja y hermanos, el orden da igual) */
function leerVinculo(m, rel, a, b) {
  if (rel === 'pareja') { const u = hayPareja(m, a, b); if (!u) return null; const e = m.aristas.filter(x => x.a === u && (x.de === a || x.de === b)); return {dudoso: e.some(x => x.dudoso)}; }
  if (rel === 'hermanos') {
    const ja = m.aristas.filter(x => x.de === a && m.nodos[x.a] && m.nodos[x.a].tipo === 'j').map(x => x.a), jb = m.aristas.filter(x => x.de === b && m.nodos[x.a] && m.nodos[x.a].tipo === 'j').map(x => x.a);
    const j = ja.find(x => jb.includes(x)); if (j) return {dudoso: m.aristas.some(x => x.a === j && (x.de === a || x.de === b) && x.dudoso)};
    const pa = padresDe(m, a), pb = padresDe(m, b);        // mismos padres conocidos = hermanos
    return pa.length && pa.some(x => pb.some(y => y.nodo === x.nodo && categoria(x.rel) === 'hijo' && categoria(y.rel) === 'hijo')) ? {dudoso: false, implicito: true} : null;
  }
  for (const p of padresDe(m, b)) if (categoria(p.rel) === rel && p.padres.includes(a)) return {dudoso: p.dudoso};
  return null;
}
/* de quién cuelga una persona: [{nodo (unión o persona), padres:[ids], rel, dudoso, arista}] */
function padresDe(m, id) {
  return m.aristas.filter(a => a.a === id && m.nodos[a.de]).map(a => {
    const o = m.nodos[a.de];
    if (o.tipo === 'u') return {nodo: o.id, padres: socios(m, o.id), rel: a.etiqueta, dudoso: a.dudoso, arista: a};
    if (o.tipo === 'p') return {nodo: o.id, padres: [o.id], rel: a.etiqueta, dudoso: a.dudoso, arista: a};
    return null;
  }).filter(Boolean).filter(x => !(x.arista.estilo === 'gruesa'));
}
function asegurarVinculo(m, rel, a, b, dud, etiqueta) {
  const hay = leerVinculo(m, rel, a, b);
  if (hay && !hay.implicito) { actualizarDudoso(m, rel, a, b, !!dud); return; }
  if (hay && hay.implicito) return;
  const A = m.nodos[a], B = m.nodos[b];
  if (rel === 'pareja') {
    const u = nuevoId(m, 'U'); m.nodos[u] = {id: u, tipo: 'u'}; poner(m, u, A.gen);
    for (const x of [a, b]) m.aristas.push({de: x, a: u, ...aristaDe('pareja', 'pareja', dud), rojo: false});
  } else if (rel === 'hermanos') {
    const padres = padresDe(m, a).filter(p => categoria(p.rel) === 'hijo');
    if (padres.length) { const p = padres[0]; m.aristas.push({de: p.nodo, a: b, ...aristaDe('hijo', 'hijo', dud), rojo: false}); return; }
    let j = m.aristas.filter(x => x.de === a && m.nodos[x.a] && m.nodos[x.a].tipo === 'j').map(x => x.a)[0];
    if (!j) { j = nuevoId(m, 'J'); m.nodos[j] = {id: j, tipo: 'j'}; poner(m, j, A.gen); m.aristas.push({de: a, a: j, ...aristaDe('hermanos', 'hermanos', dud), rojo: false}); }
    m.aristas.push({de: b, a: j, ...aristaDe('hermanos', 'hermanos', dud), rojo: false});
  } else {
    // el hijo cuelga de la unión del padre con su pareja si solo tiene una; si no, directamente de él
    const us = unionesDe(m, a);
    const origen = rel === 'hijo' && us.length === 1 ? us[0] : a;
    m.aristas.push({de: origen, a: b, ...aristaDe(rel === 'hijo' ? 'hijo' : rel, etiqueta || ET[rel], dud), rojo: false});
  }
}
function actualizarDudoso(m, rel, a, b, dud) {
  const toc = [];
  if (rel === 'pareja') { const u = hayPareja(m, a, b); m.aristas.forEach(x => { if (x.a === u && (x.de === a || x.de === b)) toc.push(x); }); }
  else if (rel === 'hermanos') { m.aristas.forEach(x => { if (m.nodos[x.a] && m.nodos[x.a].tipo === 'j' && (x.de === a || x.de === b)) toc.push(x); }); }
  else for (const p of padresDe(m, b)) if (categoria(p.rel) === rel && p.padres.includes(a)) toc.push(p.arista);
  for (const x of toc) { x.dudoso = dud; const c = categoria(x.etiqueta); Object.assign(x, aristaDe(c === 'hermanos' ? 'hermanos' : c === 'pareja' ? 'pareja' : c === 'hijo' ? 'hijo' : c, x.etiqueta, dud)); }
}
function quitarVinculo(m, rel, a, b) {
  if (rel === 'pareja') { const u = hayPareja(m, a, b); if (!u) return; m.aristas = m.aristas.filter(x => !(x.a === u && (x.de === a || x.de === b))); limpiar(m); return; }
  if (rel === 'hermanos') {
    for (const x of m.aristas.filter(x => m.nodos[x.a] && m.nodos[x.a].tipo === 'j' && (x.de === a || x.de === b))) { /* se quitan los dos extremos solo si comparten nodo · */ }
    const ja = m.aristas.filter(x => x.de === a && m.nodos[x.a] && m.nodos[x.a].tipo === 'j').map(x => x.a), jb = m.aristas.filter(x => x.de === b && m.nodos[x.a] && m.nodos[x.a].tipo === 'j').map(x => x.a);
    const j = ja.find(x => jb.includes(x));
    if (j) { m.aristas = m.aristas.filter(x => !(x.a === j && x.de === b)); limpiar(m); }
    return;
  }
  for (const p of padresDe(m, b)) if (categoria(p.rel) === rel && p.padres.includes(a)) m.aristas = m.aristas.filter(x => x !== p.arista);
  limpiar(m);
}

/* ---------- correcciones ----------
   Cada una es una afirmación sobre el estado final (así aplicarla dos veces no cambia nada) y guarda cómo era el dato en el árbol generado cuando se hizo
   («antes»). Si al regenerar el árbol ese dato ya es otro, los apuntes traen información nueva: la corrección caduca y no se aplica.
   {t:'gen', id, pos:'arriba'|'abajo'}                              nueva generación (se renombran las franjas)
   {t:'nodo', ref:{id,nombre}, nombre, muerte, gen, clase, antes}   datos de una persona
   {t:'nuevo', id, nombre, muerte, gen, clase}                      persona nueva
   {t:'quitar', ref, antes}                                         quitar a la persona del árbol
   {t:'vinculo', rel, a:ref, b:ref, sn:'si'|'no', dudoso, etiqueta, antes:'no'|'si'|'si?'} */
const estadoDe = v => !v ? 'no' : v.dudoso ? 'si?' : 'si';
function aplicar(m0, ops) {
  const m = JSON.parse(JSON.stringify(m0)), caducadas = [], aplicadas = [];
  /* las bajas van ANTES que las altas: así se puede quitar a alguien y volver a añadirlo con el mismo nombre */
  const orden = {gen: 0, quitar: 1, nuevo: 2, nodo: 3, vinculo: 4};
  const quitados = new Set(), alias = {};           // ids quitados a mano · alta repetida -> la persona que ya está
  const de = r => alias[r.id] ? {id: alias[r.id], nombre: ''} : r;
  for (const op of ops.slice().sort((x, y) => orden[x.t] - orden[y.t])) {
    try {
      if (op.t === 'gen') {
        if (m.gens.some(g => g.id === op.id)) { aplicadas.push(op); continue; }
        const g = {id: op.id, titulo: '', nodos: []}; if (op.pos === 'arriba') m.gens.unshift(g); else m.gens.push(g);
        m.gensCambiadas = true; retitular(m); aplicadas.push(op);
      } else if (op.t === 'nuevo') {
        if (m.nodos[op.id]) { aplicadas.push(op); continue; }
        const dup = personas(m).find(x => nombreBase(x) === norm(op.nombre) && !esGenerico(x.nombre));
        if (dup) { alias[op.id] = dup.id; aplicadas.push(op); continue; }   // ya está: sus vínculos van a esa persona
        m.nodos[op.id] = {id: op.id, tipo: 'p', nombre: op.nombre, muerte: op.muerte || '', clase: op.clase || ''};
        poner(m, op.id, op.gen); aplicadas.push(op);
      } else if (op.t === 'nodo') {
        if (quitados.has(op.ref.id)) { aplicadas.push(op); continue; }
        const n = buscar(m, op.ref) || buscar(m, {id: op.ref.id, nombre: op.nombre});
        if (!n) { caducadas.push({op, motivo: 'la persona ya no está en el árbol'}); continue; }
        const act = {nombre: n.nombre, muerte: n.muerte, gen: n.gen, clase: n.clase || ''}, des = {nombre: op.nombre, muerte: op.muerte, gen: op.gen, clase: op.clase || ''};
        if (JSON.stringify(act) === JSON.stringify(des)) { aplicadas.push(op); continue; }
        if (JSON.stringify(act) !== JSON.stringify(op.antes)) { caducadas.push({op, motivo: 'los apuntes han cambiado este dato', ahora: act}); continue; }
        if (n.nombre !== des.nombre) n.orig = n.orig || n.nombre;
        n.nombre = des.nombre; n.muerte = des.muerte; n.clase = des.clase;
        if (des.gen !== n.gen && m.gens.some(g => g.id === des.gen)) { quitarDeGen(m, n.id); poner(m, n.id, des.gen); }
        aplicadas.push(op);
      } else if (op.t === 'quitar') {
        const n = buscar(m, op.ref);
        quitados.add(op.ref.id); aplicadas.push(op);
        if (!n || (/^N_/.test(n.id) && n.id !== op.ref.id)) continue;       // una baja nunca se lleva a alguien añadido después a mano
        quitarNodo(m, n.id);
      } else if (op.t === 'vinculo') {
        if (quitados.has(op.a.id) || quitados.has(op.b.id)) { aplicadas.push(op); continue; }   // vínculo con alguien que se quitó
        const a = buscar(m, de(op.a)), b = buscar(m, de(op.b));
        if (a && a === b) { aplicadas.push(op); continue; }
        if (!a || !b) { caducadas.push({op, motivo: 'falta una de las dos personas'}); continue; }
        const act = estadoDe(leerVinculo(m, op.rel, a.id, b.id)), des = op.sn === 'no' ? 'no' : op.dudoso ? 'si?' : 'si';
        if (act === des) { aplicadas.push(op); continue; }
        if (act !== op.antes && op.antes !== undefined && !(op.antes === 'no' && act === 'no')) { caducadas.push({op, motivo: 'los apuntes han cambiado este vínculo', ahora: act}); continue; }
        if (des === 'no') quitarVinculo(m, op.rel, a.id, b.id); else asegurarVinculo(m, op.rel, a.id, b.id, des === 'si?', op.etiqueta);
        aplicadas.push(op);
      }
    } catch (e) { caducadas.push({op, motivo: String(e.message || e)}); }
  }
  if (m.gensCambiadas) retitular(m);
  for (const n of Object.values(m.nodos)) if (n.tipo === 'p' && n.clase && !m.clasesExtra.includes(n.clase)) {
    if (n.clase === 'player') { m.defs.extra.push('    classDef player fill:#ffd54f,stroke:#8d6e00,stroke-width:3px,color:#000'); m.clasesExtra.push('player'); } else n.clase = '';
  }
  return {modelo: m, caducadas, aplicadas};
}

const Arbol = {esGenerico, parse, emitir, aplicar, retitular, norm, categoria, buscar, ref, personas, nombreBase, leerVinculo, padresDe, unionesDe, socios, hayPareja, estadoDe, partirEtiqueta, etiquetaDe, NOMBRES_GEN};
if (typeof module !== 'undefined' && module.exports) module.exports = Arbol; else raiz.Arbol = Arbol;
})(typeof window !== 'undefined' ? window : globalThis);
