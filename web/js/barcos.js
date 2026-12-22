/* Barcos: el editor 2D antiguo se retiró; ahora los barcos se hacen en el Astillero 3D (web/astillero/).
   Aquí queda solo el apartado de cada tripulación, con el enlace, y la redirección de los enlaces antiguos. */
window.Barcos = (function () {
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/* apartado «Barco» de la página de cada tripulación */
function seccion(caja, nucleo, crew) {
  caja.innerHTML = '<div class="cab-barcos"><h2>⛵ Barco</h2><a class="btn" href="astillero/#' + esc(crew) + '">🛠 Astillero 3D</a></div>' +
    '<p class="apagado">El barco de la tripulación se diseña en 3D: casco, colores, bandera, mascarón, cubierta y habitaciones.</p>';
  return () => {};
}
/* enlaces antiguos (#/tripulaciones/<crew>/barco/<id>): llevan al astillero */
function vista($app, nucleo, crew) {
  $app.innerHTML = '<div class="perg"><h2>El editor de barcos 2D ya no existe</h2><p>Ahora los barcos se hacen en el <a href="astillero/#' + esc(crew) + '">Astillero 3D</a>. Te llevamos allí…</p></div>';
  location.replace('astillero/#' + crew);
  return {pintar() {}, actualizar() {}, salir() {}};
}
return {seccion, vista};
})();
