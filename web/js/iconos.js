/* Iconos de game-icons.net (CC BY 3.0): apartados del inventario, pintado y selector. */
window.Iconos = (function () {
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const lista = s => s.split(' ');

/* [clave, nombre, grupo, color, iconos sugeridos]. El orden es el de los inventarios. */
const APARTADOS = [
  ['mandobles', 'Mandobles', 'Armas cuerpo a cuerpo', '#c0533f', lista('two-handed-sword broadsword relic-blade winged-sword shard-sword croc-sword')],
  ['katanas', 'Katanas', 'Armas cuerpo a cuerpo', '#c0533f', lista('katana sai saber-slash sword-slice samurai-helmet')],
  ['espadas', 'Espadas', 'Armas cuerpo a cuerpo', '#c0533f', lista('broadsword pointy-sword gladius crossed-swords sword-brandish stiletto plain-dagger bowie-knife curvy-knife')],
  ['cimitarras', 'Cimitarras', 'Armas cuerpo a cuerpo', '#c0533f', lista('croc-sword saber-slash sword-slice bloody-sword')],
  ['lanzas', 'Lanzas', 'Armas cuerpo a cuerpo', '#c0533f', lista('spears spear-hook trident halberd stone-spear spear-feather barbed-spear')],
  ['hachas', 'Hachas', 'Armas cuerpo a cuerpo', '#c0533f', lista('battle-axe war-axe wood-axe sharp-axe hatchet axe-in-stump')],
  ['arcos', 'Arcos', 'Armas a distancia', '#4f8a5b', lista('bow-arrow pocket-bow high-shot bowman quiver arrow-cluster')],
  ['ballestas', 'Ballestas', 'Armas a distancia', '#4f8a5b', lista('crossbow quiver arrow-cluster')],
  ['arrojadizas', 'Armas arrojadizas', 'Armas arrojadizas', '#7d8f3a', lista('shuriken ninja-star flying-shuriken thrown-daggers thrown-knife grenade bolas boomerang')],
  ['baculos', 'Báculos', 'Armas mágicas', '#7a57b8', lista('wizard-staff orb-wand lunar-wand')],
  ['varitas', 'Varitas', 'Armas mágicas', '#7a57b8', lista('crystal-wand fairy-wand lunar-wand orb-wand')],
  ['grimorios', 'Grimorios', 'Armas mágicas', '#7a57b8', lista('spell-book book-cover secret-book evil-book scroll-unfurled')],
  ['objetos', 'Objetos', 'Objetos', '#3f74a6', lista('knapsack light-backpack lockpicks key potion-ball round-bottom-flask cooking-pot meat bread camping-tent treasure-map')],
  ['valor', 'Objetos de valor', 'Objetos de valor', '#1f8a8a', lista('gems cut-diamond emerald ring diamond-ring jewel-crown gem-chain locked-chest')],
  ['dinero', 'Dinero', 'Dinero', '#b8860b', lista('coins two-coins gold-stack money-stack open-treasure-chest swap-bag')],
  ['arm-pesadas', 'Armaduras pesadas', 'Armaduras', '#6b7280', lista('breastplate chest-armor lamellar scale-mail')],
  ['arm-ligeras', 'Armaduras ligeras', 'Armaduras', '#8a6a45', lista('leather-armor leather-vest mail-shirt')],
  ['arm-normales', 'Armaduras normales', 'Armaduras', '#7b7f6a', lista('chest-armor mail-shirt scale-mail leather-armor')],
  ['tun-elementales', 'Túnicas elementales', 'Armaduras', '#a0468c', lista('robe cloak fire-dash snowflake-2 water-drop lightning-helix')],
  ['tun-normales', 'Túnicas normales', 'Armaduras', '#5a6d9a', lista('robe cloak pointy-hat dress')],
  ['botas', 'Botas', 'Armaduras', '#8a5a2b', lista('leather-boot boots steeltoe-boots walking-boot')],
  ['escudos', 'Escudos', 'Armaduras', '#4a6fa5', lista('shield round-shield checked-shield templar-shield viking-shield')],
  ['tropas', 'Tropas', 'Tropas', '#9a4a2f', lista('rally-the-troops minions guards barracks spartan-helmet swordman pikeman archer mounted-knight team-idea')]
].map(([clave, nombre, grupo, color, sugeridos]) => ({clave, nombre, grupo, color, sugeridos}));
const porClave = Object.fromEntries(APARTADOS.map(a => [a.clave, a]));
const imagenValida = s => /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s || '');

/* Casilla con el icono (nombre de game-icons) o la imagen propia (data URL). */
function casilla(valor, apartado, clase) {
  const color = (porClave[apartado] || {}).color || '#7a5410';
  const dentro = imagenValida(valor) ? '<img src="' + valor + '" alt="">'
    : /^[a-z0-9-]+$/.test(valor || '') ? '<i style="-webkit-mask-image:url(icons/' + valor + '.svg);mask-image:url(icons/' + valor + '.svg)"></i>' : '';
  return '<span class="ico ' + (clase || '') + '" style="--c:' + color + '">' + dentro + '</span>';
}

let indice = null;
async function cargar() {
  if (!indice) {
    const r = await fetch('icons/index.json');
    if (!r.ok) throw new Error('No se pudo cargar el índice de iconos');
    indice = (await r.json()).map(([n, autor, es]) => ({n, autor, t: ' ' + norm(n + ' ' + es) + ' '}));
  }
  return indice;
}
function buscar(q) {
  const palabras = norm(q).split(' ').filter(Boolean);
  const res = [];
  for (const ic of indice) {
    let puntos = 0;
    for (const p of palabras) {
      if (ic.t.includes(' ' + p + ' ')) puntos += 3;
      else if (ic.t.includes(' ' + p)) puntos += 2;
      else if (p.length > 3 && ic.t.includes(p)) puntos += 1;
      else { puntos = 0; break; }
    }
    if (puntos) res.push([puntos, ic]);
  }
  return res.sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length).map(x => x[1]);
}

