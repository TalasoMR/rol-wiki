/* TARIFAS DEL REINO, en oro. Cambiad aquí los números: cada lista son los niveles 1, 2, 3, 4 y 5.
   El primero es lo que cuesta construirlo; los demás, lo que cuesta subir a ese nivel desde el anterior. */
export const COSTES = {
  // Defensa (vallas, empalizadas y murallas: precio por casilla)
  valla:       [2, 3, 5, 8, 12],
  empalizada:  [4, 6, 10, 15, 22],
  muralla:     [10, 15, 24, 36, 55],
  puerta:      [25, 40, 65, 100, 150],
  torre:       [60, 90, 140, 210, 320],
  torre_arq:   [90, 135, 205, 310, 470],
  // Viviendas
  casa_p:      [20, 30, 50, 80, 120],
  casa_m:      [40, 60, 95, 145, 220],
  casa_g:      [80, 120, 185, 280, 420],
  // Gobierno (el nivel de la casa real marca el máximo de todo lo demás)
  casa_real:   [500, 600, 1100, 1900, 3200],
  cuartel:     [150, 225, 340, 510, 770],
  carcel:      [100, 150, 230, 350, 530],
  // Servicios
  hospital:    [180, 270, 410, 620, 930],
  posada:      [90, 135, 205, 310, 470],
  taberna:     [70, 105, 160, 240, 360],
  templo:      [160, 240, 360, 540, 810],
  pozo:        [15, 25, 40, 60, 90],
  establo:     [60, 90, 140, 210, 320],
  // Comercio
  tienda:      [50, 75, 115, 175, 265],
  herreria:    [70, 105, 160, 240, 360],
  armeria:     [80, 120, 180, 270, 410],
  mercado:     [120, 180, 270, 410, 620],
  panaderia:   [50, 75, 115, 175, 265],
  alquimista:  [90, 135, 205, 310, 470],
  sastre:      [50, 75, 115, 175, 265],
  // Producción
  granja:      [70, 105, 160, 240, 360],
  molino:      [80, 120, 180, 270, 410],
  aserradero:  [90, 135, 205, 310, 470],
  mina:        [150, 225, 340, 510, 770],
  // Decoraciones (caminos: precio por casilla)
  camino:      [1, 2, 3, 5, 8],
  plaza:       [30, 45, 70, 105, 160],
  estatua:     [60, 90, 140, 210, 320],
  fuente:      [50, 75, 115, 175, 265],
  jardin:      [25, 40, 65, 100, 150],
  farola:      [5, 8, 12, 18, 28],
  bandera:     [8, 12, 18, 28, 42],
  arbol:       [3, 5, 8, 12, 18],
  // Piezas de un solo nivel
  puente:      [80],
  cascada:     [40],
  pared_roca:  [15]
};
/* parte del oro invertido que se recupera al derribar (0.5 = la mitad). El pueblo inicial no costó oro: no devuelve nada. */
export const REEMBOLSO = 0.5;
