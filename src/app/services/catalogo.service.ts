import { HttpErrorResponse, HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, TimeoutError, catchError, concatMap, defer, finalize, from, map, tap, throwError, timeout, toArray } from 'rxjs';
import { API_JUEGOS_URL } from '../config/api.config';
import { JUEGOS_INICIALES, CATEGORIAS } from '../data/datos-iniciales';
import { Categoria, IMAGEN_JUEGO_PREDETERMINADA, Juego } from '../models/juego';
import { validarJuego, validarJuegos, validarNuevoJuego } from '../models/validar-json';

/** Fuente principal del catálogo. La lista se carga desde JSON Server y se comparte por señales. */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly estadoJuegos = signal<Juego[]>([]);

  readonly juegos = this.estadoJuegos.asReadonly();
  readonly categorias: Categoria[] = CATEGORIAS;
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly total = computed(() => this.juegos().length);

  /** Todos los productos cargados desde JSON Server; nunca usa datos locales de respaldo. */
  todos(): Juego[] { return this.juegos(); }

  porId(id: number): Juego | undefined { return this.juegos().find(j => j.id === id); }

  porCategoria(nombre: string): Juego[] { return this.juegos().filter(j => j.categoria === nombre); }

  /** Solo los juegos que tienen precio de oferta. */
  ofertas(): Juego[] { return this.juegos().filter(j => j.precioOferta !== null); }

  categoriaPorSlug(slug: string): Categoria | undefined { return this.categorias.find(c => c.slug === slug); }

  /** Resuelve rutas de imágenes desde la raíz para que funcionen también en rutas Angular profundas. */
  imagenUrl(ruta?: string | null): string {
    const limpia = ruta?.trim() ?? '';
    if (!limpia) return `/${IMAGEN_JUEGO_PREDETERMINADA}`;
    return /^(https?:|\/)/i.test(limpia) ? limpia : `/${limpia}`;
  }

  /** Sustituye una imagen fallida por el recurso local predeterminado, sin repetir el fallback. */
  manejarErrorImagen(evento: Event): void {
    const imagen = evento.target;
    if (!(imagen instanceof HTMLImageElement)) return;
    const respaldo = this.imagenUrl(IMAGEN_JUEGO_PREDETERMINADA);
    if (imagen.dataset['fallbackAplicado'] === imagen.getAttribute('src')) return;
    imagen.dataset['fallbackAplicado'] = respaldo;
    imagen.src = respaldo;
  }

  /** Obtiene la lista desde la API y actualiza el estado compartido solo si la respuesta es válida.
   * @returns Observable con los productos validados.
   * @throws Error de conexión, estado HTTP o formato de respuesta; no usa datos locales de respaldo. */
  cargar(): Observable<Juego[]> {
    this.error.set(null);
    this.cargando.set(true);
    return this.http.get<unknown>(API_JUEGOS_URL).pipe(
      timeout(10000),
      map(validarJuegos),
      tap(juegos => this.estadoJuegos.set(juegos)),
      catchError(error => {
        this.estadoJuegos.set([]);
        return this.registrarError(error, 'consultar');
      }),
      finalize(() => this.cargando.set(false))
    );
  }

  /** Crea un producto. Si se entrega ID se usa para la restauración administrativa.
   * @param datos Campos editables que serán enviados en el POST.
   * @param id ID opcional reservado para restaurar el catálogo inicial.
   * @returns Observable con el producto confirmado por JSON Server. */
  crear(datos: Omit<Juego, 'id'>, id?: number): Observable<Juego> {
    return defer(() => {
      const producto = validarNuevoJuego(datos);
      if (id !== undefined && (!Number.isInteger(id) || id < 1)) {
        throw new Error('El ID debe ser un entero positivo.');
      }
      const body = id === undefined ? producto : { ...producto, id };
      return this.peticion(
        this.http.post<unknown>(API_JUEGOS_URL, body).pipe(
          map(validarJuego),
          tap(juego => {
            this.validarIdDisponible(juego.id);
            this.estadoJuegos.update(juegos => [...juegos, juego]);
          })
        ),
        'crear'
      );
    });
  }

  /** Reemplaza un producto existente mediante PUT. La respuesta del servidor es la autoridad.
   * @param juego Producto completo con el ID que se actualizará.
   * @returns Observable con el producto confirmado por JSON Server. */
  actualizar(juego: Juego): Observable<Juego> {
    return defer(() => {
      const producto = validarJuego(juego);
      if (!this.porId(producto.id)) throw new Error(`El producto ${producto.id} ya no está en el catálogo.`);
      return this.peticion(
        this.http.put<unknown>(`${API_JUEGOS_URL}/${producto.id}`, producto).pipe(
          map(validarJuego),
          tap(respuesta => {
            if (respuesta.id !== producto.id) throw new Error('La API devolvió un ID distinto al actualizado.');
            this.validarIdDisponible(respuesta.id, producto.id);
            this.estadoJuegos.update(juegos => juegos.map(actual => actual.id === respuesta.id ? respuesta : actual));
          })
        ),
        'actualizar'
      );
    });
  }

  /** Elimina un producto y lo quita del estado compartido solo tras recibir éxito HTTP.
   * @param id ID del producto que se eliminará.
   * @returns Observable que completa cuando JSON Server confirma el DELETE. */
  eliminar(id: number): Observable<void> {
    return this.peticion(
      this.http.delete<unknown>(`${API_JUEGOS_URL}/${id}`).pipe(
        tap(() => this.estadoJuegos.update(juegos => juegos.filter(juego => juego.id !== id))),
        map(() => undefined)
      ),
      'eliminar'
    );
  }

  /** Ajusta stock con PUT, rechazando cantidades no enteras o stock negativo.
   * @param id ID del producto.
   * @param delta Unidades enteras a sumar o restar.
   * @returns Observable con el producto actualizado. */
  ajustarStock(id: number, delta: number): Observable<Juego> {
    return defer(() => {
      const juego = this.porId(id);
      const stock = juego ? juego.stock + delta : -1;
      if (!juego) throw new Error(`El producto ${id} no está disponible.`);
      if (!Number.isInteger(delta) || !Number.isInteger(stock) || stock < 0) {
        throw new Error('El ajuste debe ser entero y no puede dejar stock negativo.');
      }
      return this.actualizar({ ...juego, stock });
    });
  }

  /** Restaura los productos iniciales mediante operaciones REST secuenciales.
   * Si una operación falla, los cambios ya confirmados quedan reflejados y el error se propaga.
   * @returns Observable con el catálogo una vez completadas todas las operaciones. */
  restablecerProductos(): Observable<Juego[]> {
    return from(JUEGOS_INICIALES).pipe(
      concatMap(inicial => this.porId(inicial.id)
        ? this.actualizar(inicial)
        : this.crear({
          nombre: inicial.nombre, categoria: inicial.categoria, precio: inicial.precio,
          precioOferta: inicial.precioOferta, stock: inicial.stock, imagen: inicial.imagen,
          descripcion: inicial.descripcion
        }, inicial.id)),
      toArray(),
      concatMap(() => from(this.todos().filter(juego => !JUEGOS_INICIALES.some(inicial => inicial.id === juego.id))).pipe(
        concatMap(juego => this.eliminar(juego.id)),
        toArray()
      )),
      map(() => this.todos())
    );
  }

  /** Precio que realmente paga el cliente: la oferta si existe, o el precio normal. */
  precioFinal(juego: Juego): number { return juego.precioOferta ?? juego.precio; }

  /** Porcentaje de descuento redondeado; 0 si no hay oferta. */
  descuentoPorcentaje(juego: Juego): number {
    return juego.precioOferta === null ? 0 : Math.round((1 - juego.precioOferta / juego.precio) * 100);
  }

  /** Formato de pesos chilenos: $34.990 */
  moneda(valor: number): string {
    return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(valor);
  }

  private peticion<T>(solicitud: Observable<T>, accion: string): Observable<T> {
    this.error.set(null);
    this.cargando.set(true);
    return solicitud.pipe(
      timeout(10000),
      catchError(error => this.registrarError(error, accion)),
      finalize(() => this.cargando.set(false))
    );
  }

  private registrarError(error: unknown, accion: string): Observable<never> {
    let mensaje: string;
    if (error instanceof HttpErrorResponse) {
      mensaje = error.status === 0
        ? 'No se pudo conectar con JSON Server. Verifica que el backend esté disponible.'
        : error.status === 200
          ? `JSON Server devolvió una respuesta JSON inválida al ${accion} el catálogo.`
          : `JSON Server respondió con HTTP ${error.status} al ${accion} el catálogo.`;
    } else if (error instanceof TimeoutError) {
      mensaje = `La solicitud para ${accion} el catálogo excedió el tiempo de espera.`;
    } else if (error instanceof Error) {
      mensaje = `Respuesta inválida al ${accion} el catálogo: ${error.message}`;
    } else {
      mensaje = `Error inesperado al ${accion} el catálogo.`;
    }
    this.error.set(mensaje);
    return throwError(() => new Error(mensaje));
  }

  private validarIdDisponible(id: number, excluirId?: number): void {
    if (this.juegos().some(juego => juego.id === id && juego.id !== excluirId)) {
      throw new Error(`La API devolvió el ID duplicado ${id}.`);
    }
  }
}
