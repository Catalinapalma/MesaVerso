/** S7 · Contratos de los datos que no son del catálogo local.
 * Los juegos usan la interfaz Juego de models/juego.ts (el mismo contrato en las tres fuentes). */

/** Carta aleatoria de la API pública PokéAPI (otro contrato: no es un juego de MesaVerso). */
export interface CartaExterna {
  id: number;
  nombre: string;
  imagen: string;
}
