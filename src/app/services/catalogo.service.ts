import { HttpErrorResponse, HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, TimeoutError, catchError, concatMap, defer, finalize, from, map, tap, throwError, timeout, toArray } from 'rxjs';
import { API_JUEGOS_URL } from '../config/api.config';
import { JUEGOS_INICIALES, CATEGORIAS } from '../data/datos-iniciales';
import { Categoria, IMAGEN_JUEGO_PREDETERMINADA, Juego } from '../models/juego';
import { validarJuego, validarJuegos, validarNuevoJuego } from '../models/validar-json';

/**
 * Fuente principal del catálogo. La lista se carga desde JSON Server y se comparte
 * por señales. Usa la ruta relativa de `API_JUEGOS_URL`,
 * que se reenvía a JSON Server por el proxy de desarrollo o por NGINX en Docker.
 *
 * El catálogo se conserva en un Signal privado y se expone como solo lectura. Las
 * operaciones REST publican sus cambios en ese estado únicamente después de validar
 * la respuesta del servidor. `cargando` y `error` permiten mostrar el estado de cada
 * consulta o escritura; los fallos no se sustituyen por datos locales.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  /** Estado reactivo interno; solo el servicio puede publicar cambios. */
  private readonly estadoJuegos = signal<Juego[]>([]);

  /** Vista de solo lectura del catálogo; sus consumidores se actualizan al cambiar el Signal. */
  readonly juegos = this.estadoJuegos.asReadonly();
  /** Categorías disponibles para clasificar y filtrar los juegos. */
  readonly categorias: Categoria[] = CATEGORIAS;
  /** Indica que una petición al catálogo está en curso. */
  readonly cargando = signal(false);
  /** Mensaje de la última operación fallida, o `null` si no hay error activo. */
  readonly error = signal<string | null>(null);
  /** Cantidad de productos; se recalcula automáticamente cuando cambia `juegos`. */
  readonly total = computed(() => this.juegos().length);

  /** Devuelve el catálogo actualmente confirmado por JSON Server, sin crear una copia. */
  todos(): Juego[] { return this.juegos(); }

  /** Busca un juego por su identificador en el catálogo en memoria. */
  porId(id: number): Juego | undefined { return this.juegos().find(j => j.id === id); }

  /** Filtra el catálogo reactivo por nombre de categoría. */
  porCategoria(nombre: string): Juego[] { return this.juegos().filter(j => j.categoria === nombre); }

  /** Devuelve los juegos cuyo precio de oferta no es `null`. */
  ofertas(): Juego[] { return this.juegos().filter(j => j.precioOferta !== null); }

  /** Busca una categoría a partir de su slug de ruta. */
  categoriaPorSlug(slug: string): Categoria | undefined { return this.categorias.find(c => c.slug === slug); }

  /**
   * Resuelve la imagen como URL absoluta o ruta desde la raíz de la aplicación.
   * Un valor vacío usa el recurso local predeterminado; las rutas relativas se
   * normalizan para funcionar también en páginas Angular profundas.
   * @param ruta URL, ruta local o valor vacío.
   * @returns Ruta lista para asignar al atributo `src` de una imagen.
   */
  imagenUrl(ruta?: string | null): string {
    const limpia = ruta?.trim() ?? '';
    if (!limpia) return `/${IMAGEN_JUEGO_PREDETERMINADA}`;
    return /^(https?:|\/)/i.test(limpia) ? limpia : `/${limpia}`;
  }

  /**
   * Sustituye una imagen que no cargó por el recurso local predeterminado.
   * Evita volver a asignar el respaldo si ese mismo recurso también dispara un error.
   * @param evento Evento `error` emitido por el elemento de imagen.
   */
  manejarErrorImagen(evento: Event): void {
    const imagen = evento.target;
    if (!(imagen instanceof HTMLImageElement)) return;
    const respaldo = this.imagenUrl(IMAGEN_JUEGO_PREDETERMINADA);
    if (imagen.dataset['fallbackAplicado'] === imagen.getAttribute('src')) return;
    imagen.dataset['fallbackAplicado'] = respaldo;
    imagen.src = respaldo;
  }

  /**
   * Obtiene y valida la colección mediante GET a `/api/juegos`. Al recibir una
   * respuesta válida reemplaza el Signal compartido; ante un error vacía el estado
   * y publica el mensaje, sin usar datos de respaldo.
   * @returns Observable que emite la lista validada.
   * @throws Error de conexión, estado HTTP, timeout o formato de respuesta.
   */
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

  /**
   * Crea un producto mediante POST, valida la respuesta y lo añade al Signal solo
   * después de que JSON Server confirme la operación. El ID normalmente lo asigna
   * el servidor; el parámetro opcional se reserva para restaurar productos iniciales.
   * @param datos Campos editables del producto; `precioOferta: null` significa sin oferta.
   * @param id ID opcional usado al restaurar el catálogo inicial.
   * @returns Observable con el producto validado que devolvió la API.
   * @throws Error si los datos, el ID o la respuesta no cumplen el contrato.
   */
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

  /**
   * Reemplaza un producto existente mediante PUT. Requiere que esté en el catálogo,
   * valida la respuesta y refleja el cambio en el Signal solo tras confirmación.
   * @param juego Producto completo, incluido el ID de la ruta.
   * @returns Observable con el producto validado que devolvió la API.
   * @throws Error si el producto no existe localmente o la respuesta no es válida.
   */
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

  /**
   * Elimina un producto mediante DELETE y lo quita del Signal cuando la petición
   * termina correctamente.
   * @param id Identificador del producto que se eliminará.
   * @returns Observable que completa cuando JSON Server confirma la eliminación.
   * @throws Error si falla la petición o excede el tiempo de espera.
   */
  eliminar(id: number): Observable<void> {
    return this.peticion(
      this.http.delete<unknown>(`${API_JUEGOS_URL}/${id}`).pipe(
        tap(() => this.estadoJuegos.update(juegos => juegos.filter(juego => juego.id !== id))),
        map(() => undefined)
      ),
      'eliminar'
    );
  }

  /**
   * Suma o resta unidades y persiste el nuevo stock mediante PUT. Rechaza cambios
   * no enteros o que dejen el inventario bajo cero; el Signal se actualiza al
   * confirmarse el producto por `actualizar`.
   * @param id Identificador del producto.
   * @param delta Unidades enteras que se suman; un valor negativo descuenta stock.
   * @returns Observable con el producto actualizado por la API.
   * @throws Error si el juego no está disponible o el ajuste no es válido.
   */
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

  /**
   * Sincroniza el catálogo con los productos iniciales mediante POST, PUT y DELETE
   * secuenciales. No es una transacción: si una petición falla, conserva en el Signal
   * los cambios ya confirmados y propaga el error.
   * @returns Observable con el catálogo cuando termina toda la restauración.
   * @throws Error si falla cualquiera de las operaciones REST.
   */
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

  /** Devuelve el precio de oferta cuando existe; de lo contrario, el precio normal. */
  precioFinal(juego: Juego): number { return juego.precioOferta ?? juego.precio; }

  /** Calcula el descuento porcentual redondeado, o cero cuando el juego no está en oferta. */
  descuentoPorcentaje(juego: Juego): number {
    return juego.precioOferta === null ? 0 : Math.round((1 - juego.precioOferta / juego.precio) * 100);
  }

  /** Formatea un importe como pesos chilenos sin decimales. */
  moneda(valor: number): string {
    return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(valor);
  }

  /**
   * Ejecuta una operación de escritura con estado de carga, timeout y manejo de
   * errores comunes. `finalize` limpia el indicador tanto en éxito como en error.
   * @param solicitud Operación HTTP que se va a ejecutar.
   * @param accion Nombre de la acción para construir mensajes comprensibles.
   * @returns El mismo flujo HTTP con errores normalizados.
   */
  private peticion<T>(solicitud: Observable<T>, accion: string): Observable<T> {
    this.error.set(null);
    this.cargando.set(true);
    return solicitud.pipe(
      timeout(10000),
      catchError(error => this.registrarError(error, accion)),
      finalize(() => this.cargando.set(false))
    );
  }

  /**
   * Convierte fallos HTTP, timeout y respuestas inválidas en mensajes de catálogo
   * y propaga el error al consumidor para que la interfaz pueda reaccionar.
   * @param error Error recibido de HttpClient o de la validación.
   * @param accion Operación que falló.
   * @returns Observable que termina con el error normalizado.
   */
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

  /** Evita publicar IDs duplicados, con opción de excluir el juego que se actualiza. */
  private validarIdDisponible(id: number, excluirId?: number): void {
    if (this.juegos().some(juego => juego.id === id && juego.id !== excluirId)) {
      throw new Error(`La API devolvió el ID duplicado ${id}.`);
    }
  }
}
