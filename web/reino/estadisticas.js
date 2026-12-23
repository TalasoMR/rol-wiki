/* PUNTOS DE LAS ESTADÍSTICAS DEL REINO (solo informativas). Cada edificio suma estos puntos multiplicados por su nivel;
   vallas, empalizadas, murallas y caminos, por cada casilla. La población sale de las viviendas (js/catalogo.js). Cambiad los números a gusto. */
export const PUNTOS = {
  defensa: {valla: 0.25, empalizada: 1, muralla: 3, puerta: 5, torre: 12, torre_arq: 20, cuartel: 30, carcel: 10},
  felicidad: {casa_real: 10, taberna: 12, posada: 6, templo: 20, hospital: 15, pozo: 5, establo: 2,
    estatua: 8, fuente: 10, jardin: 8, farola: 2, bandera: 2, arbol: 1, plaza: 6, camino: 0.1},
  comercio: {tienda: 10, herreria: 10, armeria: 12, mercado: 30, panaderia: 8, alquimista: 12, sastre: 8, posada: 6, taberna: 4,
    granja: 10, molino: 10, aserradero: 12, mina: 20}
};
/* nivel del reino según la suma de población, defensa, felicidad y comercio: [puntos necesarios, nombre] */
export const NIVELES_REINO = [[0, 'Aldea'], [550, 'Pueblo'], [850, 'Villa'], [1300, 'Ciudad'], [2000, 'Capital'], [3000, 'Gran reino']];