/* Imagen propia: se reduce a 128 px para que quepa en la base de datos. */
function reducir(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 128 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('Ese archivo no es una imagen')); };
    img.src = url;
  });
}

/* Abre el selector. Devuelve el nombre del icono, una data URL o null si se cancela. */
async function elegir(opciones) {
  const {apartado, actual} = opciones || {};
  await cargar();
  return new Promise(resolver => {
    const d = document.createElement('dialog');
    d.className = 'selector';
    const ap = porClave[apartado];
    d.innerHTML = '<div class="sel-cab"><h2>Elegir icono</h2><button type="button" class="cerrar" aria-label="Cerrar">✕</button></div>' +
      '<input type="search" placeholder="Buscar en español o inglés: espada, poción, ring…" autocomplete="off">' +
      '<label class="subir">⬆ Subir imagen propia<input type="file" accept="image/*" hidden></label>' +
      '<div class="sel-cuerpo"></div>';
    const inp = d.querySelector('input[type=search]'), cuerpo = d.querySelector('.sel-cuerpo');
    let tope = 120, resultados = [];
    const boton = n => '<button type="button" data-n="' + n + '" title="' + esc(n) + '" class="' + (n === actual ? 'on' : '') + '">' + casilla(n, apartado) + '</button>';
    function pintar() {
      const q = inp.value.trim();
      let h = '';
      if (!q && ap) {
        const hay = new Set(indice.map(i => i.n));
        h += '<h3>Sugeridos para ' + esc(ap.nombre) + '</h3><div class="rejilla">' + ap.sugeridos.filter(n => hay.has(n)).map(boton).join('') + '</div><h3>Todos</h3>';
      }
      resultados = q ? buscar(q) : indice;
      h += resultados.length ? '<div class="rejilla">' + resultados.slice(0, tope).map(i => boton(i.n)).join('') + '</div>' : '<p class="vacio">Ningún icono con esa palabra. Prueba otra o sube una imagen.</p>';
      if (resultados.length > tope) h += '<button type="button" class="btn mas">Ver más (' + (resultados.length - tope) + ')</button>';
      cuerpo.innerHTML = h;
    }
    let hecho = false;
    function fin(v) { if (hecho) return; hecho = true; d.close(); d.remove(); resolver(v); }
    inp.oninput = () => { tope = 120; pintar(); cuerpo.scrollTop = 0; };
    d.querySelector('.cerrar').onclick = () => fin(null);
    d.addEventListener('cancel', ev => { ev.preventDefault(); fin(null); });
    d.querySelector('input[type=file]').onchange = async ev => {
      const f = ev.target.files[0];
      if (!f) return;
      try { fin(await reducir(f)); } catch (e) { alert(e.message); }
    };
    cuerpo.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.classList.contains('mas')) { const y = cuerpo.scrollTop; tope += 240; pintar(); cuerpo.scrollTop = y; }
      else if (b.dataset.n) fin(b.dataset.n);
    };
    document.body.appendChild(d);
    pintar();
    d.showModal();
  });
}

return {APARTADOS, casilla, cargar, buscar, elegir};
})();
