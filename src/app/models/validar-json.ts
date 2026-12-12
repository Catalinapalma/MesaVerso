import { Juego } from './juego';
import { CartaExterna } from './datos-json';

/** S7 · Una respuesta HTTP llega como "unknown": TypeScript no revisa lo que viene de afuera.
 * Estas funciones comprueban la forma real del JSON y lanzan un Error claro si no coincide. */

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const esTexto = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const esEnteroPositivo = (x: unknown): x is number => esNumero(x) && Number.isInteger(x) && x > 0;
const esStockValido = (x: unknown): x is number => esNumero(x) && Number.isInteger(x) && x >= 0;

/**
 * Acepta una URL HTTP(S) absoluta o una ruta local segura bajo `public/img`.
 * Rechaza otros protocolos y segmentos `.` o `..` en rutas locales.
 * @param valor Valor externo que se quiere usar como imagen.
 * @returns `true` si cumple el formato de imagen admitido.
 */
export function esImagenValida(valor: unknown): valor is string {
  if (!esTexto(valor)) return false;
  const rutaLocal = valor.startsWith('/') ? valor.slice(1) : valor;
  if (/^img\/[A-Za-z0-9._/-]+$/.test(rutaLocal)
    && !rutaLocal.split('/').some(parte => parte === '.' || parte === '..')) return true;
  try {
    const url = new URL(valor);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Valida un registro de juego completo recibido o enviado a la API. Una oferta
 * nula representa un producto sin descuento; si existe, debe ser menor que el precio.
 * @param datos Valor recibido desde JSON Server u otro JSON.
 * @returns El juego validado.
 * @throws Error si algún campo no cumple el contrato. */
export function validarJuego(datos: unknown): Juego {
  if (!esObjeto(datos)) throw new Error('Un juego no tiene el formato esperado.');
  const id = datos['id'];
  const nombre = datos['nombre'];
  const categoria = datos['categoria'];
  const precio = datos['precio'];
  const precioOferta = datos['precioOferta'];
  const stock = datos['stock'];
  const imagen = datos['imagen'];
  const descripcion = datos['descripcion'];
  if (!esEnteroPositivo(id) || !esTexto(nombre) || !esTexto(categoria)
    || !esEnteroPositivo(precio)
    || !(precioOferta === null || (esEnteroPositivo(precioOferta) && precioOferta < precio))
    || !esStockValido(stock) || !esImagenValida(imagen) || !esTexto(descripcion)) {
    throw new Error('Un juego no tiene el formato esperado: revisa ID, precios, descuento y stock.');
  }
  return { id, nombre, categoria, precio, precioOferta, stock, imagen, descripcion };
}

/**
 * Valida los campos editables antes de crear un producto. No exige ID porque
 * JSON Server lo asigna; `precioOferta: null` es válido para productos sin oferta.
 * @param datos Valor del formulario.
 * @returns Los datos tipados sin ID, que será asignado por JSON Server.
 * @throws Error si los campos no cumplen el contrato. */
export function validarNuevoJuego(datos: unknown): Omit<Juego, 'id'> {
  if (!esObjeto(datos)) throw new Error('Los datos del juego no tienen el formato esperado.');
  const nombre = datos['nombre'];
  const categoria = datos['categoria'];
  const precio = datos['precio'];
  const precioOferta = datos['precioOferta'];
  const stock = datos['stock'];
  const imagen = datos['imagen'];
  const descripcion = datos['descripcion'];
  if (!esTexto(nombre) || !esTexto(categoria) || !esEnteroPositivo(precio)
    || !(precioOferta === null || (esEnteroPositivo(precioOferta) && precioOferta < precio))
    || !esStockValido(stock) || !esImagenValida(imagen) || !esTexto(descripcion)) {
    throw new Error('Los datos del juego no son válidos: revisa precios, descuento y stock.');
  }
  return { nombre, categoria, precio, precioOferta, stock, imagen, descripcion };
}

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

/**
 * Valida que la raíz sea una lista de juegos con el contrato `Juego` y que no
 * existan identificadores repetidos.
 * @param datos Valor recibido desde el JSON.
 * @returns La lista tipada como Juego[].
 * @throws Error si la raíz no es una lista o algún juego tiene campos inválidos. */
export function validarJuegos(datos: unknown): Juego[] {
  if (!Array.isArray(datos)) throw new Error('El archivo de juegos debe contener una lista.');
  const juegos = datos.map(validarJuego);
  const ids = new Set<number>();
  for (const juego of juegos) {
    if (ids.has(juego.id)) throw new Error(`El ID ${juego.id} está duplicado.`);
    ids.add(juego.id);
  }
  return juegos;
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
