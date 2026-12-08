import { Juego } from './juego';
import { CartaExterna } from './datos-json';

/** S7 · Una respuesta HTTP llega como "unknown": TypeScript no revisa lo que viene de afuera.
 * Estas funciones comprueban la forma real del JSON y lanzan un Error claro si no coincide. */

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Comprueba que el texto sea una URL https válida (la que se publica en GitHub Pages).
 * @param texto URL escrita por la persona.
 * @returns La URL limpia.
 * @throws Error si no es una URL https válida. */
export function validarUrlRemota(texto: string): string {
  const limpio = texto.trim();
  const url = new URL(limpio); // lanza error si no es una URL
  if (url.protocol !== 'https:') throw new Error('La URL debe usar https.');
  return limpio;
}

/** Valida que la raíz sea una lista de juegos con el contrato Juego.
 * @param datos Valor recibido desde el JSON.
 * @returns La lista tipada como Juego[].
 * @throws Error si la raíz no es una lista o algún juego tiene campos inválidos. */
export function validarJuegos(datos: unknown): Juego[] {
  if (!Array.isArray(datos)) throw new Error('El archivo de juegos debe contener una lista.');
  return datos.map(j => {
    if (!esObjeto(j) || !esNumero(j['id']) || !esTexto(j['nombre']) || !esTexto(j['categoria'])
      || !esNumero(j['precio']) || j['precio'] <= 0
      || !(j['precioOferta'] === null || (esNumero(j['precioOferta']) && j['precioOferta'] > 0 && j['precioOferta'] < j['precio']))
      || !esNumero(j['stock']) || j['stock'] < 0 || !esTexto(j['imagen']) || !esTexto(j['descripcion'])) {
      throw new Error('Un juego no tiene el formato esperado.');
    }
    return j as unknown as Juego;
  });
}

/** Transforma la respuesta de PokéAPI en solo lo que se muestra (nombre e imagen).
 * @param datos Respuesta de https://pokeapi.co/api/v2/pokemon/{id}.
 * @returns Carta con id, nombre e imagen.
 * @throws Error si faltan el nombre o la imagen. */
export function leerCarta(datos: unknown): CartaExterna {
  if (!esObjeto(datos) || !esNumero(datos['id']) || !esTexto(datos['name'])) {
    throw new Error('La respuesta de la API externa no tiene el formato esperado.');
  }
  const sprites = esObjeto(datos['sprites']) ? datos['sprites'] : {};
  const otros = esObjeto(sprites['other']) ? sprites['other'] : {};
  const arte = esObjeto(otros['official-artwork']) ? otros['official-artwork'] : {};
  const imagen = arte['front_default'] ?? sprites['front_default'];
  if (!esTexto(imagen)) throw new Error('La API externa no entregó imagen.');
  return { id: datos['id'], nombre: datos['name'], imagen };
}
