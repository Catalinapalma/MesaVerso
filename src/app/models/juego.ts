/** S4 · Modelo tipado de un juego. Los campos son los mismos de datos-s3.js,
 * pero ahora TypeScript revisa que cada juego tenga la forma correcta. */
export interface Juego {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  /** null cuando el juego no tiene oferta. */
  precioOferta: number | null;
  stock: number;
  imagen: string;
  descripcion: string;
}

/** Imagen de respaldo usada cuando un producto no tiene una imagen válida o no carga. */
export const IMAGEN_JUEGO_PREDETERMINADA = 'img/juego-predeterminado.svg';

/** Categoría que se muestra en el inicio y en el menú. */
export interface Categoria {
  slug: string;
  nombre: string;
  descripcion: string;
  imagen: string;
}
