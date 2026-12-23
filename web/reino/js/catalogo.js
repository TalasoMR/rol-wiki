/* Edificios disponibles (fase 1): medidas en casillas. Sin DOM: también lo usa el generador. */
export const EDIFICIOS = {
  casa_real:  {nombre: 'Casa real', cat: 'Gobierno', w: 6, h: 6, desc: 'La casa principal del reino.'},
  casa_p:     {nombre: 'Casa pequeña', cat: 'Viviendas', w: 2, h: 2, hab: 4},
  casa_m:     {nombre: 'Casa mediana', cat: 'Viviendas', w: 3, h: 3, hab: 6},
  taberna:    {nombre: 'Taberna', cat: 'Servicios', w: 4, h: 3},
  posada:     {nombre: 'Posada', cat: 'Servicios', w: 4, h: 4},
  pozo:       {nombre: 'Pozo', cat: 'Servicios', w: 1, h: 1},
  tienda:     {nombre: 'Tienda', cat: 'Comercio', w: 3, h: 3},
  herreria:   {nombre: 'Herrería', cat: 'Comercio', w: 3, h: 3},
  empalizada: {nombre: 'Empalizada', cat: 'Defensa', w: 1, h: 1, muro: true},
  puerta:     {nombre: 'Puerta', cat: 'Defensa', w: 1, h: 1, muro: true},
  torre:      {nombre: 'Torre vigía', cat: 'Defensa', w: 2, h: 2}
};
export const medidas = (t, g) => { const e = EDIFICIOS[t]; return g % 2 ? [e.h, e.w] : [e.w, e.h]; };
